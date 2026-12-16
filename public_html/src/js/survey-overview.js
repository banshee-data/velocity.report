/** In-place navigation between the north-up map and individual surveys. */
import { mountSceneMap } from "./scene-map.js";
import { pageURL, siteIdFromPath } from "./survey-picker-model.js";

export async function mountSurveyPicker(root, options) {
  const { sites, prefix = "/" } = options;
  if (!sites.length) return;
  const listing = root.closest("[data-survey-list]");
  const main = root.closest("main");
  const pageTitle = document.title;
  const byId = new Map(sites.map((s) => [s.id, s]));
  const listingURL = pageURL(prefix, "/surveys/");
  const rows = [...listing.querySelectorAll("[data-site-row]")];
  const highlight = (id) => {
    for (const row of rows)
      row.toggleAttribute("data-hover", row.dataset.site === id);
  };
  const openFromLink = (site, e) => {
    if (
      !site?.opens ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button
    )
      return;
    e.preventDefault();
    void open(site).then(settle);
  };
  const map = mountSceneMap(root, {
    ...options,
    prefix,
    open: openFromLink,
    highlight,
  });
  for (const row of rows) {
    row.querySelector("a")?.addEventListener("click", (e) => {
      openFromLink(byId.get(row.dataset.site), e);
    });
  }

  let view = "overview";
  let current = null; // { site, container, handle }
  let opening = 0;

  async function open(site, { push = true } = {}) {
    if (view !== "overview") return;
    view = "flying";
    const token = ++opening;
    highlight(null);
    const url = pageURL(prefix, site.page);
    if (push) history.pushState({ surveySite: site.id }, "", url);
    const page = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.text();
    });
    const [html] = await Promise.all([
      page.catch(() => null),
      map.zoomTo(site),
    ]);
    if (token !== opening) return;
    if (html === null) {
      location.assign(url);
      return;
    }
    const { mountSurveyPlaylist, readSurveyRoute } =
      await import("./survey-playlist.js");
    if (token !== opening) return;
    const route = readSurveyRoute(html);
    if (!route.node) {
      location.assign(url);
      return;
    }
    const container = document.createElement("div");
    container.className = "sv-picker-site";
    container.dataset.pickerSiteView = site.id;
    container.dataset.surveyHost = "";
    // The layout's styles are shared by successive routes in this host and
    // leave with it when returning to the listing.
    for (const style of route.styles)
      container.append(document.adoptNode(style));
    container.append(document.adoptNode(route.node));
    map.pause();
    listing.hidden = true;
    main.prepend(container);
    document.title = route.title || pageTitle;
    window.scrollTo(0, 0);
    const handle = await mountSurveyPlaylist(container, {
      search: push ? "" : location.search,
      onBack() {
        history.pushState({ surveySite: null }, "", listingURL);
        follow();
      },
      onChange(id) {
        current.id = id;
        current.site = byId.get(id) ?? current.site;
        container.dataset.pickerSiteView = id;
      },
    });
    current = { id: site.id, site, container, handle };
    view = "site";
    container.querySelector("h1")?.focus?.({ preventScroll: true });
  }

  async function close() {
    if (view !== "site" || !current) return;
    view = "flying";
    const { site, container, handle } = current;
    current = null;
    handle?.dispose?.();
    container.remove();
    listing.hidden = false;
    document.title = pageTitle;
    window.scrollTo(0, 0);
    map.resume();
    view = "overview";
    listing
      .querySelector(`[data-site="${CSS.escape(site.id)}"] a`)
      ?.focus({ preventScroll: true });
  }

  // Follow the address. Back or Forward pressed mid-flight waits for the
  // flight to end, then catches up with wherever the address has got to.
  let behind = false;
  function follow() {
    if (view === "flying") {
      behind = true;
      return;
    }
    const id = siteIdFromPath(location.pathname, prefix);
    if (!id && view === "site") void close().then(settle);
    else if (id && view === "overview") {
      const site = byId.get(id);
      if (site?.opens) void open(site, { push: false }).then(settle);
      else location.reload();
    } else if (id && view === "site" && current?.id !== id) {
      if (!current.handle.follow(id)) location.reload();
    }
  }
  function settle() {
    if (!behind) return;
    behind = false;
    follow();
  }
  root.dataset.pickerReady = "";
  window.addEventListener("popstate", follow);
  history.replaceState({ surveySite: null }, "");
}
