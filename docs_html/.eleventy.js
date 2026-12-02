const fs = require("fs");
const path = require("path");
const cheerio = require("cheerio");
const markdownIt = require("markdown-it");
const markdownItAnchor = require("markdown-it-anchor");
const markdownItTexmath = require("markdown-it-texmath");
const katex = require("katex");

const embedStubMarker =
  "This placeholder keeps Go's docs_html/_site embed pattern valid on clean checkouts.\n";
const repoRoot = path.resolve(__dirname, "..");
// The documentation tree is rendered once to this site URL (src/docs-tree.njk)
// and loaded into each page's sidebar by assets/docs-tree.js. Rendering it into
// every page made it ~80% of each page's bytes and most of the build time.
const docsTreeURL = "/assets/docs-tree.html";

function isExternalHref(href) {
  return (
    !href ||
    href.startsWith("#") ||
    href.startsWith("//") ||
    /^[a-z][a-z0-9+.-]*:/i.test(href)
  );
}

function rewriteMarkdownHref(href) {
  if (isExternalHref(href)) return href;

  const hashIndex = href.indexOf("#");
  const beforeHash = hashIndex === -1 ? href : href.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
  const queryIndex = beforeHash.indexOf("?");
  const pathname =
    queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : beforeHash.slice(queryIndex);

  if (!pathname.toLowerCase().endsWith(".md")) return href;

  return `${pathname.slice(0, -3)}/${query}${hash}`;
}

function relativeURLForPage(href, currentUrl) {
  if (isExternalHref(href)) return href;

  const { pathname, query, hash } = splitHref(href);
  if (!pathname || !pathname.startsWith("/")) return href;

  const fromPath = splitHref(currentUrl || "/").pathname || "/";
  const fromDir = fromPath.endsWith("/")
    ? fromPath
    : `${path.posix.dirname(fromPath)}/`;
  let relative = path.posix.relative(fromDir, pathname);
  if (!relative) relative = ".";
  if (pathname.endsWith("/") && !relative.endsWith("/")) {
    relative += "/";
  }
  if (!relative.startsWith(".")) {
    relative = `./${relative}`;
  }
  return `${relative}${query}${hash}`;
}

function isSafeLinkHref(href) {
  try {
    const { protocol } = new URL(href, "https://velocity.report/");
    return (
      protocol === "https:" ||
      protocol === "http:" ||
      protocol === "mailto:" ||
      protocol === "tel:"
    );
  } catch {
    return false;
  }
}

function splitHref(href) {
  const hashIndex = href.indexOf("#");
  const beforeHash = hashIndex === -1 ? href : href.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
  const queryIndex = beforeHash.indexOf("?");
  const pathname =
    queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : beforeHash.slice(queryIndex);
  return { pathname, query, hash };
}

function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function outputURLForSourcePath(inputRoot, targetPath) {
  const rel = path.relative(inputRoot, targetPath).replace(/\\/g, "/");
  if (!rel || rel.startsWith("../")) return null;
  // `docs/ui/DESIGN.md` and `docs/ui/design/` cannot both occupy the same
  // output path on case-insensitive filesystems. Keep the prototype directory
  // at its repository route and give the design document a distinct one.
  if (rel === "docs/ui/DESIGN.md") return "/docs/ui/design-document/";
  if (rel === "README.md") return "/README/";
  const urlPath = rel.split("/").map(encodeURIComponent).join("/");
  if (rel.endsWith("/README.md")) {
    return `/${urlPath.slice(0, -"README.md".length)}`;
  }
  if (rel.toLowerCase().endsWith(".md")) {
    return `/${urlPath.slice(0, -3)}/`;
  }
  return `/${urlPath}`;
}

