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
import { mountSurveySite, readPlayerConfig } from "./survey-site.js";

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
  const citySites = config?.citySites ?? [];
  const sitesById = new Map(citySites.map((site) => [site.id, site]));
  let current;
  let warming;
  let switching = false;
  let queued;
  let disposed = false;
  // A new page starts by repeating its own recording. Keep the choice across
  // in-place site changes, including Back and Forward within the playlist.
  let repeatAll = false;

  const urlFor = (site) => {
    const url = new URL(pageURL(config.prefix, site.page), location.origin);
    if (site.recordingId) url.searchParams.set("recording", site.recordingId);
    return url;
  };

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
    view.setCountdown = (seconds) => {
      if (seconds === null) {
        if (lastSecond === null && countdown.hidden) return;
        countdown.hidden = true;
        countdownStart = 0;
        lastSecond = null;
        return;
      }
      const whole = Math.ceil(seconds);
      if (whole === lastSecond) return;
      lastSecond = whole;
      countdownStart = Math.max(countdownStart, whole, 1);
      countdownNumber.textContent = whole;
      countdown.style.setProperty(
        "--survey-countdown",
        `${(whole / countdownStart) * 100}%`,
      );
      countdown.hidden = false;
    };
    const url = urlFor(next);
    link.href = url.href;
    link.hidden = false;
    link.title = next.title;
    repeat.hidden = false;
    const syncRepeat = () => {
      repeat.textContent = repeatAll ? "Repeat all" : "Repeat site";
      repeat.setAttribute("aria-pressed", String(repeatAll));
    };
    syncRepeat();
    link.addEventListener("click", (e) => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      void go(next, url);
    });
    repeat.addEventListener("click", () => {
      repeatAll = !repeatAll;
      syncRepeat();
      if (repeatAll) warmIfUpcoming(playback.snapshot());
      else if (!switching) {
        view.setCountdown(null);
        discardWarmup();
      }
    });
    function warmIfUpcoming(clock) {
      if (switching) return;
      const remaining = surveyWallTimeRemaining(clock);
      if (
        !repeatAll ||
        !clock.playing ||
        clock.loopOpening ||
        clock.duration <= 0 ||
        remaining > SURVEY_DEPARTURE_WINDOW_SECONDS
      ) {
        view.setCountdown(null);
        return;
      }
      view.setCountdown(remaining);
      if (
        !view.skipEarlyFlight &&
        sitesById.has(view.id) &&
        sitesById.has(next.id) &&
        playback.allowsSurveyFlight()
      )
        void go(next, url, { autoplay: true, beforeEnd: true });
      else if (!warming) void prepare(url);
    }
    view.stopClock = playback.onChange(warmIfUpcoming);
    view.setPending = (pending, message) => {
      link.setAttribute("aria-disabled", String(pending));
      link.title = pending ? message : next.title;
      status.textContent = message;
    };
  }

  async function go(site, url, { push = true, autoplay, beforeEnd } = {}) {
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
          address: location.href,
        };
      return;
    }
    switching = true;
    const outgoing = current;
    if (beforeEnd) outgoing.passedEnd = false;
    const address = location.href;
    outgoing.setPending?.(true, `Loading ${site.title}`);
    let incoming = await prepare(url);
    // A speculative warm-up can fail while the reader still has time left.
    // Give an actual navigation one fresh attempt after a failed warm-up.
    if (!incoming && !disposed && location.href === address) {
      discardWarmup();
      incoming = await prepare(url);
    }
    if (disposed) return;
    const isCurrentRequest = () => !disposed && location.href === address;
    let departed = false;
    const canDepart = () => {
      if (!isCurrentRequest()) return false;
      if (!autoplay || departed) return true;
      const clock = outgoing.playback.snapshot();
      return repeatAll && clock.playing && !clock.loopOpening;
    };
    function startIncoming() {
      departed = true;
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
      const heading = incoming.node.querySelector("h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      onChange?.(site.id);
    }

    if (incoming) targetScenery = await incoming.playback.sceneryReady;
    const orbit = outgoing.playback?.allowsSurveyFlight();
    if (incoming && canDepart()) {
      const route = surveyTransitRoute(
        sitesById.get(outgoing.id),
        sitesById.get(site.id),
        outgoing.playback?.surveyOrbitRadius(),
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
        (!beforeEnd || outgoing.passedEnd)
      )
        arrive();
    }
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
    const pending = queued;
    queued = null;
    if (pending?.address === location.href)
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
