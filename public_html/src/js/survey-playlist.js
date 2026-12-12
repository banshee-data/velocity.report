import {
  nextSurvey,
  orderedSurveyPlaylist,
  pageURL,
  siteIdFromPath,
} from "./survey-picker-model.js";
import {
  SURVEY_DEPARTURE_WINDOW_SECONDS,
  surveyTransitRoute,
  surveyWallTimeRemaining,
} from "./survey-transit-model.js";
import { initSurveyPage } from "./survey-page.js";
import { mountSurveyFlightMap } from "./survey-flight-map.js";
import {
  cameraDebugRequested,
  mountSurveySite,
  readPlayerConfig,
} from "./survey-site.js";

export function readSurveyRoute(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return {
    node: doc.querySelector("[data-survey-route]"),
    styles: doc.querySelectorAll("main style"),
    title: doc.title,
  };
}

function isPlainClick(event) {
  return !(
    event.button ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  );
}

/** Owns the active and, briefly, the next survey under one fullscreen host. */
export async function mountSurveyPlaylist(
  host,
  { onBack, onChange, search = location.search } = {},
) {
  const node = host.querySelector("[data-survey-route]");
  const config = readPlayerConfig(node);
  const playlist = orderedSurveyPlaylist(config?.playlist ?? []);
  const playlistById = new Map(playlist.map((site) => [site.id, site]));
  const citySites = config?.citySites ?? [];
  const sitesById = new Map(citySites.map((site) => [site.id, site]));
  let current;
  let warming;
  let switching = false;
  let queued;
  let activeRequest;
  let flightMap;
  const wideDesktop = matchMedia("(min-width: 1100px)");
  const showMap = () =>
    wideDesktop.matches || document.fullscreenElement === host;
  let disposed = false;
  // A new page starts by repeating its own recording. Keep the choice across
  // in-place site changes, including Back and Forward within the playlist.
  let repeatAll = false;
  const cameraDebug = cameraDebugRequested(new URLSearchParams(search));

  const urlFor = (site) => {
    const url = new URL(pageURL(config.prefix, site.page), location.origin);
    if (site.recordingId) url.searchParams.set("recording", site.recordingId);
    if (cameraDebug) url.searchParams.set("debug", "true");
    return url;
  };

  function requestFlight(site, immediate) {
    const url = urlFor(site);
    if (!immediate || !activeRequest) {
      void go(site, url, { immediate });
    } else if (
      activeRequest.site === site.id &&
      !activeRequest.departed &&
      !activeRequest.cancelled
    ) {
      activeRequest.immediate = true;
      current.setCountdown?.(null);
      current.setPending?.(true, `Preparing flight to ${site.title}`);
    } else if (site.id !== current.id) {
      queued = {
        site,
        url,
        immediate,
        address: location.href,
        afterArrival: activeRequest.departed,
      };
      if (!activeRequest.departed) {
        activeRequest.cancelled = true;
        discardWarmup();
      }
    }
  }

  function release(view) {
    if (!view) return;
    view.stopClock?.();
    view.teardown?.();
    view.player?.dispose();
    view.node.remove();
  }

  function discardWarmup() {
    const stale = warming;
    warming = null;
    stale?.controller.abort();
    void stale?.promise.then(release);
  }

  async function makeView(
    node,
    url,
    { staged = false, title = document.title } = {},
  ) {
    const config = readPlayerConfig(node);
    const view = { node, title, id: config?.siteId, url };
    if (!staged) initPage(view);
    view.player = await mountSurveySite(node, config, url.search, {
      staged,
      onEnd() {
        if (view.suppressAutoUntilWrap) {
          view.suppressAutoUntilWrap = false;
          return false;
        }
        if (!repeatAll || view !== current || disposed) return false;
        const next = nextSurvey(playlist, view.id);
        if (!next) return false;
        view.passedEnd = true;
        if (!switching) void go(next, urlFor(next), { autoplay: true });
        return true;
      },
    });
    view.playback = view.player?.session.playback;
    return view;
  }

  function prepare(url) {
    if (warming?.url.href === url.href) return warming.promise;
    discardWarmup();
    const controller = new AbortController();
    const promise = (async () => {
      let stagedNode;
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) return null;
        const route = readSurveyRoute(await response.text());
        if (controller.signal.aborted || !route.node) return null;
        stagedNode = document.adoptNode(route.node);
        stagedNode.dataset.staged = "";
        stagedNode.inert = true;
        // Keep anchor and control IDs unique while both routes are mounted.
        for (const element of stagedNode.querySelectorAll("[id]")) {
          element.dataset.surveyStagedId = element.id;
          element.removeAttribute("id");
        }
        host.append(stagedNode);
        controller.signal.addEventListener("abort", () => stagedNode.remove(), {
          once: true,
        });
        const view = await makeView(stagedNode, url, {
          staged: true,
          title: route.title,
        });
        if (controller.signal.aborted || !view.playback) {
          release(view);
          return null;
        }
        return view;
      } catch {
        stagedNode?.remove();
        return null;
      }
    })();
    warming = { url, promise, controller };
    return promise;
  }

  function initPage(view) {
    view.teardown = initSurveyPage(
      view.node.querySelector("[data-survey-page]"),
      view.node,
      view.url.search,
    );
  }

  function bind(view) {
    const { node, playback } = view;
    if (!view.teardown) initPage(view);
    const next = nextSurvey(playlist, view.id);
    if (onBack) {
      node
        .querySelector("[data-survey-back]")
        ?.addEventListener("click", (e) => {
          if (!isPlainClick(e)) return;
          e.preventDefault();
          onBack();
        });
    }
    if (
      !next ||
      !playback ||
      new URLSearchParams(view.url.search).has("angle-preview")
    )
      return;
    const link = node.querySelector("[data-survey-next]");
    const repeat = node.querySelector("[data-survey-repeat]");
    const status = node.querySelector("[data-survey-playlist-status]");
    const countdown = link.querySelector("[data-survey-countdown]");
    const countdownNumber = countdown.firstElementChild;
    let countdownStart = 0;
    let lastSecond = null;
    let pendingMessage;
    const syncNext = () => {
      const canGo = !countdown.hidden;
      link.toggleAttribute("data-can-go", canGo);
      link.setAttribute(
        "aria-disabled",
        String(Boolean(pendingMessage) && !canGo),
      );
      link.title = canGo ? "Go now" : pendingMessage || next.title;
    };
    view.setCountdown = (seconds) => {
      if (seconds === null) {
        if (lastSecond === null && countdown.hidden) return;
        countdown.hidden = true;
        countdownStart = 0;
        lastSecond = null;
        syncNext();
        return;
      }
      const whole = Math.max(1, Math.ceil(seconds));
      if (whole === lastSecond) return;
      lastSecond = whole;
      countdownStart = Math.max(countdownStart, whole, 1);
      countdownNumber.textContent = whole;
      countdown.style.setProperty(
        "--survey-countdown",
        `${(whole / countdownStart) * 100}%`,
      );
      countdown.hidden = false;
      syncNext();
    };
    const url = urlFor(next);
    link.href = url.href;
    link.hidden = false;
    link.title = next.title;
    repeat.disabled = false;
    const syncRepeat = () => {
      repeat.textContent = repeatAll ? "Repeat all" : "Repeat site";
      repeat.setAttribute("aria-pressed", String(repeatAll));
    };
    syncRepeat();
    link.addEventListener("click", (e) => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      if (link.getAttribute("aria-disabled") === "true") return;
      const immediate = link.hasAttribute("data-can-go");
      const pendingSite = immediate && playlistById.get(activeRequest?.site);
      requestFlight(pendingSite || next, immediate);
    });
    repeat.addEventListener("click", () => {
      repeatAll = !repeatAll;
      syncRepeat();
      if (repeatAll) warmIfUpcoming(playback.snapshot());
      else if (switching) activeRequest?.recheck?.();
      else discardWarmup();
    });
    let seekRevision = playback.snapshot().seekRevision;
    function warmIfUpcoming(clock) {
      const remaining = surveyWallTimeRemaining(clock);
      if (clock.seekRevision !== seekRevision) {
        seekRevision = clock.seekRevision;
        view.suppressAutoUntilWrap =
          remaining <= SURVEY_DEPARTURE_WINDOW_SECONDS;
      } else if (remaining > SURVEY_DEPARTURE_WINDOW_SECONDS) {
        // Play at the exact end resets to zero without emitting a wrap.
        view.suppressAutoUntilWrap = false;
      }
      if (switching) {
        activeRequest?.recheck?.();
        return;
      }
      if (
        !repeatAll ||
        !clock.playing ||
        clock.loopOpening ||
        clock.duration <= 0 ||
        view.suppressAutoUntilWrap ||
        remaining > SURVEY_DEPARTURE_WINDOW_SECONDS
      )
        return;
      if (
        !view.skipEarlyFlight &&
        sitesById.has(view.id) &&
        sitesById.has(next.id) &&
        clock.orbiting &&
        playback.allowsSurveyFlight()
      )
        void go(next, url, { autoplay: true, beforeEnd: true });
      else if (!warming) void prepare(url);
    }
    view.stopClock = playback.onChange(warmIfUpcoming);
    view.setPending = (pending, message) => {
      pendingMessage = pending ? message : null;
      syncNext();
      status.textContent = message;
    };
  }

  async function go(
    site,
    url,
    { push = true, autoplay, beforeEnd, immediate = false } = {},
  ) {
    if (disposed || site.id === current.id) return;
    if (switching) {
      // History can move while a frame loads, or a seek can finish the
      // incoming recording before its camera has finished zooming in.
      if (!push || autoplay)
        queued = {
          site,
          url,
          push,
          autoplay,
          beforeEnd,
          immediate,
          address: location.href,
        };
      return;
    }
    switching = true;
    const request = {
      site: site.id,
      immediate,
      departed: false,
      cancelled: false,
    };
    activeRequest = request;
    const outgoing = current;
    if (beforeEnd) outgoing.passedEnd = false;
    const address = location.href;
    const startingClock = outgoing.playback?.snapshot();
    outgoing.setPending?.(true, `Loading ${site.title}`);
    const radius = outgoing.playback?.surveyOrbitRadius();
    const from = sitesById.get(outgoing.id);
    const to = sitesById.get(site.id);
    const loadingRoute = surveyTransitRoute(from, to, radius, radius);
    const orbit = Boolean(
      outgoing.playback?.allowsSurveyFlight() &&
      (!autoplay || startingClock.cameraMode === "aerial"),
    );
    // With Fly off by default, an automatic handoff starts from the
    // framed view. An active orbit can align early, but must not wait
    // another lap once the recording ends.
    const leaveStillView = autoplay && !startingClock?.orbiting;
    const departNow = () =>
      request.immediate || leaveStillView || (autoplay && outgoing.passedEnd);
    let loadingCountdown = !departNow() && loadingRoute && orbit;
    let lastAlignment;
    const isCurrentRequest = () =>
      !disposed && !request.cancelled && location.href === address;
    const canDepart = () => {
      if (!isCurrentRequest()) return false;
      if (request.departed) return true;
      const clock = outgoing.playback?.snapshot();
      if (clock?.orbitStops !== startingClock?.orbitStops) return false;
      if (!autoplay || request.immediate) return true;
      return (
        repeatAll &&
        clock.playing &&
        !clock.loopOpening &&
        clock.seekRevision === startingClock.seekRevision
      );
    };
    request.recheck = () => {
      if (request.departed || request.cancelled || canDepart()) return;
      request.cancelled = true;
      outgoing.setCountdown?.(null);
      discardWarmup();
    };
    function showAlignment(seconds) {
      if (seconds === null || departNow() || !canDepart()) {
        outgoing.setCountdown?.(null);
        return;
      }
      if (
        lastAlignment !== undefined &&
        (seconds > lastAlignment + SURVEY_DEPARTURE_WINDOW_SECONDS ||
          (lastAlignment <= 2 && seconds > 4))
      ) {
        // The planned tangent went by while the destination was loading.
        // Join from the current pose instead of showing a second orbit.
        request.immediate = true;
        outgoing.setCountdown?.(null);
        return;
      }
      lastAlignment = seconds;
      outgoing.setCountdown?.(seconds);
    }
    function forecastDeparture() {
      if (!loadingCountdown || !canDepart()) return;
      if (departNow()) {
        outgoing.setCountdown?.(null);
        return;
      }
      showAlignment(
        outgoing.playback.surveyDepartureDelay(loadingRoute.radialBearing),
      );
      requestAnimationFrame(forecastDeparture);
    }
    forecastDeparture();
    let incoming = await prepare(url);
    // A speculative warm-up can fail while the reader still has time left.
    // Give an actual navigation one fresh attempt after a failed warm-up.
    if (!incoming && isCurrentRequest()) {
      discardWarmup();
      incoming = await prepare(url);
    }
    if (disposed) return;
    function startIncoming() {
      request.departed = true;
      const clock = outgoing.playback?.snapshot();
      if (clock) incoming.playback.setRate(clock.rate);
      incoming.playback.setPlaying(autoplay ?? clock?.playing ?? true);
    }
    let targetScenery;
    function transferScenery() {
      outgoing.playback?.transferSceneryTo(targetScenery);
    }
    function arrive() {
      startIncoming();
      transferScenery();
      warming = null;
      release(outgoing);
      current = incoming;
      for (const element of incoming.node.querySelectorAll(
        "[data-survey-staged-id]",
      )) {
        element.id = element.dataset.surveyStagedId;
        delete element.dataset.surveyStagedId;
      }
      delete incoming.node.dataset.staged;
      incoming.node.inert = false;
      if (push) history.pushState({ surveySite: site.id }, "", url.href);
      document.title = incoming.title;
      bind(incoming);
      syncViewport();
      const heading = incoming.node.querySelector("h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      onChange?.(site.id);
    }

    if (incoming) targetScenery = await incoming.playback.sceneryReady;
    if (incoming && canDepart()) {
      const route = surveyTransitRoute(
        from,
        to,
        radius,
        incoming.playback.surveyOrbitRadius(),
      );
      if (route && orbit) {
        try {
          const { flyBetweenSurveys } = await import("./survey-transit.js");
          if (canDepart()) {
            await flyBetweenSurveys({
              outgoing,
              incoming,
              route,
              destinationTitle: site.title,
              citySites,
              coastlineURL: config.coastlineURL,
              alive: () => (current === incoming ? !disposed : canDepart()),
              departNow,
              showCountdown: showAlignment,
              onAlignmentReady() {
                loadingCountdown = false;
              },
              startIncoming,
              transferScenery,
              arrive,
            });
          }
        } catch (error) {
          console.warn("Could not render the city flight.", error);
        }
      }
      if (disposed) return;
      if (
        current !== incoming &&
        canDepart() &&
        (!beforeEnd || request.immediate || outgoing.passedEnd)
      )
        arrive();
    }
    loadingCountdown = false;
    if (current === incoming) {
      incoming.playback.activateStagedView(orbit);
    } else {
      const deferUntilEnd = beforeEnd && canDepart();
      if (deferUntilEnd) outgoing.skipEarlyFlight = true;
      if (!deferUntilEnd || !incoming) discardWarmup();
      outgoing.setCountdown?.(null);
      outgoing.setPending?.(
        false,
        incoming ? "" : `Could not load ${site.title}`,
      );
      if (!incoming && !push && isCurrentRequest()) {
        history.replaceState({ surveySite: outgoing.id }, "", outgoing.url);
      }
    }
    switching = false;
    activeRequest = null;
    const pending = queued;
    queued = null;
    if (pending && (pending.afterArrival || pending.address === location.href))
      void go(pending.site, pending.url, pending);
  }

  const initial = new URL(location.href);
  initial.search = search;
  current = await makeView(node, initial);
  bind(current);

  function follow(id) {
    const site = playlist.find((candidate) => candidate.id === id);
    if (!site) return false;
    void go(site, new URL(location.href), { push: false });
    return true;
  }

  const controller = new AbortController();
  const syncViewport = () => {
    const slot =
      (wideDesktop.matches &&
        current.node.querySelector("[data-flight-map-controls]")) ||
      current.node.querySelector("[data-flight-map-slot]");
    if (
      !showMap() ||
      !slot ||
      !current.playback ||
      !citySites.length ||
      current.url.searchParams.has("angle-preview")
    )
      return;
    flightMap ??= mountSurveyFlightMap(slot, {
      sites: citySites,
      coastlineURL: config.coastlineURL,
      arterialsURL: config.arterialsURL,
      linkFor: ({ id }) => {
        const site = playlistById.get(id);
        return site ? urlFor(site).href : null;
      },
      select: (id, event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        if (id !== current.id) requestFlight(playlistById.get(id), true);
      },
      signal: controller.signal,
    });
    flightMap.moveTo(slot);
    flightMap.markCurrent(current.id);
  };
  document.addEventListener("fullscreenchange", syncViewport, {
    signal: controller.signal,
  });
  wideDesktop.addEventListener("change", syncViewport, {
    signal: controller.signal,
  });
  syncViewport();
  if (!onBack && playlist.length > 1)
    window.addEventListener(
      "popstate",
      () => follow(siteIdFromPath(location.pathname, config.prefix)),
      { signal: controller.signal },
    );
  return {
    follow,
    dispose() {
      disposed = true;
      controller.abort();
      discardWarmup();
      release(current);
    },
  };
}