function githubRepositoryPath(href) {
  const match = String(href).match(
    /^https:\/\/github\.com\/banshee-data\/velocity\.report\/(?:blob|tree)\/[^/]+\/(.+?)(?:[?#].*)?$/i,
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function buildGitSHA() {
  const value = process.env.VELOCITY_DOCS_GIT_SHA || "main";
  return /^[0-9a-f]{7,40}$/i.test(value) ? value : "main";
}

function githubRepositoryHref(candidate) {
  try {
    const resolved = fs.realpathSync(candidate);
    const relative = path.relative(repoRoot, resolved).replace(/\\/g, "/");
    const stat = fs.statSync(resolved);
    if (
      relative === ".." ||
      relative.startsWith("../") ||
      path.isAbsolute(relative) ||
      (!stat.isFile() && !stat.isDirectory())
    ) {
      return null;
    }
    const view = stat.isDirectory() ? "tree" : "blob";
    return `https://github.com/banshee-data/velocity.report/${view}/${buildGitSHA()}/${relative
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
  } catch {
    return null;
  }
}

function candidatesForPath(pathname, sourceDir) {
  const candidates = [];
  const direct = path.resolve(sourceDir, pathname);
  candidates.push(direct);
  if (!path.extname(pathname)) {
    candidates.push(`${direct}.md`);
  }
  candidates.push(path.join(direct, "README.md"));
  candidates.push(path.join(direct, "index.md"));
  return candidates;
}

function documentationURLForRepositoryPath(candidate) {
  if (!isWithin(repoRoot, candidate)) return null;
  const relative = path.relative(repoRoot, candidate).replace(/\\/g, "/");
  if (!relative.startsWith("docs/") && !relative.startsWith("data/")) {
    return null;
  }
  try {
    const stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      return `/${relative.split("/").map(encodeURIComponent).join("/")}/`;
    }
    if (!stat.isFile()) return null;
  } catch {
    return null;
  }
  return outputURLForSourcePath(repoRoot, candidate);
}

function isPublicHomepageRoot(candidate) {
  try {
    return fs.realpathSync(candidate) === fs.realpathSync(path.join(repoRoot, "public_html"));
  } catch {
    return false;
  }
}

function resolveHrefForInput(href, inputPath) {
  const githubPath = githubRepositoryPath(href);
  if ((isExternalHref(href) && !githubPath) || !inputPath) {
    return { href, resolved: false };
  }

  const inputRoot = path.resolve("src");
  const documentSourceDir = path.dirname(path.resolve(inputPath));
  let repositorySourceDir = documentSourceDir;
  try {
    repositorySourceDir = path.dirname(fs.realpathSync(inputPath));
  } catch {
    // Keep the docs-input path as the fallback for generated pages.
  }
  const split = splitHref(href);
  const pathname = githubPath || split.pathname;
  const query = githubPath ? "" : split.query;
  const hash = githubPath ? "" : split.hash;
  if (!pathname) return { href, resolved: false };

  const documentCandidates = candidatesForPath(pathname, documentSourceDir);
  const repositoryCandidates = candidatesForPath(pathname, repositorySourceDir);

  for (const candidate of documentCandidates) {
    if (!isWithin(inputRoot, candidate)) continue;
    try {
      if (!require("fs").statSync(candidate).isFile()) continue;
    } catch {
      continue;
    }
    const outputURL = outputURLForSourcePath(inputRoot, candidate);
    if (outputURL) {
      return { href: `${outputURL}${query}${hash}`, resolved: true };
    }
  }

  for (const candidate of repositoryCandidates) {
    const documentationURL = documentationURLForRepositoryPath(candidate);
    if (documentationURL) {
      return { href: `${documentationURL}${query}${hash}`, resolved: true };
    }
    if (isPublicHomepageRoot(candidate)) {
      return { href: "/public_html/", resolved: false, appSurface: true };
    }
    const sourceURL = githubRepositoryHref(candidate);
    if (sourceURL) return { href: `${sourceURL}${query}${hash}`, resolved: false };
  }

  // Documentation frequently refers to repository-root source paths such as
  // `internal/...` from within docs/ or data/. Link those files to the exact
  // repository revision carried by this documentation build.
  const repositoryPath = pathname.replace(/^\/+/, "");
  if (repositoryPath && !repositoryPath.startsWith("../")) {
    const repositoryCandidate = path.resolve(repoRoot, repositoryPath);
    const documentationURL = documentationURLForRepositoryPath(repositoryCandidate);
    if (documentationURL) {
      return { href: `${documentationURL}${query}${hash}`, resolved: true };
    }
    if (isPublicHomepageRoot(repositoryCandidate)) {
      return { href: "/public_html/", resolved: false, appSurface: true };
    }
    const sourceURL = githubRepositoryHref(repositoryCandidate);
    if (sourceURL) {
      return { href: `${sourceURL}${query}${hash}`, resolved: false };
    }
  }

  return { href: rewriteMarkdownHref(href), resolved: false, unavailable: true };
}

function humanizePath(inputPath) {
  const parsed = path.parse(inputPath || "");
  const base = parsed.name || inputPath || "Untitled";
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function navGroup(inputPath) {
  const normalized = String(inputPath || "").replace(/\\/g, "/");
  if (normalized.includes("/docs/radar/")) return "Radar";
  if (normalized.includes("/docs/lidar/")) return "LiDAR";
  if (normalized.includes("/docs/platform/")) return "Platform";
  if (normalized.includes("/docs/ui/")) return "UI";
  if (normalized.includes("/docs/plans/")) return "Plans";
  if (normalized.includes("/data/structures/")) return "Data Structures";
  if (normalized.includes("/data/maths/")) return "Maths";
  if (normalized.includes("/data/")) return "Data";
  if (normalized.includes("/docs/")) return "Docs";
  return "Repository";
}

function humanizeSegment(segment) {
  if (!segment) return "";
  return String(segment)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

// Markdown files make pages, but an otherwise unadorned folder does not.  A
// direct link to one of those folders would otherwise make Go's FileServer
// return its directory listing, outside the documentation application shell.
// Build small index pages for those folders so all docs/data routes remain in
// the offline site.
function buildFolderPages(inputRoot, outputPrefix, relativeDir = "") {
  const directory = path.join(inputRoot, relativeDir);
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const childFolders = [];
  const children = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const entryPath = path.join(directory, entry.name);
    const entryStat = fs.statSync(entryPath);
    const childRelative = path.join(relativeDir, entry.name);
    if (entryStat.isDirectory()) {
      const pages = buildFolderPages(inputRoot, outputPrefix, childRelative);
      childFolders.push(...pages);
      const childURL = `/${outputPrefix}/${childRelative.replace(/\\/g, "/")}/`;
      if (pages.some((page) => page.url === childURL)) {
        children.push({
          title: humanizeSegment(entry.name),
          url: childURL,
        });
      }
      continue;
    }
    if (!entryStat.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
    const sourcePath = path.join(inputRoot, childRelative);
    const url = outputURLForSourcePath(path.resolve("src"), sourcePath);
    if (url) children.push({ title: humanizePath(sourcePath), url });
  }

  if (!relativeDir) return childFolders;

  const hasFolderIndex = entries.some(
    (entry) => {
      const entryStat = fs.statSync(path.join(directory, entry.name));
      return (
        entryStat.isFile() &&
        (entry.name.toLowerCase() === "readme.md" ||
          entry.name.toLowerCase() === "index.md")
      );
    },
  );
  if (hasFolderIndex) return childFolders;

  const normalized = relativeDir.replace(/\\/g, "/");
  return [
    ...childFolders,
    {
      title: normalized.split("/").map(humanizeSegment).join(" / "),
      url: `/${outputPrefix}/${normalized}/`,
      children,
    },
  ];
}

// Build a hierarchical tree of pages keyed by URL segments. Each node has:
//   { name, segment, path, url, title, children, hasCurrent }
// A node's `url` is null when the segment has no corresponding page (a pure
// folder); the tree is otherwise navigable via the URLs alone.
function buildDocsTree(pages, currentUrl) {
  const root = { children: new Map() };
  for (const page of pages || []) {
    if (!page.url || page.url === "/") continue;
    const segments = page.url.split("/").filter(Boolean);
    if (!segments.length) continue;
    let node = root;
    let acc = "";
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      acc += "/" + segment;
      if (!node.children.has(segment)) {
        node.children.set(segment, {
          segment,
          name: humanizeSegment(segment),
          path: acc,
          url: null,
          title: null,
          children: new Map(),
        });
      }
      node = node.children.get(segment);
      if (i === segments.length - 1) {
        node.url = page.url;
        node.title = page?.data?.title || node.name;
      }
    }
  }
  function finalize(node) {
    const list = [];
    for (const child of node.children.values()) {
      const finalized = finalize(child);
      list.push(finalized);
    }
    list.sort((a, b) => {
      const aFolder = a.children.length > 0 ? 0 : 1;
      const bFolder = b.children.length > 0 ? 0 : 1;
      if (aFolder !== bFolder) return aFolder - bFolder;
      return a.name.localeCompare(b.name);
    });
    const hasCurrent =
      (currentUrl && node.url === currentUrl) || list.some((c) => c.hasCurrent);
    return {
      segment: node.segment,
      name: node.name,
      path: node.path,
      url: node.url,
      title: node.title || node.name,
      children: list,
      hasCurrent: !!hasCurrent,
    };
  }
  const finalizedRoot = finalize(root);
  return finalizedRoot.children;
}

// Breadcrumb trail for a given page URL. Each entry is `{name, url}`; the
// final entry has `url: null` (current page, not clickable). Intermediate
// segments are linked iff a page exists at that path.
function buildBreadcrumbs(currentUrl, pages) {
  const crumbs = [{ name: "Offline docs", url: "/", current: false }];
  if (!currentUrl || currentUrl === "/") {
    crumbs[0].current = true;
    crumbs[0].url = null;
    return crumbs;
  }
  const segments = currentUrl.split("/").filter(Boolean);
  const urlsByPath = new Set((pages || []).map((p) => p.url));
  let acc = "";
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    acc += "/" + segment;
    const candidate = acc + "/";
    const isLast = i === segments.length - 1;
    const url = isLast ? null : urlsByPath.has(candidate) ? candidate : null;
    crumbs.push({
      name: humanizeSegment(segment),
      url,
      current: isLast,
    });
  }
  return crumbs;
}

function githubSlugify(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[<>]/g, "")
    .replace(/[^\p{Letter}\p{Number}_\- ]/gu, "")
    .replace(/ /g, "-");
}

function configureOfflineDocs(eleventyConfig) {
  eleventyConfig.setUseGitIgnore(false);

  const markdownLibrary = markdownIt({
    html: true,
    breaks: false,
    linkify: true,
    typographer: true,
  })
    .use(markdownItAnchor, {
      permalink: markdownItAnchor.permalink.ariaHidden({
        placement: "after",
        class: "header-anchor",
        symbol: "#",
        ariaHidden: false,
      }),
      level: [1, 2, 3, 4, 5, 6],
      slugify: githubSlugify,
    })
    .use(markdownItTexmath, {
      engine: katex,
      delimiters: "dollars",
      katexOptions: {
        // throwOnError must be false: a malformed equation in a single doc
        // page should produce a visible error in that one block, not break
        // the whole offline-docs build.
        throwOnError: false,
        strict: "ignore",
        trust: true,
      },
    });

  const defaultFence =
    markdownLibrary.renderer.rules.fence ||
    function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };
  markdownLibrary.renderer.rules.fence = function (
    tokens,
    idx,
    options,
    env,
    self,
  ) {
    const token = tokens[idx];
    const language = token.info.trim().split(/\s+/)[0];
    if (language === "mermaid") {
      const escaped = markdownLibrary.utils.escapeHtml(token.content);
      return `<pre class="mermaid">${escaped}</pre>`;
    }
    return defaultFence(tokens, idx, options, env, self);
  };

  eleventyConfig.setLibrary("md", markdownLibrary);
  eleventyConfig.addGlobalData("layout", "base.njk");
  eleventyConfig.addGlobalData("docsTreeURL", docsTreeURL);
  eleventyConfig.addGlobalData("eleventyComputed", {
    permalink: (data) => {
      const inputPath = data.page?.inputPath || "";
      const rel = path.relative(path.resolve("src"), path.resolve(inputPath));
      if (rel === "docs/ui/DESIGN.md") {
        return "docs/ui/design-document/index.html";
      }
      if (!inputPath.endsWith("/README.md")) return data.permalink;
      if (rel === "README.md") return "README/index.html";
      return `${rel.slice(0, -"README.md".length)}index.html`;
    },
  });

  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/docs/ui/design/**/*.html");
  eleventyConfig.addPassthroughCopy({
    "node_modules/mermaid/dist/mermaid.esm.min.mjs":
      "assets/mermaid.esm.min.mjs",
    // KaTeX CSS references `fonts/<font>.woff2` etc. with relative URLs, so
    // place the fonts as a sibling of katex.min.css in `_site/assets/`.
    "node_modules/katex/dist/katex.min.css": "assets/katex.min.css",
    "node_modules/katex/dist/fonts": "assets/fonts",
  });

  // The mermaid ESM entry imports `./chunks/mermaid.esm.min/chunk-*.mjs` at
  // runtime, so the entry alone is not loadable in the browser. Copy each
  // sibling `.mjs` chunk into `_site/assets/chunks/mermaid.esm.min/` and skip
  // the matching `.map` files (~11 MB of sourcemaps that would inflate the
  // embedded binary for no runtime benefit).
  eleventyConfig.on("eleventy.after", () => {
    fs.writeFileSync(
      path.resolve(__dirname, "_site/.embed-stub"),
      embedStubMarker,
    );

    const chunkSrc = path.resolve(
      __dirname,
      "node_modules/mermaid/dist/chunks/mermaid.esm.min",
    );
    const chunkDest = path.resolve(
      __dirname,
      "_site/assets/chunks/mermaid.esm.min",
    );
    if (!fs.existsSync(chunkSrc)) return;
    fs.mkdirSync(chunkDest, { recursive: true });
    for (const entry of fs.readdirSync(chunkSrc)) {
      if (!entry.endsWith(".mjs")) continue;
      fs.copyFileSync(path.join(chunkSrc, entry), path.join(chunkDest, entry));
    }

    // Keep the offline docs index and metadata pages, but do not ship the raw
    // research paper PDFs inside the embedded docs tree.
    const papersDir = path.resolve(__dirname, "_site/data/maths/papers");
    if (fs.existsSync(papersDir)) {
      for (const entry of fs.readdirSync(papersDir)) {
        if (!entry.toLowerCase().endsWith(".pdf")) continue;
        fs.rmSync(path.join(papersDir, entry), { force: true });
      }
    }
  });
  eleventyConfig.addPassthroughCopy(
    "src/**/*.{png,jpg,jpeg,gif,svg,webp,json,yml,yaml,bib,txt,py,toml}",
  );

  const rootMarkdownWatchTargets = fs
    .readdirSync(repoRoot, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => `../${entry.name}`);

  for (const watchTarget of ["../docs", "../data", ...rootMarkdownWatchTargets]) {
    eleventyConfig.addWatchTarget(watchTarget);
  }

  eleventyConfig.addCollection("docsPages", (collectionApi) => {
    return collectionApi
      .getAll()
      .filter((item) => item.inputPath.endsWith(".md"))
      .sort((a, b) => a.url.localeCompare(b.url));
  });

  eleventyConfig.addGlobalData("folderPages", () => [
    ...buildFolderPages(path.resolve("src/docs"), "docs"),
    ...buildFolderPages(path.resolve("src/data"), "data"),
  ]);

  eleventyConfig.addFilter("docsTitle", (item) => {
    if (item?.data?.title) return item.data.title;
    return humanizePath(item?.inputPath || item?.page?.inputPath);
  });

  eleventyConfig.addFilter("docsNavGroups", (items) => {
    const groups = [];
    const byName = new Map();
    for (const item of items || []) {
      const groupName = navGroup(item.inputPath);
      if (!byName.has(groupName)) {
        const group = { name: groupName, items: [] };
        byName.set(groupName, group);
        groups.push(group);
      }
      byName.get(groupName).items.push(item);
    }
    return groups;
  });

  eleventyConfig.addFilter("docsTree", (items, currentUrl) =>
    buildDocsTree(items, currentUrl),
  );

  eleventyConfig.addFilter("breadcrumbs", (currentUrl, items) =>
    buildBreadcrumbs(currentUrl, items),
  );

  eleventyConfig.addFilter("titleFromPath", humanizePath);
  eleventyConfig.addFilter("navGroup", navGroup);
  eleventyConfig.addFilter("docsRelativeUrl", relativeURLForPage);

  eleventyConfig.addTransform("rewrite-md-hrefs", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) {
      return content;
    }
    // Every tree link is generated and already marked data-docs-internal.
    if (this.page.url === docsTreeURL) return content;
    const $ = cheerio.load(content, { decodeEntities: false });
    $("a[href]").each((_, element) => {
      const link = $(element);
      const href = link.attr("href");
      if (!isSafeLinkHref(href)) {
        link.removeAttr("href");
        return;
      }
      if (link.attr("data-docs-internal") !== undefined) return;
      if (link.attr("data-docs-app-surface") !== undefined) return;
      const result = resolveHrefForInput(href, this.inputPath);
      if (result.resolved) link.attr("data-docs-internal", "true");
      if (result.appSurface) {
        link.attr("data-docs-app-surface", "true");
      }
      if (result.unavailable) {
        link.replaceWith($("<code>").text(link.text()));
        return;
      }
      const target = result.appSurface
        ? result.href
        : relativeURLForPage(result.href, this.page.url || "/");
      if (isSafeLinkHref(target)) link.attr("href", target);
      else link.removeAttr("href");
    });
    return $.html();
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_layouts",
      data: "_data",
    },
    templateFormats: ["md", "njk"],
    htmlTemplateEngine: false,
    markdownTemplateEngine: false,
  };
}

module.exports = configureOfflineDocs;
module.exports._test = {
  buildBreadcrumbs,
  buildDocsTree,
  buildFolderPages,
  candidatesForPath,
  docsTreeURL,
  documentationURLForRepositoryPath,
  githubRepositoryHref,
  githubRepositoryPath,
  githubSlugify,
  humanizePath,
  humanizeSegment,
  isExternalHref,
  isPublicHomepageRoot,
  isWithin,
  navGroup,
  outputURLForSourcePath,
  relativeURLForPage,
  resolveHrefForInput,
  rewriteMarkdownHref,
  splitHref,
};
