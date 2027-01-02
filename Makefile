#  _       __    _     ____  ____  _   _     ____
# | |\/|  / /\  | |_/ | |_  | |_  | | | |   | |_
# |_|  | /_/--\ |_| \ |_|__ |_|   |_| |_|__ |_|__

VERSION := 0.5.1-pre53

# =============================================================================
# LIDAR DATA DIRECTORIES
# =============================================================================
# Four independent paths, because they have different access patterns and
# belong on different devices.
#
# Captures are read-only and large: tens of gigabytes per site, usually on an
# external volume. Recordings, annotation packs and plots are written, often
# while those captures are being read. Deriving the write paths from the capture
# — which is what the code used to do — puts both on one device, and a replay
# then contends with itself for its bandwidth. So the three write paths default
# to the internal disk and the capture path is the only one an operator points
# at external storage.
#
# Defaults are repo-relative so they work on any machine. Machine-specific
# paths belong in local.mk (untracked, included below), not in this file:
#
#     # local.mk
#     LIDAR_PCAP_DIR = /Volumes/lidar/lidar/pcaps
#
# or per invocation: make dev-go-lidar LIDAR_PCAP_DIR=/Volumes/lidar/lidar/pcaps
# Untracked local overrides, included before the defaults so that either `=`
# or `?=` in local.mk takes effect: the `?=` below then leaves anything it
# already set alone. Optional, so a fresh clone needs no such file.
-include local.mk

# The managed launcher cannot monitor a detached Go server or a remote replay
# it starts via HTTP. Keep the direct Make entry points available, but refuse
# these goals under supervision even without the installed storage profile.
ifeq ($(VR_STORAGE_MANAGED),1)
vr_unsupervised_goals := $(filter dev-go dev-go-lidar dev-go-lidar-trace dev-go-lidar-both scene-assets scene-variants,$(MAKECMDGOALS))
ifneq ($(vr_unsupervised_goals),)
$(error Storage hold. Managed launcher cannot supervise the evidence writer for $(vr_unsupervised_goals))
endif
endif

# A local installation is shared by future linked checkouts. A fresh clone
# has no profile and keeps the normal developer and CI defaults.
ifndef vr_storage_loaded
vr_common_dir := $(shell git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
ifneq ($(vr_common_dir),)
-include $(vr_common_dir)/agent-storage/profile.mk
endif
endif

LIDAR_DATA_DIR ?= ../sensor_data/lidar
LIDAR_PCAP_DIR ?= $(LIDAR_DATA_DIR)
LIDAR_VRLOG_DIR ?= $(LIDAR_DATA_DIR)/vrlog
LIDAR_PLOTS_DIR ?= $(LIDAR_DATA_DIR)/plots
LIDAR_ANNOTATION_DIR ?= $(LIDAR_DATA_DIR)/annotation-packs
# The published dataset root: the directory holding manifest.json, raw/ and
# derived/. It must sit under LIDAR_PCAP_DIR, because the server resolves every
# replay path against that directory and refuses anything outside it. Clip
# staging writes into it; the scene publisher replays from it.
S2_CORPUS_DIR ?= $(LIDAR_PCAP_DIR)/sf-street-speeds

# Passed by every dev target that starts the LiDAR pipeline. The Makefile owns
# the defaults and passes them as explicit CLI flags so the binary gets the
# same resolved paths regardless of its working directory.
LIDAR_DIR_FLAGS := --lidar-pcap-dir=$(abspath $(LIDAR_PCAP_DIR)) --lidar-vrlog-dir=$(abspath $(LIDAR_VRLOG_DIR)) --lidar-plots-dir=$(abspath $(LIDAR_PLOTS_DIR)) --lidar-annotation-dir=$(abspath $(LIDAR_ANNOTATION_DIR)) --lidar-dataset-dir=$(abspath $(S2_CORPUS_DIR)) --lidar-config-dir=$(CURDIR)/config

# =============================================================================
# HELP TARGET (default)
# =============================================================================

.PHONY: help
help:
	@echo "velocity.report - Make Targets"
	@echo "=============================="
	@echo ""
	@echo "Most targets follow <action>-<subsystem>[-<variant>]."
	@echo "Run make format, make lint, and make test for the local quality checks."
	@echo ""
	@echo "GO SERVER AND SVELTEKIT WEB APP:"
	@echo "  dev-go               Start the background Go server on port 8080 (radar disabled)"
	@echo "  dev-go-lidar         Start the Go server with LiDAR and gRPC forwarding"
	@echo "  dev-go-lidar-trace   Start dev-go-lidar with trace logging"
	@echo "  dev-go-lidar-both    Start the Go server with LiDAR, gRPC and UDP (foreground UDP on port 2370)"
	@echo "  dev-go-kill-server   Stop the background Go server"
	@echo "  install-web          Install SvelteKit dependencies (shared cache via pnpm, local via npm)"
	@echo "  dev-web              Start the SvelteKit dev server on port 5173"
	@echo "  build-web            Build the SvelteKit app into web/build/"
	@echo "  activate-web-cache   Link this worktree to the shared web dependency cache"
	@echo ""
	@echo "PUBLIC SITE (public_html/):"
	@echo "  install-public-html           Install public site dependencies"
	@echo "  dev-public-html               Start the public site preview on port 8090"
	@echo "  dev-public-html-kill          Stop public site preview processes"
	@echo "  build-public-html             Build into public_html/_site/ for hosting at /"
	@echo "  test-public-html              Run the public site's scene-viewer tests"
	@echo "  build-public-html-image       Build and verify the Pi image's copy for /public_html/"
	@echo "  verify-public-html-image-build Verify the generated Pi image site without rebuilding it"
	@echo ""
	@echo "EMBEDDED REPOSITORY DOCS (docs_html/):"
	@echo "  install-docs-offline   Install offline docs dependencies in docs_html/"
	@echo "  dev-docs-offline       Start the repository docs preview on port 8093"
	@echo "  dev-docs-offline-kill  Stop repository docs preview processes"
	@echo "  build-docs-offline     Build docs_html/_site/ for embedding at /docs/"
	@echo "  test-docs-offline      Run the repository docs tests"
	@echo "  test-docs-offline-cov  Run the repository docs tests with 98% line thresholds"
	@echo "  test-docs-offline-routes Check the built site through the embedded /docs/ handler"
	@echo "  lint-docs-offline      Check links in the generated repository docs"
	@echo "  check-docs-embed-context Check that the built docs survive the static build's Docker context"
	@echo ""
	@echo "VELOCITY BINARIES AND RASPBERRY PI IMAGES:"
	@echo "  build-velocity       Build the multi-call binary at ./velocity (local, libpcap)"
	@echo "  build-radar-local    Build the local dev binary (default: velocity-report-local, libpcap)"
	@echo "  build-velocity-linux Build velocity for Linux ARM64 with pcap"
	@echo "  build-velocity-mac   Build velocity for macOS ARM64 with pcap"
	@echo "  build-velocity-mac-intel Build velocity for macOS AMD64 with pcap"
	@echo "  build-velocity-linux-docker Stage the static ARM64 binary in image/velocity-binaries/"
	@echo "  build-velocity-static       Build fully static linux/amd64 + linux/arm64 (zig+musl+libpcap.a)"
	@echo "  build-velocity-static-amd64 Build fully static linux/amd64 only"
	@echo "  build-velocity-static-arm64 Build fully static linux/arm64 only"
	@echo "  test-velocity-static-arm64-vm    Test the static ARM64 binary in a QEMU VM"
	@echo "  test-velocity-static-golden-pcap Test the static AMD64 binary against the canonical LiDAR capture"
	@echo "  release-build-linux-binaries Build release Linux ARM64 binaries and embedded assets"
	@echo "  release-radar-remote Build the release binary and deploy it to DEPLOY_HOST (default velocity.local)"
	@echo "  release-build-darwin-radar Build the macOS ARM64 velocity release and embedded assets"
	@echo "  release-build-image-from-staged-binaries Build release image from downloaded binaries"
	@echo "  build-image-deps     Check host tools required to build the Pi image"
	@echo "  build-image          Build RPi image with static ARM64 image binary"
	@echo "  flash-image          Flash latest image to SD card (DISK=/dev/diskN, macOS)"
	@echo "  clean-images         Remove old images, keeping only the latest build"
	@echo "  build-embedded-assets Build static assets embedded in release binaries"
	@echo "  wiring               Generate radar wiring diagram (WireViz)"
	@echo ""
	@echo "MACOS VISUALISER:"
	@echo "  build-mac            Build macOS LiDAR visualiser (Xcode)"
	@echo "  build-ios            Build the unsigned iPhone and iPad simulator app"
	@echo "  test-ios             Test the iOS recorder on macOS loopback"
	@echo "  test-ios-ui          Test capture and Files export on an iPad simulator"
	@echo "  archive-ios          Archive a signed iPhone and iPad build"
	@echo "  testflight-ios       Archive and upload an internal-only iOS build"
	@echo "  dmg-mac              Create versioned DMG (includes git SHA)"
	@echo "  dmg-mac-release      Create release DMG (version only, no SHA)"
	@echo "  sign-mac             Codesign .app with Developer ID (Hardened Runtime)"
	@echo "  notarise-mac         Notarise DMG and staple ticket"
	@echo "  verify-mac           Verify codesign, Gatekeeper, and staple"
	@echo "  verify-mac-dmg       Verify downloaded DMG (DMG=/path/to/file.dmg)"
	@echo "  release-mac          Full release: build, sign, DMG, notarise, verify"
	@echo "  clean-mac            Clean macOS visualiser build artefacts"
	@echo "  run-mac              Run macOS visualiser (requires build-mac)"
	@echo "  dev-mac              Kill, build (Debug), and run macOS visualiser"
	@echo "  debug-mac-cycles     Run under lldb, logging the stack behind every AttributeGraph cycle"
	@echo "  debug-grpc-probe     Stream with a second gRPC client to isolate a stall (ADDR/GAP/WINDOW)"
	@echo "  debug-grpc-soak      Long multi-client soak to confirm the transport fix (CLIENTS/DURATION)"
	@echo ""
	@echo "PROTOBUF CODE GENERATION:"
	@echo "  proto-gen            Generate protobuf stubs for all languages"
	@echo "  proto-gen-go         Generate Go protobuf stubs (visualiser + recording domain)"
	@echo "  proto-gen-swift      Generate Swift protobuf stubs (macOS visualiser)"
	@echo ""
	@echo "INSTALLATION:"
	@echo "  install-python       Set up the Python developer-tooling virtual environment"
	@echo "  install-typst        Install host Typst binary into ./bin for local report generation"
	@echo "  install-scene-capture        Install scene-capture tool dependencies (pnpm/npm)"
	@echo "  install-scene-capture-browser Also download the pinned headless Chromium (large download)"
	@echo "  install-transcribe   Install the two speech-recognition engines for podcast-transcribe (pipx)"
	@echo ""
	@echo "DEVICE ACCESS:"
	@echo "  dev-ssh              SSH to velocity@velocity.local (refreshes known_hosts if key rotated)"
	@echo "  dev-ssh-audit        Remote health-check on a freshly booted Pi (9-step audit)"
	@echo ""
	@echo "VISUALISER TOOLS:"
	@echo "  dev-vis-server       Start a gRPC server (VIS_MODE=synthetic|replay|live, replay requires VIS_LOG)"
	@echo "  record-sample        Generate sample .vrlog file for testing"
	@echo "  vrlog-analyse        Generate analysis.json for a .vrlog (VRLOG=path)"
	@echo "  vrlog-compare        Compare two .vrlog analyses (VRLOG_A=path VRLOG_B=path)"
	@echo ""
	@echo "DIAGNOSTIC TOOLS:"
	@echo "  serial-harness       Probe /api/serial/* directly (HOST=, CMD=devices|diagnose|test, ARGS=)"
	@echo ""
	@echo "TESTING:"
	@echo "  test                 Run maintained suites (Go, Python, web, both sites, macOS, and scene tools)"
	@echo "  test-go              Run Go unit tests"
	@echo "  test-go-cov          Run Go tests with coverage"
	@echo "  test-go-cov-pcap     Go coverage profile (pcap tag, no internal/api) for the LOC chart"
	@echo "  test-go-coverage-summary Show coverage summary for cmd/ and internal/"
	@echo "  test-go-changed-coverage Enforce 98% coverage for branch-added internal Go files"
	@echo "  test-go-coverage-gate Enforce the 82% per-file Go coverage floor"
	@echo "  test-python          Run Python script/tool tests"
	@echo "  test-python-cov      Run Python script/tool tests with coverage"
	@echo "  test-web             Run web tests (Jest)"
	@echo "  test-web-cov         Run web tests with coverage"
	@echo "  test-mac             Run macOS visualiser tests (XCTest)"
	@echo "  test-mac-cov         Run macOS tests with coverage"
	@echo "  coverage             Run coverage for Go, Python, web, offline docs, and macOS"
	@echo "  loc-coverage-chart   Render LOC + coverage SVG to dist/loc-coverage.svg"
	@echo ""
	@echo "PERFORMANCE:"
	@echo "  test-perf            Perf gate for one profile (PROFILE=full|l3-only|detect)"
	@echo "  test-perf-all        Perf gate across every gated profile"
	@echo "  test-perf-ab         Benchmark BASE (default: merge base) against this tree, alternately"
	@echo "  perf-baseline        Capture a baseline for one profile (median of 5 runs)"
	@echo "  perf-baseline-all    Capture baselines for every gated profile"
	@echo ""
	@echo "EVIDENCE:"
	@echo "  evidence-run         Replay the corpus, writing immutable observations (RUN=, CASE=, EVIDENCE_DURATION=)"
	@echo "  evidence-paths       Show capture, evidence, recording, plot, and annotation paths"
	@echo "  run-settling-eval    Measure a capture's convergence frame (PCAP=)"
	@echo ""
	@echo "    Use evidence-paths to check defaults before overriding paths in local.mk."
	@echo ""
	@echo "DATABASE MIGRATIONS:"
	@echo "  migrate-up           Apply all pending migrations"
	@echo "  migrate-down         Rollback one migration"
	@echo "  migrate-status       Show current migration status"
	@echo "  migrate-detect       Detect schema version (for legacy databases)"
	@echo "  migrate-version      Migrate to specific version (VERSION=N)"
	@echo "  migrate-force        Force version (recovery, VERSION=N)"
	@echo "  migrate-baseline     Set baseline version (VERSION=N)"
	@echo "  schema-sync          Regenerate schema.sql from latest migrations"
	@echo "  schema-erd           Generate schema SVG from schema.sql"
	@echo "  schema-erd-dot       Generate SCHEMA.dot from schema.sql"
	@echo "  schema-erd-from-dot  Render schema SVG from SCHEMA.dot or DOT=/path/to/file.dot"
	@echo ""
	@echo "FORMATTING (mutating):"
	@echo "  format               Format aggregate code surfaces (Go + Web + macOS + SQL + Markdown)"
	@echo "  format-go            Format Go code (gofmt)"
	@echo "  format-python        Format Python code (black + ruff)"
	@echo "  format-web           Format web code (prettier)"
	@echo "  format-mac           Format macOS Swift code (swift-format)"
	@echo "  format-docs          Format Markdown files (prettier)"
	@echo "  format-sql           Format SQL files (sql-formatter)"
	@echo ""
	@echo "LINTING (non-mutating, CI-friendly):"
	@echo "  lint                 Lint aggregate code surfaces, fail if formatting needed"
	@echo "  lint-go              Check Go formatting"
	@echo "  lint-python          Check Python formatting"
	@echo "  lint-web             Check web formatting"
	@echo "  check-mermaid        Validate Mermaid code fences in Markdown docs"
	@echo "  lint-docs            Run repository Markdown and documentation checks"
	@echo "  check-md-links       Check relative Markdown links and backtick paths"
	@echo "  check-docs-format    Check Markdown formatting with the pinned prettier"
	@echo "  check-devlog         Validate development log fragments"
	@echo "  check-no-results     Reject experiment result directories in the Git index"
	@echo "  check-prose-width    Advisory: report prose lines over 99 columns"
	@echo "  check-geometry-wording Reject wording that describes measured geometry as models or plans (D-38)"
	@echo ""
	@echo "TUNING CONFIGURATION:"
	@echo "  config-migrate       Convert a legacy flat tuning JSON to schema v2 (IN=... [OUT=...])"
	@echo "  config-validate      Validate a schema v2 tuning JSON (TUNING_CONFIG=...)"
	@echo "  selectors-validate   Validate a segment selector file (SELECTORS=...)"
	@echo "  check-config-order   Validate tuning key order consistency"
	@echo "  sync-config-order    Rewrite tuning sources to canonical key order"
	@echo "  check-config-maths   Validate config maths keys across docs, tuning JSON, and Go surfaces"
	@echo ""
	@echo "DIAGRAMS:"
	@echo "  install-diagrams     Install build123d (3D CAD kernel) into shared venv"
	@echo "  render-diagrams      Generate rack-mount SVG sheets (front, ortho, isometric)"
	@echo "  render-overlays      Generate guide-image SVG overlays (beam cones, annotations)"
	@echo "  render               Run all render targets (diagrams + overlays)"
	@echo "  render-scene-data    Re-apply marks and overrides to the site index, page data and map (no archive needed)"
	@echo "  check-scene-data     Fail if the generated scene files differ from what the generator writes"
	@echo "  render-s2-hilbert    Generate S2 Hilbert-curve SVG assets for the docs infographic"
	@echo "  render-s2-composite  Generate the four-cell L10 Hilbert orientation composite"
	@echo "  test-s2-hilbert      Run the S2 Hilbert generator test suite"
	@echo ""
	@echo "SCENE WEB ASSETS (from the S2 corpus of trimmed captures):"
	@echo "  render-scene-map     Rebuild the scene index, map and pages from the configured archive"
	@echo "  render-scene-map-mac Rebuild from the default macOS archive path (SCENE_ARCHIVE_MAC)"
	@echo "  render-scene-map-linux Rebuild from the default Linux archive path (SCENE_ARCHIVE_LINUX)"
	@echo "  scene-assets         Rebuild every outstanding scene recording, then the pages"
	@echo "  scene-assets-status  What is outstanding and roughly how long it will take"
	@echo "  scene-assets-clean   Drop the .rebuilt markers so a rebuild runs again"
	@echo "  scene-variants SET=path.json         One window per tuning config of a set, each a web scene"
	@echo "  scene-variants-status SET=path.json  Which variants are made, and whether every config applies"
	@echo "  scene-variants-recipes SET=path.json RECIPE=base.json  A scene-capture recipe per variant"
	@echo "  scene-corpus-verify  Check the corpus against its manifest (SHA=1 for digests)"
	@echo "    SITES=\"a b\" limits any of these to named sites; FORCE=1 ignores markers"
	@echo ""
	@echo "SCENE CAPTURE:"
	@echo "  capture-scene RECIPE=path.json  Capture deterministic stills from a recipe (see docs/plans/lidar-deterministic-scene-capture-plan.md)"
	@echo "  test-scene-capture              Run the scene-capture tool's own test suite"
	@echo ""
	@echo "UTILITIES:"
	@echo "  test-devlog          Test development log tooling"
	@echo "  devlog-consolidate   Fold landed fragments into the journal (requires gh)"
	@echo "  version-exact        Update version across codebase (VER=0.5.1 [TARGETS=...])"
	@echo "  update-release-json  Refresh release.json/os-list from GitHub Releases (ARGS='--ci --channel prerelease --validate')"
	@echo "  log-go-tail          Tail most recent Go server log"
	@echo "  log-go-cat           Cat most recent Go server log"
	@echo "  log-go-tail-all      Tail most recent Go server log plus debug log"
	@echo "  git-fs               Show the git files that differ from main"
	@echo "  data-logistics       Pick internal-disk folders to move to lidar/NAS (curses; ARGS='--min-mb 500')"
	@echo "  data-logistics-scan  List those folders with size, age and git/PR state (read-only)"
	@echo "  agent-storage-check  Check estimated phase growth against disk and checkout limits"
	@echo "  data-logistics-worktrees  Picker over .claude/worktrees, 500 MB+ (-dry: check only)"
	@echo "  data-logistics-growth Live table of which folders are growing, and how fast (ARGS='--every 900')"
	@echo ""
	@echo "CAPTURE ANALYSIS AND PLOTTING:"
	@echo "  build-pcap-split     Build the PCAP motion/static segmentation tool"
	@echo "  run-pcap-split       Split a PCAP into motion/static segments (PCAP=path)"
	@echo "  plot-noise-sweep     Generate noise sweep line plot (FILE=data.csv)"
	@echo "  plot-multisweep      Generate multi-parameter grid (FILE=data.csv)"
	@echo "  plot-noise-buckets   Generate per-noise bar charts (FILE=data.csv)"
	@echo "  profile-macos-lidar  Poll Go/Swift process metrics, then auto-start PCAP replay"
	@echo "  run-pcap-stats       PCAP capture stats — frame rate, RPM (PCAP=path)"
	@echo "  run-pcap-stats-10s   PCAP per-10s frame rate (PCAP=path)"
	@echo ""
	@echo "API SHORTCUTS (LiDAR HTTP API):"
	@echo "  api-grid-status      Get grid status"
	@echo "  api-grid-reset       Reset background grid"
	@echo "  api-grid-heatmap     Get grid heatmap"
	@echo "  api-snapshot         Get current snapshot"
	@echo "  api-snapshots        List all snapshots"
	@echo "  api-acceptance       Get acceptance metrics"
	@echo "  api-acceptance-reset Reset acceptance counters"
	@echo "  api-params           Get algorithm parameters"
	@echo "  api-params-set       Set parameters (PARAMS='{...}')"
	@echo "  api-persist          Trigger snapshot persistence"
	@echo "  api-export-snapshot  Export specific snapshot"
	@echo "  api-export-next-frame Export next LiDAR frame"
	@echo "  api-status           Get server status"
	@echo "  api-start-pcap       Start PCAP replay (PCAP=file.pcap)"
	@echo "  api-stop-pcap        Stop PCAP replay"
	@echo "  api-switch-data-source Switch live/pcap (SOURCE=live|pcap)"
	@echo ""
	@echo "DEPRECATED PUBLIC SITE ALIASES (use the target on the right):"
	@echo "  install-docs                  -> install-public-html"
	@echo "  dev-docs                      -> dev-public-html"
	@echo "  dev-docs-kill                 -> dev-public-html-kill"
	@echo "  build-docs                    -> build-public-html"
	@echo "  build-docs-public-html        -> build-public-html-image"
	@echo "  verify-docs-public-html-build -> verify-public-html-image-build"
	@echo ""
	@echo "DEPRECATED STATIC BINARY ALIASES:"
	@echo "  build-radar-static            -> build-velocity-static"
	@echo "  build-radar-static-amd64      -> build-velocity-static-amd64"
	@echo "  build-radar-static-arm64      -> build-velocity-static-arm64"
	@echo "  build-radar-linux-docker      -> build-velocity-linux-docker"
	@echo "  test-radar-static-arm64-vm    -> test-velocity-static-arm64-vm"
	@echo "  test-radar-static-golden-pcap -> test-velocity-static-golden-pcap"
	@echo ""
	@echo "OTHER COMPATIBILITY ALIASES:"
	@echo "  build-radar-linux     -> build-velocity-linux"
	@echo "  build-radar-mac       -> build-velocity-mac"
	@echo "  build-radar-mac-intel -> build-velocity-mac-intel"
	@echo "  build-ctl             -> build-velocity"
	@echo "  build-ctl-linux       -> build-velocity-linux"
	@echo "  build-tools           -> build-velocity"
	@echo "  check-config-maths-strict -> check-config-maths"
	@echo ""
	@echo "See COMMANDS.md for workflows and the Makefile for internal targets."

.DEFAULT_GOAL := help

# =============================================================================
# VERSION INFORMATION
# =============================================================================
GIT_SHA := $(shell git rev-parse HEAD 2>/dev/null || echo "unknown")
GIT_SHA_SHORT := $(shell printf '%.7s' '$(GIT_SHA)')
BUILD_TIME := $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")
# Committer date of HEAD in UTC. Content embedded in the binary (the offline
# docs) is stamped with this rather than BUILD_TIME, so two builds of one
# commit embed identical bytes; scripts/build-radar-static.sh stamps the
# static binary the same way.
COMMIT_TIME := $(shell TZ=UTC git log -1 --format='%cd' --date='format:%Y-%m-%dT%H:%M:%SZ' HEAD 2>/dev/null || echo "unknown")
BUILD_TS_COMPACT := $(subst -,,$(subst :,,$(BUILD_TIME)))
DEV_VERSION := $(subst -,.,$(VERSION))
LDFLAGS := $(EXTRA_LDFLAGS) -X 'github.com/banshee-data/velocity.report/internal/version.Version=$(VERSION)' -X 'github.com/banshee-data/velocity.report/internal/version.GitSHA=$(GIT_SHA)' -X 'github.com/banshee-data/velocity.report/internal/version.BuildTime=$(BUILD_TIME)'

# Build tags for the velocity binary. Always pcap. The typst PDF engine is
# bundled into the binary (typst_embed) by default so distributed builds need no
# runtime download or separate install; the build targets fetch the right typst
# binary for the target platform first. Set TYPST_EMBED=0 for a fast, offline
# dev build that relies on PATH / the runtime downloader instead.
TYPST_EMBED ?= 1
VELOCITY_BUILD_TAGS := pcap
ifeq ($(TYPST_EMBED),1)
VELOCITY_BUILD_TAGS := pcap,typst_embed
endif

# Typst engine version and target selection for downloads.
TYPST_VERSION ?= 0.13.1
TYPST_DIST := internal/report/typst/typstbin/dist/typst
TYPST_GOOS ?= $(shell go env GOOS)
TYPST_GOARCH ?= $(shell go env GOARCH)

# ensure-typst-dist: fetch the typst binary for $(1)/$(2) into the embed dir
# when embedding is enabled (no-op otherwise). Cached per target by the script.
ensure-typst-dist = @if [ "$(TYPST_EMBED)" = "1" ]; then ./scripts/download-typst.sh "$(TYPST_VERSION)" "$(1)" "$(2)" "$(TYPST_DIST)"; fi
WEB_DIR = web
WEB_CACHE_SCRIPT = ./scripts/ensure-shared-web-node-modules.sh

.PHONY: print-version
print-version:
	@echo $(VERSION)


# =============================================================================
# BUILD TARGETS (Go cross-compilation)
# =============================================================================

# Single multi-call `velocity` binary: server (serve), device, and tune (sweep)
# applets dispatched by argv[0]/namespace. Replaces the former separate
# velocity-report / velocity-ctl / sweep builds. The build-radar-* / build-ctl*
# / build-tools names below are kept as compatibility aliases so existing dev
# workflows, docs, and CI keep working.
build-velocity:
	@./scripts/ensure-web-stub.sh
	@$(MAKE) ensure-offline-docs-build
	$(call ensure-typst-dist,$(TYPST_GOOS),$(TYPST_GOARCH))
	go build -tags=$(VELOCITY_BUILD_TAGS) -ldflags "$(LDFLAGS)" -o velocity ./cmd/velocity

build-velocity-linux:
	@./scripts/ensure-web-stub.sh
	@$(MAKE) ensure-offline-docs-build
	$(call ensure-typst-dist,linux,arm64)
	GOOS=linux GOARCH=arm64 go build -tags=$(VELOCITY_BUILD_TAGS) -ldflags "$(LDFLAGS)" -o $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-linux-arm64-$(GIT_SHA_SHORT) ./cmd/velocity
	@rm -f velocity-report-linux-arm64
	@ln -snf $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-linux-arm64-$(GIT_SHA_SHORT) velocity-linux-arm64
	@echo "Latest Linux build: velocity-linux-arm64 -> $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-linux-arm64-$(GIT_SHA_SHORT)"

build-velocity-mac:
	@./scripts/ensure-web-stub.sh
	@$(MAKE) ensure-offline-docs-build
	$(call ensure-typst-dist,darwin,arm64)
	GOOS=darwin GOARCH=arm64 go build -tags=$(VELOCITY_BUILD_TAGS) -ldflags "$(LDFLAGS)" -o $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-arm64-$(GIT_SHA_SHORT) ./cmd/velocity
	@rm -f velocity-report-mac-arm64
	@ln -snf $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-arm64-$(GIT_SHA_SHORT) velocity-mac-arm64
	@echo "Latest macOS ARM64 build: velocity-mac-arm64 -> $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-arm64-$(GIT_SHA_SHORT)"

build-velocity-mac-intel:
	@./scripts/ensure-web-stub.sh
	@$(MAKE) ensure-offline-docs-build
	$(call ensure-typst-dist,darwin,amd64)
	GOOS=darwin GOARCH=amd64 go build -tags=$(VELOCITY_BUILD_TAGS) -ldflags "$(LDFLAGS)" -o $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-amd64-$(GIT_SHA_SHORT) ./cmd/velocity
	@rm -f velocity-report-mac-amd64
	@ln -snf $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-amd64-$(GIT_SHA_SHORT) velocity-mac-amd64
	@echo "Latest macOS AMD64 build: velocity-mac-amd64 -> $(BUILD_TS_COMPACT)-velocity-$(DEV_VERSION)-darwin-amd64-$(GIT_SHA_SHORT)"

# Compatibility aliases (folded binaries → single velocity binary).
build-radar-linux: build-velocity-linux
build-radar-mac: build-velocity-mac
build-radar-mac-intel: build-velocity-mac-intel
build-ctl: build-velocity
build-ctl-linux: build-velocity-linux
build-tools: build-velocity

LIDAR_EVAL_BIN ?= bin/lidar-ground-truth-eval
.PHONY: build-lidar-eval
build-lidar-eval: ## Build the offline labelled evaluation CLI with source stamps
	@mkdir -p "$(dir $(LIDAR_EVAL_BIN))"
	go build -ldflags "$(LDFLAGS)" -o "$(LIDAR_EVAL_BIN)" ./cmd/tools/lidar-ground-truth-eval

.PHONY: build-velocity-linux-docker
build-velocity-linux-docker:
	@VERSION="$(VERSION)" BUILD_TIME="$(BUILD_TIME)" GIT_SHA="$(GIT_SHA)" ./image/scripts/build-image.sh --binaries-only
	@echo "Binaries available:"; ls -l image/velocity-binaries || true

VELOCITY_LOCAL_BIN ?= velocity-report-local

build-radar-local:
	@./scripts/ensure-web-stub.sh
	@$(MAKE) ensure-offline-docs-build
	$(call ensure-typst-dist,$(TYPST_GOOS),$(TYPST_GOARCH))
	go build -tags=$(VELOCITY_BUILD_TAGS) -ldflags "$(LDFLAGS)" -o "$(VELOCITY_LOCAL_BIN)" ./cmd/velocity

# Download a typst binary into the embed dir for the selected target (default:
# host). The next `-tags typst_embed` build bakes it into the velocity binary.
# Override TYPST_GOOS / TYPST_GOARCH for cross-target downloads.
.PHONY: install-typst-dist
install-typst-dist:
	@./scripts/download-typst.sh "$(TYPST_VERSION)" "$(TYPST_GOOS)" "$(TYPST_GOARCH)" "$(TYPST_DIST)"

# Compatibility aliases: typst is now embedded by default, so these are the same
# as build-velocity-linux. Kept so existing docs/scripts keep working.
.PHONY: build-velocity-linux-embed
build-velocity-linux-embed: build-velocity-linux
build-radar-linux-embed: build-velocity-linux

# Developer convenience: install typst for the host platform into ./bin so the
# report pipeline can find it (add bin/ to PATH).
.PHONY: install-typst
install-typst:
	@if [ -x bin/typst ]; then \
		echo "bin/typst already present ($$(bin/typst --version 2>/dev/null || echo unknown)); skipping download"; \
	else \
		./scripts/download-typst.sh "$(TYPST_VERSION)" "$(TYPST_GOOS)" "$(TYPST_GOARCH)" "bin/typst"; \
		echo "Installed bin/typst — add $(CURDIR)/bin to PATH"; \
	fi

# Fully static linux/amd64 + linux/arm64 builds, performed entirely
# inside a hermetic Docker image (image/Dockerfile.static-build) that
# bundles zig + go + cmake + the libpcap submodule. The host only needs
# docker and git. Produces self-contained ELF binaries with no glibc /
# libpcap.so / libnl etc. runtime dependencies.
#
# BUILD_TIME defaults to the HEAD commit's committer date (UTC), so the
# same source produces the same binary regardless of when you build.
.PHONY: build-velocity-static build-velocity-static-amd64 build-velocity-static-arm64 test-velocity-static-arm64-vm test-velocity-static-golden-pcap
# BUILD_TIME is intentionally not forwarded — the script defaults it to
# the HEAD commit's committer date so the same source produces the same
# binary. Override by exporting BUILD_TIME in the environment.
build-velocity-static:
	@VERSION="$(VERSION)" GIT_SHA="$(GIT_SHA)" ./scripts/build-radar-static.sh

build-velocity-static-amd64:
	@VERSION="$(VERSION)" GIT_SHA="$(GIT_SHA)" ARCHES=amd64 ./scripts/build-radar-static.sh

build-velocity-static-arm64:
	@VERSION="$(VERSION)" GIT_SHA="$(GIT_SHA)" ARCHES=arm64 ./scripts/build-radar-static.sh

test-velocity-static-arm64-vm:
	@bin=$$(find build/static -maxdepth 1 -type f -name 'velocity-report-*-linux-arm64-*-static' -print | head -n1); \
	[ -n "$$bin" ] || { echo "no ARM64 static binary found; run make build-velocity-static-arm64" >&2; exit 1; }; \
	./scripts/test-static-arm64-vm.sh "$$bin"

test-velocity-static-golden-pcap:
	@bin=$$(find build/static -maxdepth 1 -type f -name 'velocity-report-*-linux-amd64-*-static' -print | head -n1); \
	[ -n "$$bin" ] || { echo "no AMD64 static binary found; run make build-velocity-static-amd64" >&2; exit 1; }; \
	./scripts/test-static-golden-pcap.sh "$$bin"

# Deprecated static binary commands. Keep these aliases during migration.
.PHONY: build-radar-static build-radar-static-amd64 build-radar-static-arm64 build-radar-linux-docker test-radar-static-arm64-vm test-radar-static-golden-pcap
build-radar-static: build-velocity-static
build-radar-static-amd64: build-velocity-static-amd64
build-radar-static-arm64: build-velocity-static-arm64
build-radar-linux-docker: build-velocity-linux-docker
test-radar-static-arm64-vm: test-velocity-static-arm64-vm
test-radar-static-golden-pcap: test-velocity-static-golden-pcap

# Run settling-eval convergence evaluation against a PCAP file.
# Defaults to the kirk0 perf baseline capture (port 2369). Override any variable as needed.
# Usage: make run-settling-eval [PCAP=capture.pcap] [PORT=2368] [TUNING=config/tuning.defaults.json] [OUTPUT=report.json]
SETTLING_EVAL_PCAP ?= internal/lidar/perf/pcap/kirk0.pcapng
SETTLING_EVAL_PORT ?= 2369
run-settling-eval: PCAP ?= $(SETTLING_EVAL_PCAP)
run-settling-eval: PORT ?= $(SETTLING_EVAL_PORT)
run-settling-eval:
	go run -tags=pcap ./cmd/tools/settling-eval --port $(PORT) $(if $(TUNING),--config $(TUNING)) $(if $(OUTPUT),--output $(OUTPUT)) $(PCAP)

# Build the pcap-split tool (requires libpcap; built with the pcap tag).
.PHONY: build-pcap-split
build-pcap-split:
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o pcap-split ./cmd/tools/pcap-split

# Segment a PCAP into motion/static files.
# Usage: make run-pcap-split PCAP=capture.pcapng [OUTPUT=./segments] [PORT=2369]
run-pcap-split: PCAP ?= $(SETTLING_EVAL_PCAP)
run-pcap-split: PORT ?= $(SETTLING_EVAL_PORT)
run-pcap-split: OUTPUT ?= ./segments
run-pcap-split:
	go run -tags=pcap ./cmd/tools/pcap-split --pcap $(PCAP) --port $(PORT) --output $(OUTPUT) --export-json --export-metrics

.PHONY: build-embedded-assets
build-embedded-assets:
	@./scripts/build-embedded-assets.sh

.PHONY: release-ensure-github-release release-build-linux-binaries release-radar-remote release-build-darwin-radar release-package-linux-radar release-build-image-from-staged-binaries release-normalize-image-artifact
DEPLOY_HOST ?= velocity.local
DEPLOY_USER ?= pi
DEPLOY_LOCAL_BINARY ?= image/velocity-binaries/velocity
DEPLOY_TMP_DIR ?= /tmp/up
DEPLOY_REMOTE_BIN ?= /usr/local/bin/velocity-report
DEPLOY_REMOTE_DB_PATH ?= /var/lib/velocity-report/sensor_data.db
DEPLOY_REMOTE_SERVICE ?= velocity-report.service

release-ensure-github-release:
	@./scripts/release-assets.sh ensure-github-release

release-build-linux-binaries:
	@./scripts/release-assets.sh build-linux-binaries

release-radar-remote: release-build-linux-binaries
	@python3 scripts/release-radar-remote.py \
		--host "$(DEPLOY_HOST)" \
		--user "$(DEPLOY_USER)" \
		--local-binary "$(DEPLOY_LOCAL_BINARY)" \
		--remote-temp-dir "$(DEPLOY_TMP_DIR)" \
		--remote-binary "$(DEPLOY_REMOTE_BIN)" \
		--remote-db-path "$(DEPLOY_REMOTE_DB_PATH)" \
		--service "$(DEPLOY_REMOTE_SERVICE)"

release-build-darwin-radar:
	@./scripts/release-assets.sh build-darwin-radar

release-package-linux-radar:
	@./scripts/release-assets.sh package-linux-radar

release-build-image-from-staged-binaries:
	@./scripts/release-assets.sh build-image-from-staged-binaries

release-normalize-image-artifact:
	@./scripts/release-assets.sh normalize-image-artifact

# Pre-flight dependency check for build-image.
# pi-gen and build-image.sh invoke a grab-bag of host tools; when any is
# missing the build fails 2-30 minutes in.  This target lists every
# external tool, fails fast if one is absent, and prints a distro-specific
# install hint.  Kept separate from build-image so it can be invoked
# on its own: `make build-image-deps`.
.PHONY: build-image-deps
build-image-deps:
	@missing=""; \
	need_qemu=1; \
	case "$$(uname -m)" in \
	    aarch64|arm*) need_qemu=0 ;; \
	esac; \
	for tool in docker git curl xz unzip python3 sha256sum; do \
	    command -v $$tool >/dev/null 2>&1 || missing="$$missing $$tool"; \
	done; \
	command -v pnpm >/dev/null 2>&1 || command -v npm >/dev/null 2>&1 || missing="$$missing pnpm-or-npm"; \
	if [ "$$need_qemu" -eq 1 ]; then \
	    command -v qemu-aarch64-static >/dev/null 2>&1 || missing="$$missing qemu-aarch64-static"; \
	fi; \
	if ! docker info >/dev/null 2>&1; then \
	    echo "✗ Docker daemon not running — start Docker and retry"; \
	    exit 1; \
	fi; \
	if [ -n "$$missing" ]; then \
	    echo "✗ build-image is missing host tools:$$missing"; \
	    echo ""; \
	    echo "  Install hints:"; \
	    echo "    Debian/Ubuntu: sudo apt-get install -y$$(echo "$$missing" | sed 's/qemu-aarch64-static/qemu-user-static/; s/pnpm-or-npm/npm/')"; \
	    echo "    Fedora:        sudo dnf install -y$$(echo "$$missing" | sed 's/qemu-aarch64-static/qemu-user-static/; s/pnpm-or-npm/npm/')"; \
	    echo "    macOS:         brew install$$(echo "$$missing" | sed 's/qemu-aarch64-static//; s/pnpm-or-npm/pnpm/; s/python3/python@3/; s/sha256sum//')"; \
	    echo "                   (qemu-user-static is Linux-only; on macOS Docker Desktop provides ARM emulation)"; \
	    exit 1; \
	fi; \
	echo "✓ build-image dependencies OK"

# Build a Raspberry Pi image using pi-gen (requires Docker).
# Stages the same static ARM64 vendored-libpcap binary used by release
# packaging, then runs pi-gen to produce the flashable .img file.
# Pass SKIP_BINARIES=1 to reuse previously built binaries.
# Pass SSH_KEY=~/.ssh/id_ed25519.pub to install an SSH key for the velocity user.
# Tailscale: opt in at runtime via the velocity.report web UI
# (Settings → Tailscale).  No build-time configuration.
.PHONY: build-image
build-image: build-image-deps
	@./image/scripts/build-image.sh $(if $(filter 1,$(SKIP_BINARIES)),--skip-binaries) $(if $(SSH_KEY),--ssh-key $(SSH_KEY))

# Flash the most recent .img.xz from deploy/ to an SD card (macOS only).
# Requires DISK= to be set explicitly to prevent accidents.
# Usage: make flash-image DISK=/dev/disk4
.PHONY: flash-image
flash-image:
ifeq ($(DISK),)
	$(error DISK is required — e.g. make flash-image DISK=/dev/disk4)
endif
	@IMG=$$(find image/.pi-gen/deploy -name '*.img.xz' -type f -print0 | xargs -0 ls -t 2>/dev/null | head -1); \
	if [ -z "$$IMG" ]; then \
		echo "No .img.xz found in image/.pi-gen/deploy/ — run make build-image first"; exit 1; \
	fi; \
	echo "Image: $$IMG"; \
	echo "Target: $(DISK)"; \
	echo ""; \
	diskutil list $(DISK); \
	echo ""; \
	printf 'This will ERASE $(DISK). Continue? [y/N] '; \
	read ans; \
	if [ "$$ans" != "y" ] && [ "$$ans" != "Y" ]; then echo "Aborted."; exit 1; fi; \
	echo "Authenticating (sudo)..."; \
	sudo -v || exit 1; \
	echo "Unmounting $(DISK)..."; \
	diskutil unmountDisk $(DISK) || exit 1; \
	RAW=$$(echo $(DISK) | sed 's|/dev/disk|/dev/rdisk|'); \
	SIZE=$$(xz --list --robot "$$IMG" | tail -1 | awk '{print $$5}'); \
	SIZE_MB=$$(( SIZE / 1024 / 1024 )); \
	echo "Flashing to $$RAW (raw device for speed)..."; \
	echo "Uncompressed size: $${SIZE_MB} MB"; \
	echo ""; \
	if command -v pv >/dev/null 2>&1; then \
		sudo sh -c 'xzcat "$$1" | pv -s "$$2" -i 5 -e -r -p | dd of="$$3" bs=1m 2>/dev/null' _ "$$IMG" "$$SIZE" "$$RAW"; \
	else \
		echo "(install pv for progress: brew install pv)"; \
		sudo sh -c 'xzcat "$$1" | dd of="$$2" bs=1m' _ "$$IMG" "$$RAW"; \
	fi \
		|| { echo ""; \
		     echo "Flash FAILED — Permission denied on $$RAW."; \
		     echo ""; \
		     echo "Use a USB SD card reader (built-in readers are classified as internal"; \
		     echo "by macOS and may be blocked even with sudo)."; \
		     echo ""; \
		     echo "Also ensure your terminal has Full Disk Access:"; \
		     echo "  System Settings → Privacy & Security → Full Disk Access → add Terminal.app"; \
		     exit 1; }; \
	echo ""; \
	echo "Ejecting $(DISK)..."; \
	sudo diskutil eject $(DISK); \
	echo "Done."

# Remove old images from deploy/, keeping only the latest .img.xz, .sha256,
# .info, and build logs. Removes all .zip and raw .img files (intermediates)
# and older builds entirely.
.PHONY: clean-images
clean-images:
	@DEPLOY="image/.pi-gen/deploy"; \
	if [ ! -d "$$DEPLOY" ]; then \
		echo "No deploy directory found."; exit 0; \
	fi; \
	echo "Before: $$(du -sh "$$DEPLOY" | cut -f1)"; \
	LATEST=$$(find "$$DEPLOY" -name '*.img.xz' -type f -print0 | xargs -0 ls -t 2>/dev/null | head -1); \
	if [ -z "$$LATEST" ]; then \
		echo "No .img.xz found — nothing to keep."; exit 0; \
	fi; \
	BASE=$$(basename "$$LATEST" .img.xz); \
	echo "Keeping: $$BASE"; \
	rm -f "$$DEPLOY"/*.zip; \
	rm -f "$$DEPLOY"/*.img; \
	for f in "$$DEPLOY"/*.img.xz "$$DEPLOY"/*.img.xz.sha256 "$$DEPLOY"/*.info; do \
		case "$$f" in *"$$BASE"*) continue ;; esac; \
		[ -f "$$f" ] && rm -f "$$f" && echo "  removed: $$(basename "$$f")"; \
	done; \
	echo "After:  $$(du -sh "$$DEPLOY" | cut -f1)"

.PHONY: build-web
build-web:
	@echo "Building web frontend..."
	@cd web && export PUBLIC_GIT_SHA="$(GIT_SHA)" && export PUBLIC_BUILD_TIME="$(BUILD_TIME)" && export PUBLIC_BUILD_VERSION="$(VERSION)" && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run build; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run build; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi
	@echo "✓ Web build complete: web/build/"

.PHONY: ensure-dev-web-build
ensure-dev-web-build:
	@if [ ! -f web/build/index.html ]; then \
		echo "Web build missing; running 'make build-web'..."; \
		$(MAKE) build-web; \
	elif [ Makefile -nt web/build/index.html ] || [ web/package.json -nt web/build/index.html ] || [ web/src/app.html -nt web/build/index.html ] || [ web/scripts/set-build-env.js -nt web/build/index.html ] || [ web/vite.config.ts -nt web/build/index.html ] || find web/src web/static -type f -newer web/build/index.html -print -quit | grep -q .; then \
		echo "Web build stale; running 'make build-web'..."; \
		$(MAKE) build-web; \
	elif grep -q 'name="app-web-version"' web/build/index.html || ! grep -q 'meta name="app-build-version" content="$(VERSION)"' web/build/index.html; then \
		echo "Web build metadata stale; running 'make build-web'..."; \
		$(MAKE) build-web; \
	fi

.PHONY: build-public-html build-public-html-image verify-public-html-image-build
# Both variants replace public_html/_site so generated files from one variant
# cannot leak into the other (for example, the hosted reference graph page).
build-public-html:
	@echo "Building public site..."
	@cd public_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run clean && pnpm run build; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run clean && npm run build; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi
	@echo "✓ Public site build complete: public_html/_site/"

# The Pi image serves the public site beneath /public_html/. Keep this as a
# separate target so normal public-site builds continue to target the origin.
build-public-html-image:
	@echo "Building public site for the Pi image..."
	@cd public_html && export VELOCITY_PUBLIC_HTML_PATH_PREFIX="/public_html/" && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run clean && pnpm run build; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run clean && npm run build; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi
	@printf '%s\n' "/public_html/" > public_html/_site/.velocity-public-html-path-prefix
	@$(MAKE) verify-public-html-image-build
	@echo "✓ Public site image build complete: public_html/_site/"

verify-public-html-image-build:
	@python3 scripts/verify-public-html-build.py

# Deprecated public-site names. Keep these aliases for existing callers.
.PHONY: install-docs dev-docs dev-docs-kill build-docs build-docs-public-html verify-docs-public-html-build
install-docs: install-public-html
dev-docs: dev-public-html
dev-docs-kill: dev-public-html-kill
build-docs: build-public-html
build-docs-public-html: build-public-html-image
verify-docs-public-html-build: verify-public-html-image-build

.PHONY: build-docs-offline
build-docs-offline:
	@echo "Building embedded offline docs site..."
	@python3 scripts/verify-docs-source-case.py
	@./scripts/docs-offline-symlinks.sh create
	@rm -rf docs_html/_site
	@mkdir -p docs_html/_site
	@cd docs_html && export VELOCITY_DOCS_VERSION="$(VERSION)" VELOCITY_DOCS_GIT_SHA="$(GIT_SHA)" VELOCITY_DOCS_COMMIT_TIME="$(COMMIT_TIME)" && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run build; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run build; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi
	@$(MAKE) check-docs-offline-links
	@$(MAKE) verify-docs-offline-build
	@echo "✓ Offline docs build complete: docs_html/_site/"

.PHONY: ensure-offline-docs-build
ensure-offline-docs-build:
	@./scripts/docs-offline-symlinks.sh create
	@if [ ! -d docs_html/node_modules ]; then \
		echo "Offline docs dependencies missing; running 'make install-docs-offline'..."; \
		$(MAKE) install-docs-offline; \
	fi
	@if [ ! -f docs_html/_site/index.html ]; then \
		echo "Offline docs build missing; running 'make build-docs-offline'..."; \
		$(MAKE) build-docs-offline; \
	elif cmp -s docs_html/_site/index.html docs_html/stub-index.html; then \
		echo "Offline docs build is stub-only; running 'make build-docs-offline'..."; \
		$(MAKE) build-docs-offline; \
	elif [ docs_html/package.json -nt docs_html/_site/index.html ] || [ docs_html/.eleventy.js -nt docs_html/_site/index.html ] || [ docs_html/src/index.md -nt docs_html/_site/index.html ] || [ scripts/docs-offline-symlinks.sh -nt docs_html/_site/index.html ] || [ ! -f docs_html/_site/THIRD_PARTY_NOTICES/index.html ] || find docs_html/src docs data -type f -newer docs_html/_site/index.html -print -quit | grep -q . || find . -maxdepth 1 -name '*.md' -type f -newer docs_html/_site/index.html -print -quit | grep -q .; then \
		echo "Offline docs build stale; running 'make build-docs-offline'..."; \
		$(MAKE) build-docs-offline; \
	fi

.PHONY: verify-docs-offline-build
verify-docs-offline-build:
	@./scripts/verify-docs-offline-build.sh

# PR-time stand-ins for the release binary's docs checks in static-build-ci,
# which runs only when binary inputs change (and on every main push). Both
# need a completed `make build-docs-offline`; neither builds it, so a stub
# site fails rather than being silently rebuilt.
#
# test-docs-offline-routes compiles internal/docsite with the built site
# embedded and serves it through the handler `velocity serve` mounts at
# /docs/, applying scripts/verify-embedded-docs-server.py's rules. Pure Go:
# no cgo, no libpcap.
.PHONY: test-docs-offline-routes
test-docs-offline-routes:
	@./scripts/ensure-web-stub.sh
	@if [ ! -f docs_html/_site/index.html ] || cmp -s docs_html/_site/index.html docs_html/stub-index.html; then \
		echo "docs_html/_site is missing or stub-only; run 'make build-docs-offline' first" >&2; exit 1; \
	fi
	@CGO_ENABLED=0 VELOCITY_DOCS_SITE_DIR="$(CURDIR)/docs_html/_site" \
		go test -count=1 -run '^TestEmbeddedDocsRoutes$$' -v ./internal/docsite/

# check-docs-embed-context runs the static build's manifest check
# (image/Dockerfile.static-build, embed-check stage) against the built site,
# so a generated file the Docker context would drop fails here rather than
# in the release build. Needs Docker with BuildKit; compiles nothing.
.PHONY: check-docs-embed-context
check-docs-embed-context:
	@if [ ! -f docs_html/_site/index.html ] || cmp -s docs_html/_site/index.html docs_html/stub-index.html; then \
		echo "docs_html/_site is missing or stub-only; run 'make build-docs-offline' first" >&2; exit 1; \
	fi
	@./scripts/ensure-docs-stub.sh
	@python3 scripts/write-embedded-docs-manifest.py docs_html/_site
	@status=0; DOCKER_BUILDKIT=1 docker build --progress=plain --target embed-check \
		--file image/Dockerfile.static-build --output type=cacheonly . || status=$$?; \
	rm -f docs_html/_site/.embed-manifest; \
	if [ $$status -ne 0 ]; then echo "Built docs files are missing from the static build's Docker context (see image/Dockerfile.static-build.dockerignore)" >&2; fi; \
	exit $$status

WIRING_SRC = docs/platform/hardware/radar-wiring.yml

.PHONY: wiring
wiring:
	@command -v wireviz >/dev/null 2>&1 || { echo "wireviz not found; pip install wireviz"; exit 1; }
	$(VENV_PYTHON) tools/connector-pinouts/generate-connector-pinouts.py
	wireviz -f sp $(WIRING_SRC)
	@echo "✓ Wiring diagram: $(dir $(WIRING_SRC))radar-wiring.{svg,png}"

# iPhone and iPad field recorder (requires macOS and Xcode).
IOS_DIR := tools/ipad-capture
IOS_PERCEPTION_DIR ?= tools/ios-perception
IOS_PERCEPTION_BUILD_DIR ?= $(IOS_PERCEPTION_DIR)/.build
IOS_BUILD_DIR ?= $(IOS_DIR)/.build
IOS_TEST_DESTINATION ?= platform=iOS Simulator,name=iPad (A16)

.PHONY: build-ios test-ios test-ios-ui archive-ios testflight-ios
build-ios:
	xcodebuild -project $(IOS_DIR)/p-Capture.xcodeproj -scheme p-Capture \
		-configuration Release -destination 'generic/platform=iOS Simulator' \
		-derivedDataPath "$(IOS_BUILD_DIR)" CODE_SIGNING_ALLOWED=NO \
		MARKETING_VERSION="$(firstword $(subst -, ,$(VERSION)))" \
		VELOCITY_REPO_VERSION="$(VERSION)" VELOCITY_GIT_SHA="$(GIT_SHA_SHORT)" \
		VELOCITY_BUILD_UTC="$(BUILD_TIME)" build

# Foreground file-inspection shell for the separate perception app.
.PHONY: build-ios-perception test-ios-perception
build-ios-perception:
	xcodebuild -project "$(IOS_PERCEPTION_DIR)/VelocityPerception.xcodeproj" -scheme VelocityPerception \
		-configuration Release -destination 'generic/platform=iOS' \
		-derivedDataPath "$(IOS_PERCEPTION_BUILD_DIR)" CODE_SIGNING_ALLOWED=NO \
		MARKETING_VERSION="$(firstword $(subst -, ,$(VERSION)))" build

test-ios-perception:
	@set -eu; scratch=$$(mktemp -d); trap 'rm -rf "$$scratch"' EXIT; \
		xcrun swiftc -swift-version 5 -O $(IOS_DIR)/App/PCAP.swift $(IOS_DIR)/App/PCAPNG.swift \
			"$(IOS_PERCEPTION_DIR)/App/ReplayCaptureReader.swift" "$(IOS_PERCEPTION_DIR)/Tests/InspectionSmoke.swift" \
			-o "$$scratch/inspection-smoke"; "$$scratch/inspection-smoke"

test-ios:
	@set -eu; scratch=$$(mktemp -d); trap 'rm -rf "$$scratch"' EXIT; \
		xcrun swiftc -swift-version 5 -O $(IOS_DIR)/App/PCAP.swift $(IOS_DIR)/App/PCAPNG.swift \
			$(IOS_DIR)/App/CaptureStorage.swift $(IOS_DIR)/App/CaptureNetwork.swift $(IOS_DIR)/App/UDPRecorder.swift \
			$(IOS_DIR)/App/PacketMonitor.swift $(IOS_DIR)/App/PacketReceipt.swift \
			$(IOS_DIR)/Tests/PacketReceiptSmoke.swift $(IOS_DIR)/Tests/RecorderBufferSmoke.swift \
			$(IOS_DIR)/Tests/RecorderSmoke.swift $(IOS_DIR)/Tests/PCAPNGSmoke.swift \
			-o "$$scratch/recorder-smoke"; "$$scratch/recorder-smoke"

test-ios-ui:
	xcodebuild -project $(IOS_DIR)/p-Capture.xcodeproj -scheme p-Capture \
		-destination "$(IOS_TEST_DESTINATION)" -derivedDataPath "$(IOS_BUILD_DIR)" \
		-parallel-testing-enabled NO ONLY_ACTIVE_ARCH=YES test

archive-ios:
	bash $(IOS_DIR)/scripts/testflight.sh "$(VERSION)" archive

testflight-ios:
	bash $(IOS_DIR)/scripts/testflight.sh "$(VERSION)" upload

# Build macOS LiDAR visualiser (requires macOS and Xcode)
VISUALISER_DIR = tools/visualiser-macos
MAC_CONFIG ?= Release
VISUALISER_BUILD_DIR ?= $(VISUALISER_DIR)/build
MAC_TEST_DERIVED_DATA ?= $(MAC_DIR)/DerivedData
MAC_XCODE_FLAGS ?=
MAC_TEST_OPTIONS ?=
VISUALISER_APP = $(VISUALISER_BUILD_DIR)/Build/Products/$(MAC_CONFIG)/VelocityVisualiser.app
VISUALISER_BIN = $(VISUALISER_APP)/Contents/MacOS/VelocityVisualiser
VISUALISER_DMG = $(VISUALISER_BUILD_DIR)/$(BUILD_TS_COMPACT)-VelocityVisualiser-$(DEV_VERSION)-$(GIT_SHA_SHORT).dmg
VISUALISER_DMG_RELEASE = $(VISUALISER_BUILD_DIR)/VelocityVisualiser-$(VERSION).dmg
VISUALISER_NOTARY_DMG ?= $(VISUALISER_DMG_RELEASE)
DMG ?= $(VISUALISER_NOTARY_DMG)
DMG_APP_NAME ?= VelocityVisualiser.app

.PHONY: build-mac clean-mac run-mac dev-mac dmg-mac dmg-mac-release sign-mac notarise-mac verify-mac verify-mac-dmg release-mac

build-mac:
	@echo "Building macOS LiDAR visualiser..."
	@if [ "$$(uname)" != "Darwin" ]; then \
		echo "Error: macOS required for building the visualiser"; \
		exit 1; \
	fi
	@if [ ! -d "$(VISUALISER_DIR)" ]; then \
		echo "Error: Visualiser directory not found: $(VISUALISER_DIR)"; \
		echo ""; \
		echo "The macOS visualiser project hasn't been created yet."; \
		echo "This is a planned feature currently in the design phase."; \
		echo ""; \
		echo "Documentation: docs/ui/"; \
		exit 1; \
	fi
	@if ! command -v xcodebuild >/dev/null 2>&1; then \
		echo "Error: xcodebuild not found. Install Xcode from the App Store."; \
		exit 1; \
	fi
	@dev_dir=$$(xcode-select -p 2>/dev/null); \
	if echo "$$dev_dir" | grep -q "CommandLineTools"; then \
		echo "Error: xcodebuild requires Xcode, but Command Line Tools are active."; \
		echo ""; \
		echo "Solutions:"; \
		echo "  1. Install Xcode from the App Store, then run:"; \
		echo "     sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer"; \
		echo ""; \
		echo "  2. Or if Xcode is already installed but not active:"; \
		echo "     sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer"; \
		echo "     sudo xcodebuild -runFirstLaunch"; \
		echo ""; \
		echo "Current developer directory: $$dev_dir"; \
		exit 1; \
	fi
	@$(MAKE) --no-print-directory $(PROTO_SWIFT_STUB)
	@echo "Generating BuildInfo.swift..."
	@printf '// BuildInfo.swift\n// Auto-generated by make build-mac. Do not edit manually.\n\nenum BuildInfo {\n    static let gitSHA = "%s"\n    static let buildTime = "%s"\n}\n' \
		"$(GIT_SHA)" \
		"$(BUILD_TIME)" \
		> $(VISUALISER_DIR)/VelocityVisualiser/App/BuildInfo.swift
	@cd $(VISUALISER_DIR) && xcodebuild $(MAC_XCODE_FLAGS) \
		-project VelocityVisualiser.xcodeproj \
		-scheme VelocityVisualiser \
		-configuration $(MAC_CONFIG) \
		-derivedDataPath "$(abspath $(VISUALISER_BUILD_DIR))" \
		build
	@$(MAKE) fix-buildinfo
	@echo "✓ Visualiser build complete: $(VISUALISER_BUILD_DIR)/Build/Products/$(MAC_CONFIG)/"

clean-mac:
	@echo "Cleaning macOS visualiser build artifacts..."
	@rm -rf $(VISUALISER_BUILD_DIR)
	@echo "✓ Clean complete"

run-mac:
	@if [ ! -f "$(VISUALISER_BIN)" ]; then \
		echo "Error: Visualiser binary not found. Run 'make build-mac' first."; \
		exit 1; \
	fi
	@mkdir -p $(CURDIR)/logs
	@ts=$$(date +%Y%m%d-%H%M%S); \
	maclog=$(CURDIR)/logs/visualiser-$${ts}.log; \
	echo "Running macOS visualiser..."; \
	echo "  app log: $$maclog"; \
	: > "$$maclog"; \
	$(VISUALISER_BIN) >> "$$maclog" 2>&1 & \
	app_pid=$$!; \
	tail -f "$$maclog" & \
	tail_pid=$$!; \
	trap 'kill $$app_pid 2>/dev/null; kill $$tail_pid 2>/dev/null; wait $$app_pid 2>/dev/null; exit 130' INT TERM HUP; \
	wait $$app_pid; \
	status=$$?; \
	kill $$tail_pid 2>/dev/null; \
	exit $$status

## debug-grpc-probe: stream from the visualiser server with a second client, reporting gaps
##   Isolates a stall: if this stalls too the server is at fault, if it streams
##   cleanly while the visualiser stalls the fault is the Swift client's.
debug-grpc-probe:
	@mkdir -p $(CURDIR)/logs
	@go build -o $(CURDIR)/bin/grpc-probe ./cmd/tools/grpc-probe
	@ts=$$(date +%Y%m%d-%H%M%S); \
	probelog=$(CURDIR)/logs/grpc-probe-$${ts}.log; \
	echo "Streaming from $${ADDR:-localhost:50051}. Reproduce the stall, then interrupt."; \
	echo "  probe log: $$probelog"; \
	echo ""; \
	$(CURDIR)/bin/grpc-probe \
	  -addr "$${ADDR:-localhost:50051}" \
	  -gap "$${GAP:-1s}" \
	  $${WINDOW:+-window $$WINDOW} 2>&1 | tee "$$probelog"

## debug-grpc-soak: long multi-client stream to confirm the transport-window fix
##   Defaults to 4 clients for an hour. The stall it hunts was intermittent, so
##   absence over minutes proved little; this is the run that can close it out.
debug-grpc-soak:
	@mkdir -p $(CURDIR)/logs
	@go build -o $(CURDIR)/bin/grpc-probe ./cmd/tools/grpc-probe
	@ts=$$(date +%Y%m%d-%H%M%S); \
	soaklog=$(CURDIR)/logs/grpc-soak-$${ts}.log; \
	echo "Soaking $${CLIENTS:-4} streams for $${DURATION:-1h}. Run the visualiser alongside."; \
	echo "  soak log: $$soaklog"; \
	echo ""; \
	$(CURDIR)/bin/grpc-probe \
	  -addr "$${ADDR:-localhost:50051}" \
	  -clients "$${CLIENTS:-4}" \
	  -duration "$${DURATION:-1h}" \
	  -gap "$${GAP:-1s}" \
	  $${WINDOW:+-window $$WINDOW} 2>&1 | tee "$$soaklog"; \
	echo ""; \
	echo "Gaps over $${GAP:-1s}: $$(grep -cE 'gap [0-9]' "$$soaklog" || echo 0)"

## debug-mac-cycles: run the visualiser under lldb, logging the stack behind every AttributeGraph cycle
debug-mac-cycles:
	@if [ ! -f "$(VISUALISER_BIN)" ]; then \
		echo "Error: Visualiser binary not found. Run 'make build-mac' first."; \
		exit 1; \
	fi
	@mkdir -p $(CURDIR)/logs
	@ts=$$(date +%Y%m%d-%H%M%S); \
	cyclelog=$(CURDIR)/logs/visualiser-cycles-$${ts}.log; \
	echo "Running the visualiser under lldb. Reproduce, then quit the app."; \
	echo "  cycle log: $$cyclelog"; \
	echo ""; \
	lldb \
	  -o "breakpoint set --name 'AG::Graph::print_cycle' --auto-continue true" \
	  -o "breakpoint command add --one-liner 'bt 24'" \
	  -o "run" -o "quit" \
	  "$(VISUALISER_BIN)" 2>&1 | tee "$$cyclelog"; \
	echo ""; \
	echo "Cycles: $$(grep -c 'cycle detected' "$$cyclelog" || echo 0)"; \
	grep -oE "AppKit\`[-+]\[NS[A-Za-z]+ [a-zA-Z:]+\]" "$$cyclelog" | sort | uniq -c | sort -rn | head -5 || true

dev-mac:
	@echo "Stopping any running visualiser instances..."
	@pkill -f "VelocityVisualiser" || true
	@sleep 0.5
	@$(MAKE) proto-gen-swift
	@$(MAKE) build-mac MAC_CONFIG=Debug
	@echo "Starting visualiser (Debug — stdout logging enabled)..."
	@"$(VISUALISER_BUILD_DIR)/Build/Products/Debug/VelocityVisualiser.app/Contents/MacOS/VelocityVisualiser"

dmg-mac:
	@if [ ! -d "$(VISUALISER_APP)" ]; then \
		$(MAKE) build-mac; \
	fi
	@echo "Creating DMG: $(notdir $(VISUALISER_DMG))..."
	@scripts/create-dmg.sh "$(VISUALISER_APP)" "$(VISUALISER_DMG)" "VelocityVisualiser $(DEV_VERSION)" \
		"$(VISUALISER_DIR)/Getting Started.txt"

dmg-mac-release:
	@if [ ! -d "$(VISUALISER_APP)" ]; then \
		$(MAKE) build-mac; \
	fi
	@echo "Creating DMG: $(notdir $(VISUALISER_DMG_RELEASE))..."
	@scripts/create-dmg.sh "$(VISUALISER_APP)" "$(VISUALISER_DMG_RELEASE)" "VelocityVisualiser $(VERSION)" \
		"$(VISUALISER_DIR)/Getting Started.txt"

sign-mac:
	@if [ ! -d "$(VISUALISER_APP)" ]; then \
		echo "Error: VelocityVisualiser.app not found. Run 'make build-mac' first."; \
		exit 1; \
	fi
	@scripts/codesign-notarise.sh sign "$(VISUALISER_APP)"

notarise-mac:
	@if [ ! -f "$(VISUALISER_NOTARY_DMG)" ]; then \
		echo "Error: DMG not found at $(VISUALISER_NOTARY_DMG). Run 'make dmg-mac-release' first."; \
		exit 1; \
	fi
	@scripts/codesign-notarise.sh notarise "$(VISUALISER_NOTARY_DMG)"

verify-mac:
	@scripts/codesign-notarise.sh verify "$(VISUALISER_APP)" "$(VISUALISER_NOTARY_DMG)"

verify-mac-dmg:
	@scripts/codesign-notarise.sh verify-dmg "$(DMG)" "$(DMG_APP_NAME)"

release-mac:
	@$(MAKE) build-mac
	@$(MAKE) sign-mac
	@$(MAKE) dmg-mac-release
	@$(MAKE) notarise-mac
	@$(MAKE) verify-mac
	@echo "✓ Release complete: $(VISUALISER_BUILD_DIR)/VelocityVisualiser-$(VERSION).dmg"

# =============================================================================
# PROTOBUF CODE GENERATION
# =============================================================================

PROTO_DIR = proto/velocity_visualiser/v1
PROTO_GO_OUT = internal/lidar/l9endpoints/pb
PROTO_SWIFT_OUT = tools/visualiser-macos/VelocityVisualiser/gRPC/Generated
# The stubs are gitignored, so a pull that changes the proto leaves the local copy
# stale. The mac build targets bring it up to date through PROTO_SWIFT_STUB.
PROTO_SWIFT_STUB = $(PROTO_SWIFT_OUT)/visualiser.pb.swift
# Recording domain (VRLOG 1.x payloads). Go only: no Swift reader exists yet,
# and it has no gRPC service, so it needs protoc-gen-go alone.
PROTO_RECORDING_DIR = proto/velocity_recording/v1
PROTO_RECORDING_GO_OUT = internal/lidar/recordingpb
# Gerardus alignment API, vendored from banshee-data/gerardus (see the file's
# header). The visualiser calls Gerardus directly; its Swift stubs are generated
# beside the visualiser stubs, so one protoc run makes both and
# PROTO_SWIFT_STUB stands for the pair. The Go server calls it too, for the
# lane proposals job (docs/plans/lidar-lane-field-batch-plan.md): the file keeps
# Gerardus's own go_package, so the Go stubs are mapped into this module with M.
PROTO_GERARDUS_DIR = proto/gerardus/align/v1alpha1
PROTO_GERARDUS_SWIFT_STUB = $(PROTO_SWIFT_OUT)/align.pb.swift
PROTO_GERARDUS_GO_OUT = internal/lidar/gerarduspb
PROTO_GERARDUS_GO_PKG = github.com/banshee-data/velocity.report/$(PROTO_GERARDUS_GO_OUT);gerarduspb

.PHONY: proto-gen proto-gen-go proto-gen-swift

# Generate protobuf stubs for all languages
proto-gen: proto-gen-go proto-gen-swift
	@echo "✓ Protobuf generation complete"

# Generate Go protobuf stubs
proto-gen-go:
	@echo "Generating Go protobuf stubs..."
	@mkdir -p $(PROTO_GO_OUT)
	@if ! command -v protoc >/dev/null 2>&1; then \
		echo "ERROR: protoc not found; install Protocol Buffers compiler"; \
		echo "  macOS: brew install protobuf"; \
		exit 1; \
	fi
	@if ! command -v protoc-gen-go >/dev/null 2>&1; then \
		echo "ERROR: protoc-gen-go not found; install Go protobuf plugin"; \
		echo "  go install google.golang.org/protobuf/cmd/protoc-gen-go@latest"; \
		exit 1; \
	fi
	@if ! command -v protoc-gen-go-grpc >/dev/null 2>&1; then \
		echo "ERROR: protoc-gen-go-grpc not found; install Go gRPC plugin"; \
		echo "  go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest"; \
		exit 1; \
	fi
	@protoc --go_out=$(PROTO_GO_OUT) --go_opt=paths=source_relative \
	       --go-grpc_out=$(PROTO_GO_OUT) --go-grpc_opt=paths=source_relative \
	       -I $(PROTO_DIR) $(PROTO_DIR)/visualiser.proto
	@mkdir -p $(PROTO_RECORDING_GO_OUT)
	@protoc --go_out=$(PROTO_RECORDING_GO_OUT) --go_opt=paths=source_relative \
	       -I $(PROTO_RECORDING_DIR) $(PROTO_RECORDING_DIR)/recording.proto
	@protoc --go_out=$(PROTO_RECORDING_GO_OUT) --go_opt=paths=source_relative \
	       -I $(PROTO_RECORDING_DIR) $(PROTO_RECORDING_DIR)/features.proto
	@mkdir -p $(PROTO_GERARDUS_GO_OUT)
	@protoc --go_out=$(PROTO_GERARDUS_GO_OUT) --go_opt=paths=source_relative \
	       --go_opt='Malign.proto=$(PROTO_GERARDUS_GO_PKG)' \
	       --go-grpc_out=$(PROTO_GERARDUS_GO_OUT) --go-grpc_opt=paths=source_relative \
	       --go-grpc_opt='Malign.proto=$(PROTO_GERARDUS_GO_PKG)' \
	       -I $(PROTO_GERARDUS_DIR) $(PROTO_GERARDUS_DIR)/align.proto
	@echo "✓ Go stubs generated in $(PROTO_GO_OUT), $(PROTO_RECORDING_GO_OUT) and $(PROTO_GERARDUS_GO_OUT)"

# Generate Swift protobuf stubs (for macOS visualiser)
proto-gen-swift:
	@echo "Generating Swift protobuf stubs..."
	@mkdir -p $(PROTO_SWIFT_OUT)
	@if ! command -v protoc >/dev/null 2>&1; then \
		echo "ERROR: protoc not found; install Protocol Buffers compiler"; \
		echo "  macOS: brew install protobuf"; \
		exit 1; \
	fi
	@if ! command -v protoc-gen-swift >/dev/null 2>&1; then \
		echo "ERROR: protoc-gen-swift not found; install Swift protobuf plugin"; \
		echo "  macOS: brew install swift-protobuf"; \
		exit 1; \
	fi
	@if ! command -v protoc-gen-grpc-swift-2 >/dev/null 2>&1; then \
		echo "ERROR: protoc-gen-grpc-swift-2 not found; install Swift gRPC v2 plugin"; \
		echo "  Build from source: git clone https://github.com/grpc/grpc-swift-protobuf && cd grpc-swift-protobuf && swift build -c release && sudo cp .build/release/protoc-gen-grpc-swift-2 /usr/local/bin/"; \
		exit 1; \
	fi
	@protoc --swift_out=$(PROTO_SWIFT_OUT) \
	       --plugin=protoc-gen-grpc-swift=`which protoc-gen-grpc-swift-2` \
	       --grpc-swift_out=$(PROTO_SWIFT_OUT) \
	       -I $(PROTO_DIR) $(PROTO_DIR)/visualiser.proto
	@protoc --swift_out=$(PROTO_SWIFT_OUT) \
	       --plugin=protoc-gen-grpc-swift=`which protoc-gen-grpc-swift-2` \
	       --grpc-swift_out=$(PROTO_SWIFT_OUT) \
	       -I $(PROTO_GERARDUS_DIR) $(PROTO_GERARDUS_DIR)/align.proto
	@echo "✓ Swift stubs generated in $(PROTO_SWIFT_OUT)"
	@protoc --swift_out=tools/visualiser-macos/VelocityVisualiser/gRPC -I $(PROTO_RECORDING_DIR) $(PROTO_RECORDING_DIR)/features.proto

# Regenerate the Swift stubs only when a proto is newer than them (or they are missing).
# The mac build targets request this file from inside their recipes, after their platform
# guards, so `make test` on a host without protoc still skips them cleanly. A checkout
# whose visualiser stub predates the Gerardus one has no align stub yet: FORCE covers it.
$(PROTO_SWIFT_STUB): $(PROTO_DIR)/visualiser.proto $(PROTO_GERARDUS_DIR)/align.proto \
		$(if $(wildcard $(PROTO_GERARDUS_SWIFT_STUB)),,FORCE)
	@$(MAKE) --no-print-directory proto-gen-swift

.PHONY: FORCE
FORCE:

# =============================================================================
# INSTALLATION
# =============================================================================

.PHONY: install-python install-web install-public-html install-docs-offline install-scene-capture install-scene-capture-browser install-transcribe install-diagrams activate-web-cache clean-web clean-docs-offline ensure-web-cache codex-setup

# Python environment variables (unified at repository root)
VENV_DIR = .venv
VENV_PYTHON = $(VENV_DIR)/bin/python3
VENV_PIP = $(VENV_DIR)/bin/pip
VENV_PYTEST = $(VENV_DIR)/bin/pytest
PYTHON_VERSION = 3.12
PYTHON_TEST_PATHS = \
	scripts/test_free_space_scan.py \
	scripts/test_worker_hygiene.py \
	scripts/test_config_tools.py \
	scripts/test_changed_go_coverage.py \
	scripts/test_check_go_coverage.py \
	scripts/test_check_quarter_blocks.py \
	scripts/test_check_no_results.py \
	scripts/test_check_geometry_wording.py \
	scripts/test_check_agent_doc_links.py \
	scripts/test_check_british_spelling.py \
	scripts/test_check_bibliography_budget.py \
	scripts/test_backlog_tags.py \
	scripts/test_check_citation_coverage.py \
	scripts/test_check_doc_structure.py \
	scripts/test_lidar_following_windows.py \
	scripts/test_lidar_clutter_origin.py \
	scripts/test_lidar_figure_sensitivity.py \
	scripts/test_lidar_flip_cost.py \
	scripts/test_lidar_jump_candidates.py \
	scripts/test_lidar_pointpillars.py \
	scripts/test_lidar_reference_speed.py \
	scripts/test_lidar_track_defect_scan.py \
	scripts/test_list_matrix_fields.py \
	scripts/test_loc_coverage_chart.py \
	scripts/test_order_schema_tables.py \
	scripts/test_perf_ab_compare.py \
	scripts/test_plan_lidar_volume_reorg.py \
	scripts/test_rekey_lidar_capture_index.py \
	scripts/test_release_radar_remote.py \
	scripts/test_spider_docs_404s.py \
	scripts/test_sqlite_erd.py \
	scripts/test_static_build_context.py \
	scripts/test_static_build_dockerfile.py \
	scripts/test_verify_embedded_docs_server.py \
	scripts/test_update_packaging.py \
	tools/route-slam/test_route_slam.py \
	tools/route-slam/test_sensor_clock.py \
	tools/s2-archive/test_audit_survey_boxes.py \
	tools/s2-archive/test_lane_car_recall.py \
	tools/s2-archive/test_backfill_track_peaks.py \
	tools/s2-archive/test_export_static_pcaps.py \
	tools/s2-archive/test_publish_scenes.py \
	tools/s2-archive/test_lane_fields.py \
	tools/s2-archive/test_scene_vectors.py \
	tools/s2-archive/test_city_frame.py \
	tools/s2-archive/test_export_scene_variants.py \
	tools/s2-archive/test_replay_speed_sweep.py \
	tools/s2-archive/test_scene_trail_stats.py \
	tools/s2-archive/test_stage_label_sets.py \
	tools/s2-archive/test_clone_labels.py \
	tools/s2-archive/test_verify_corpus.py \
	tools/s2-archive/test_merge_clip_sites.py \
	tools/sf-drive/test_bake_city_drive.py \
	tools/podcast-transcribe/test_podcast_transcribe.py \
	tools/data-logistics/test_archive_review.py \
	tools/data-logistics/test_data_logistics.py \
	tools/data-logistics/test_preflight.py \
	tools/data-logistics/test_growth.py
install-python:
	@echo "Setting up Python environment..."
	@python_path=$$(command -v python$(PYTHON_VERSION) 2>/dev/null || true); \
	if [ -z "$$python_path" ]; then \
		echo "python$(PYTHON_VERSION) not found."; \
		if command -v brew >/dev/null 2>&1; then \
			echo "Attempting to install python@$(PYTHON_VERSION) via Homebrew..."; \
			brew install python@$(PYTHON_VERSION) >/dev/null 2>&1 || true; \
		fi; \
		if ! command -v python$(PYTHON_VERSION) >/dev/null 2>&1; then \
			echo "Please install python$(PYTHON_VERSION) (e.g. 'brew install python@$(PYTHON_VERSION)' or distro package)."; \
			echo "The venv will fall back to the default python3 interpreter."; \
		fi; \
	fi; \
	if command -v python$(PYTHON_VERSION) >/dev/null 2>&1; then \
		python_cmd=python$(PYTHON_VERSION); \
	elif command -v python3 >/dev/null 2>&1; then \
		python_cmd=python3; \
	else \
		python_cmd=python; \
	fi; \
	if ! command -v "$$python_cmd" >/dev/null 2>&1; then \
		echo "No usable Python interpreter found (python$(PYTHON_VERSION)/python3)."; \
		exit 1; \
	fi; \
	echo "Using: $$python_cmd"; \
	if [ -d "$(VENV_DIR)" ]; then \
		existing_version=$$($(VENV_DIR)/bin/python3 --version 2>&1 || true); \
		if echo "$$existing_version" | grep -q "Python $(PYTHON_VERSION)"; then \
			echo "Reusing existing venv at $(VENV_DIR) ($$existing_version)"; \
		else \
			echo "Recreating venv with $$python_cmd (was $$existing_version)"; \
			rm -rf $(VENV_DIR); \
			$$python_cmd -m venv $(VENV_DIR); \
		fi; \
	else \
		$$python_cmd -m venv $(VENV_DIR); \
	fi
	@$(VENV_PIP) install --upgrade pip
	@$(VENV_PIP) install -r requirements.txt
	@echo "✓ Python environment ready at $(VENV_DIR)"
	@echo ""
	@echo "Activate with: source $(VENV_DIR)/bin/activate"

install-web:
	@echo "Installing web dependencies..."
	@if command -v pnpm >/dev/null 2>&1; then \
		$(WEB_CACHE_SCRIPT) install; \
		elif command -v npm >/dev/null 2>&1; then \
			echo "pnpm not found; npm will install web dependencies locally in this worktree."; \
			cd $(WEB_DIR) && npm install; \
		else \
			echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
		fi

clean-web:
	@echo "Removing static/, the copy of the web build that older builds left behind..."
	@rm -rf static

clean-docs-offline:
	@echo "Cleaning embedded offline docs build artifacts..."
	@./scripts/docs-offline-symlinks.sh clean
	@rm -rf docs_html/_site
	@mkdir -p docs_html/_site
	@printf '%s\n' "This placeholder keeps Go's docs_html/_site embed pattern valid on clean checkouts." > docs_html/_site/.embed-stub

activate-web-cache:
	@echo "Activating shared web dependency cache..."
	@$(WEB_CACHE_SCRIPT) ensure

ensure-web-cache:
	@VELOCITY_WEB_CACHE_QUIET=1 $(WEB_CACHE_SCRIPT) ensure

codex-setup: activate-web-cache

install-public-html:
	@echo "Installing public site dependencies..."
	@cd public_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm install --frozen-lockfile; \
		elif command -v npm >/dev/null 2>&1; then \
			npm install; \
		else \
			echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
		fi

install-docs-offline:
	@echo "Installing offline docs dependencies..."
	@cd docs_html && if command -v pnpm >/dev/null 2>&1; then \
		if [ -f pnpm-lock.yaml ]; then \
			pnpm install --frozen-lockfile; \
		else \
			pnpm install --no-frozen-lockfile; \
		fi; \
		elif command -v npm >/dev/null 2>&1; then \
			npm install; \
		else \
			echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
		fi

SCENE_CAPTURE_DIR = tools/scene-capture

# Kept separate from install-scene-capture: this tool's own dependencies are
# pure JS, but Playwright's browser download is a few hundred MB and should
# never be an implicit cost of running the aggregate `test` target.
install-scene-capture:
	@echo "Installing scene-capture tool dependencies..."
	@cd $(SCENE_CAPTURE_DIR) && if command -v pnpm >/dev/null 2>&1; then \
		pnpm install --frozen-lockfile; \
	elif command -v npm >/dev/null 2>&1; then \
		npm install; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi

install-scene-capture-browser: install-scene-capture
	@echo "Downloading the pinned headless Chromium for scene-capture..."
	@cd $(SCENE_CAPTURE_DIR) && npx playwright install chromium

# Speech-recognition engines for tools/podcast-transcribe, each in its own pipx
# venv and reused when already on PATH. Opt-in: torch and MLX are large, and the
# models (about 1.6 GB and 2.5 GB) download on first use into ~/.cache/whisper
# and ~/.cache/huggingface. Parakeet runs on MLX, so Apple Silicon only.
TRANSCRIBE_WHISPER_VERSION = 20240930
TRANSCRIBE_PARAKEET_VERSION = 0.5.3
install-transcribe:
	@command -v ffmpeg >/dev/null 2>&1 || { echo "ffmpeg not found: brew install ffmpeg"; exit 1; }
	@command -v pipx >/dev/null 2>&1 || { echo "pipx not found: brew install pipx"; exit 1; }
	@if command -v whisper >/dev/null 2>&1; then \
		echo "whisper already installed: $$(command -v whisper)"; \
	else \
		pipx install --python python$(PYTHON_VERSION) "openai-whisper==$(TRANSCRIBE_WHISPER_VERSION)"; \
	fi
	@if command -v parakeet-mlx >/dev/null 2>&1; then \
		echo "parakeet-mlx already installed: $$(command -v parakeet-mlx)"; \
	elif [ "$$(uname -sm)" = "Darwin arm64" ]; then \
		pipx install --python python$(PYTHON_VERSION) "parakeet-mlx==$(TRANSCRIBE_PARAKEET_VERSION)"; \
	else \
		echo "parakeet-mlx needs Apple Silicon; run prepare with --pass-b openai-whisper:medium.en"; \
	fi

.PHONY: ensure-python-tools
ensure-python-tools:
	@if [ ! -d "$(VENV_DIR)" ] || [ ! -x "$(VENV_DIR)/bin/black" ] || [ ! -x "$(VENV_DIR)/bin/ruff" ]; then \
		$(MAKE) install-python; \
	fi

# =============================================================================
# DEVELOPMENT SERVERS
# =============================================================================

.PHONY: debug-grpc-probe debug-grpc-soak debug-mac-cycles dev-go dev-go-lidar dev-go-lidar-trace dev-go-lidar-both dev-go-kill-server dev-web dev-public-html dev-public-html-kill dev-docs-offline dev-docs-offline-kill dev-vis-server record-sample vrlog-analyse vrlog-compare dev-ssh dev-ssh-audit serial-harness

# Reusable script for starting the app in background. Call with extra flags
# using '$(call run_dev_go,<extra-flags>)'. Uses shell $$ variables so we
# escape $ to $$ inside the define so the resulting shell script receives
# single-dollar variables.
define run_dev_go
	set -e; \
	mkdir -p logs; \
	ts=$$(date +%Y%m%d-%H%M%S); \
	logfile=$(CURDIR)/logs/velocity-$${ts}.log; \
	debuglog=$(CURDIR)/logs/velocity-debug-$${ts}.log; \
	piddir=logs/pids; \
	pidfile=$${piddir}/velocity-$${ts}.pid; \
	DB_PATH=$${DB_PATH:-./sensor_data.db}; \
	$(call run_dev_go_kill_server); \
	$(MAKE) ensure-offline-docs-build; \
	echo "Building velocity-report-local..."; \
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o velocity-report-local ./cmd/velocity; \
	mkdir -p "$$piddir"; \
	echo "Starting velocity-report-local (background) with DB=$$DB_PATH"; \
	echo "  ops log:   $$logfile"; \
	echo "  debug log: $$debuglog"; \
	VELOCITY_REPORT_ENABLE_DESTRUCTIVE_LIDAR_API=1 VELOCITY_DEBUG_LOG="$$debuglog" nohup ./velocity-report-local --disable-radar --listen :8080 $(1) --db-path="$$DB_PATH" >> "$$logfile" 2>&1 & echo $$! > "$$pidfile"; \
	echo "Started; PID $$(cat $$pidfile)"
endef

define run_dev_go_kill_server
	piddir=logs/pids; \
	echo "Stopping previously-launched velocity-report-local processes (from $$piddir) ..."; \
	if [ -d "$$piddir" ] && [ $$(ls -1 $$piddir/velocity-*.pid 2>/dev/null | wc -l) -gt 0 ]; then \
	  for pidfile_k in $$(ls -1t $$piddir/velocity-*.pid 2>/dev/null | head -n3); do \
	    pid_k=$$(cat "$$pidfile_k" 2>/dev/null || echo); \
	    if [ -n "$$pid_k" ] && kill -0 $$pid_k 2>/dev/null; then \
	      cmdline=$$(ps -p $$pid_k -o args= 2>/dev/null || true); \
	      case "$$cmdline" in \
	        *velocity-report-local*) \
	          echo "Stopping pid $$pid_k (from $$pidfile_k): $$cmdline"; \
	          kill $$pid_k 2>/dev/null || true; \
	          sleep 1; \
	          kill -0 $$pid_k 2>/dev/null && kill -9 $$pid_k 2>/dev/null || true; \
	          ;; \
	        *) echo "Skipping pid $$pid_k (cmd does not match velocity-report-local): $$cmdline"; ;; \
	      esac; \
	    fi; \
	  done; \
	fi
endef

dev-ssh:
	@./scripts/dev-ssh.sh

dev-ssh-audit:
	@./scripts/dev-ssh-audit.sh

dev-go:
	@$(MAKE) ensure-dev-web-build
	@$(call run_dev_go,)

# LIDAR_PCAP_DIR was hardcoded to /Volumes/lidar/lidar here, which both tied
# the target to one machine's disk and — because recordings were derived from
# it — put vrlog writes on the same external volume the replay was reading.
# Set the capture path in local.mk if your captures are not under
# LIDAR_DATA_DIR; the write paths stay on the internal disk regardless.
dev-go-lidar:
	@$(MAKE) ensure-dev-web-build
	@$(call run_dev_go,--enable-transit-worker=false --enable-lidar --lidar-forward --lidar-forward-mode=grpc --log-level=diag $(LIDAR_DIR_FLAGS))

dev-go-lidar-trace:
	@$(MAKE) ensure-dev-web-build
	@$(call run_dev_go,--enable-transit-worker=false --enable-lidar --lidar-forward --lidar-forward-mode=grpc --log-level=trace $(LIDAR_DIR_FLAGS))

dev-go-lidar-both:
	@$(MAKE) ensure-dev-web-build
	@$(call run_dev_go,--enable-transit-worker=false --enable-lidar --lidar-forward --lidar-foreground-forward --lidar-forward-mode=both --log-level=diag $(LIDAR_DIR_FLAGS))

dev-go-kill-server:
	@$(call run_dev_go_kill_server)

dev-web:
	@echo "Starting web dev server..."
	@cd web && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run dev; \
		elif command -v npm >/dev/null 2>&1; then \
		npm run dev; \
		else \
			echo "pnpm/npm not found; install dependencies (pnpm install) and run 'pnpm run dev'"; exit 1; \
		fi

dev-public-html-kill:
	@echo "Stopping stale public site dev server processes..."
	@pids=$$(ps ax -o pid,args | grep 'public_html/node_modules/.*\(eleventy\|tailwindcss\|npm-run-all\)' | grep -v grep | awk '{print $$1}'); \
	if [ -n "$$pids" ]; then \
		echo "Killing PIDs: $$pids"; \
		echo "$$pids" | xargs kill 2>/dev/null || true; \
	else \
		echo "No stale processes found."; \
	fi

dev-public-html: dev-public-html-kill
	@echo "Starting public site dev server (http://localhost:8090)..."
	@cd public_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run dev; \
		elif command -v npm >/dev/null 2>&1; then \
		npm run dev; \
		else \
			echo "pnpm/npm not found; install dependencies (pnpm install) and run 'pnpm run dev'"; exit 1; \
		fi

dev-docs-offline-kill:
	@echo "Stopping stale offline docs dev server processes..."
	@pids=$$(ps ax -o pid,args | grep 'docs_html/node_modules/.*eleventy' | grep -v grep | awk '{print $$1}'); \
	if [ -n "$$pids" ]; then \
		echo "Killing PIDs: $$pids"; \
		echo "$$pids" | xargs kill 2>/dev/null || true; \
	else \
		echo "No stale processes found."; \
	fi

dev-docs-offline: dev-docs-offline-kill
	@echo "Starting offline docs dev server..."
	@./scripts/docs-offline-symlinks.sh create
	@cd docs_html && export VELOCITY_DOCS_VERSION="$(VERSION)" VELOCITY_DOCS_GIT_SHA="$(GIT_SHA)" VELOCITY_DOCS_COMMIT_TIME="$(COMMIT_TIME)" && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run dev; \
		elif command -v npm >/dev/null 2>&1; then \
		npm run dev; \
		else \
			echo "pnpm/npm not found; install dependencies (pnpm install) and run 'pnpm run dev'"; exit 1; \
		fi

# Visualiser server mode: synthetic (default), replay, live
# Examples:
#   make dev-vis-server                                          # synthetic mode
#   make dev-vis-server VIS_MODE=replay VIS_LOG=/path/to/log    # replay mode
VIS_MODE ?= synthetic
VIS_LOG ?=

dev-vis-server:
	@echo "Starting visualiser gRPC server (mode: $(VIS_MODE))..."
	@if [ "$(VIS_MODE)" = "replay" ] && [ -z "$(VIS_LOG)" ]; then \
		echo "Error: VIS_LOG required for replay mode. Usage: make dev-vis-server VIS_MODE=replay VIS_LOG=/path/to/recording.vrlog"; \
		exit 1; \
	fi
	@if [ "$(VIS_MODE)" = "replay" ]; then \
		go run ./cmd/tools/visualiser-server -addr localhost:50051 -mode replay -log "$(VIS_LOG)"; \
	else \
		go run ./cmd/tools/visualiser-server -addr localhost:50051 -mode $(VIS_MODE); \
	fi

# Record a sample .vrlog file for testing replay mode
# Variables: RECORD_OUTPUT (default: sample.vrlog), RECORD_FRAMES (default: 100)
# Usage: make record-sample RECORD_FRAMES=50 RECORD_OUTPUT=test.vrlog
RECORD_OUTPUT ?= sample.vrlog
RECORD_FRAMES ?= 100

record-sample:
	@echo "Recording sample .vrlog file..."
	@echo "Output: $(RECORD_OUTPUT)"
	@echo "Frames: $(RECORD_FRAMES)"
	go run ./cmd/tools/gen-vrlog -o $(RECORD_OUTPUT) -n $(RECORD_FRAMES)

# Analyse a .vrlog recording — generates analysis.json inside the .vrlog directory.
# Usage: make vrlog-analyse VRLOG=/path/to/recording.vrlog
vrlog-analyse:
	@test -n "$(VRLOG)" || { echo "Error: VRLOG required. Usage: make vrlog-analyse VRLOG=/path/to/recording.vrlog"; exit 1; }
	go run ./cmd/tools/vrlog-analyse report "$(VRLOG)"

# Compare two .vrlog analyses — prints comparison JSON to stdout or to a file.
# Usage: make vrlog-compare VRLOG_A=/path/a.vrlog VRLOG_B=/path/b.vrlog [COMPARE_OUT=output.json]
vrlog-compare:
	@[ -n "$(VRLOG_A)" ] && [ -n "$(VRLOG_B)" ] || { echo "Error: VRLOG_A and VRLOG_B required. Usage: make vrlog-compare VRLOG_A=a.vrlog VRLOG_B=b.vrlog"; exit 1; }
	go run ./cmd/tools/vrlog-analyse compare "$(VRLOG_A)" "$(VRLOG_B)" $(if $(COMPARE_OUT),-o $(COMPARE_OUT))

# Serial-harness CLI — exercise the velocity.report serial API directly,
# isolating UI bugs from backend bugs. Stdlib-only Python; no venv needed.
# Examples:
#   make serial-harness CMD=diagnose
#   make serial-harness HOST=http://velocity.local:8080 CMD=devices
#   make serial-harness CMD=test ARGS="/dev/ttySC0 --baud 19200"
serial-harness: ## Run serial-harness CLI. Vars: HOST (default http://localhost:8080), CMD (default devices), ARGS
	@HOST=$${HOST:-http://localhost:8080}; \
	CMD=$${CMD:-devices}; \
	python3 tools/serial-harness.py --host $$HOST $$CMD $$ARGS

# =============================================================================
# TESTING
# =============================================================================

.PHONY: test test-go test-go-shard test-go-cov test-go-cov-pcap test-go-coverage-summary test-go-changed-coverage test-go-coverage-gate test-python test-python-cov tex-compare test-web test-web-cov test-public-html test-docs-offline test-docs-offline-cov test-mac test-mac-cov test-s2-hilbert test-scene-capture coverage loc-coverage-chart

# Per-file Go coverage floor enforced by test-go-coverage-gate.
COVERAGE_THRESHOLD ?= 82
COVERAGE_TAGS ?= pcap

MAC_DIR = tools/visualiser-macos

# Aggregate test target: every maintained unit-test suite in the repository.
test: test-go test-python test-web test-public-html test-docs-offline test-mac test-s2-hilbert test-scene-capture

# Run Go unit tests for the whole repository
test-go:
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@echo "Running Go unit tests..."
	@env -u GOROOT go test ./...

test-python: ensure-python-tools
	@echo "Running Python script/tool tests..."
	@$(VENV_PYTEST) $(PYTHON_TEST_PATHS)

test-python-cov: ensure-python-tools
	@echo "Running Python script/tool tests with coverage..."
	@$(VENV_PYTEST) --cov=scripts --cov-report=term-missing --cov-report=html:htmlcov-python $(PYTHON_TEST_PATHS)
	@echo "Coverage report: htmlcov-python/index.html"

# Run Go unit tests with coverage
test-go-cov:
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@echo "Running Go unit tests with coverage..."
	@env -u GOROOT go test ./... -coverprofile=coverage.out -covermode=atomic
	@env -u GOROOT go tool cover -html=coverage.out -o coverage.html
	@echo "Coverage report: coverage.html"

# Run one shard of the PR Go suite exactly as go-ci.yml does, writing
# coverage-$(SHARD).out. `scripts/go-test-shard.sh --help` lists the shards.
#   make test-go-shard SHARD=replay-a
test-go-shard:
	@test -n "$(SHARD)" || { echo "usage: make test-go-shard SHARD=<shard>"; ./scripts/go-test-shard.sh --help; exit 2; }
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@env -u GOROOT ./scripts/go-test-shard.sh $(SHARD)

# Go coverage profile used by the nightly LOC + coverage chart. Builds with
# the pcap tag and excludes internal/api (whose tests need the heavy TeX tree;
# go-ci.yml's api shard publishes API coverage separately). Emits a raw
# coverage.out profile only — no HTML. Runnable locally for CI parity. The
# package list is taken with the pcap tag too: without it, pcap-only packages
# such as internal/lidar/lidarbench drop out of the list before the tests run.
test-go-cov-pcap:
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@echo "Running Go tests with coverage (pcap tag, excluding internal/api)..."
	@env -u GOROOT go test -tags=pcap -timeout 25m -coverprofile=coverage.out -covermode=atomic \
		$$(go list -tags=pcap ./... | grep -v '/internal/api')

# Show coverage summary for cmd/ and internal/ packages
test-go-coverage-summary:
	@echo "Computing Go coverage by directory..."
	@go test -cover ./cmd/... 2>/dev/null | awk '/^ok.*coverage:/ {gsub(/%/, "", $$5); sum+=$$5; count++} END {if (count>0) printf "cmd/      coverage: %.1f%%\n", sum/count; else print "cmd/      coverage: 0.0%"}'
	@go test -cover ./internal/... 2>/dev/null | awk '/^ok.*coverage:/ {gsub(/%/, "", $$5); sum+=$$5; count++} END {if (count>0) printf "internal/ coverage: %.1f%%\n", sum/count; else print "internal/ coverage: 0.0%"}'

test-go-changed-coverage:
	@echo "Checking branch-added internal Go file coverage..."
	@python3 scripts/check_changed_go_coverage.py --run-go-test --threshold 98 --diff-filter=A --include-prefix internal/

# Enforce the repo-wide per-file coverage floor. Exclusions (generated code,
# process entrypoints, build-tag stubs) live in scripts/coverage_exclusions.json
# and are validated on every run, so a stale entry fails the gate.
#
# Built with -tags=pcap so PCAP replay is the real implementation rather than
# the refusing stub — settling evaluation and the offline replay tooling are
# only reachable that way, and it matches how the shipped binary is built.
# Needs libpcap (brew install libpcap / apt-get install libpcap-dev); CI
# installs libpcap-dev in every job that runs this.
#
# Both ways of losing PCAP coverage are made loud rather than silent: a missing
# libpcap is reported with the install command instead of a raw cgo error, and
# dropping the tag from COVERAGE_TAGS refuses to run at all. Falling back to the
# untagged build would still pass the gate while measuring ~400 fewer
# statements, which is worse than failing.
test-go-coverage-gate:
	@case ",$(COVERAGE_TAGS)," in \
		*,pcap,*) ;; \
		*) echo "ERROR: COVERAGE_TAGS is '$(COVERAGE_TAGS)' and does not include 'pcap'."; \
		   echo "       The untagged build stubs out ReadPCAPFile, so every PCAP replay"; \
		   echo "       path becomes unreachable and unmeasured — the gate would pass"; \
		   echo "       while covering ~400 fewer statements. Install libpcap instead:"; \
		   echo "         macOS: brew install libpcap"; \
		   echo "         Linux: sudo apt-get install libpcap-dev"; \
		   exit 1 ;; \
	esac
	@env -u GOROOT go build -tags=$(COVERAGE_TAGS) ./internal/lidar/l1packets/network/ >/dev/null 2>&1 || { \
		echo "ERROR: cannot build with -tags=$(COVERAGE_TAGS); libpcap headers are probably missing."; \
		echo "         macOS: brew install libpcap"; \
		echo "         Linux: sudo apt-get install libpcap-dev"; \
		exit 1; \
	}
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@echo "Running Go tests for the coverage gate (tags=$(COVERAGE_TAGS))..."
	@echo "  (running the bounded kirk0.pcapng fixture replays)"
	@env -u GOROOT go test -tags=$(COVERAGE_TAGS) ./... -coverprofile=coverage.out -covermode=atomic >/dev/null
	@python3 scripts/check_go_coverage.py --profile coverage.out --threshold $(COVERAGE_THRESHOLD)

# Run web test suite (Jest) using pnpm inside the web directory
test-web:
	@echo "Running web (Jest) tests..."
	@cd $(WEB_DIR) && pnpm run test:ci

# Run web tests with coverage
test-web-cov:
	@echo "Running web (Jest) tests with coverage..."
	@cd $(WEB_DIR) && pnpm run test:coverage
	@echo "Coverage report: $(WEB_DIR)/coverage/lcov-report/index.html"

# The public site's scene-viewer modules (public_html/src/js), run with Node's
# built-in test runner. The tests import three.js, so dependencies are
# installed first when missing.
test-public-html:
	@if [ ! -d public_html/node_modules ]; then $(MAKE) install-public-html; fi
	@echo "Running public site (public_html) tests..."
	@cd public_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run test; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run test; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi

test-docs-offline:
	@./scripts/docs-offline-symlinks.sh create
	@if [ ! -d docs_html/node_modules ]; then $(MAKE) install-docs-offline; fi
	@echo "Running embedded offline docs tests..."
	@cd docs_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run test; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run test; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi

test-docs-offline-cov: ensure-python-tools
	@./scripts/docs-offline-symlinks.sh create
	@if [ ! -d docs_html/node_modules ]; then $(MAKE) install-docs-offline; fi
	@echo "Running embedded offline docs tests with coverage..."
	@cd docs_html && if command -v pnpm >/dev/null 2>&1; then \
		pnpm run test:coverage; \
	elif command -v npm >/dev/null 2>&1; then \
		npm run test:coverage; \
	else \
		echo "pnpm/npm not found; install pnpm (recommended) or npm and retry"; exit 1; \
	fi
	@$(VENV_PYTHON) -m coverage erase
	@$(VENV_PYTHON) -m coverage run -m pytest scripts/test_verify_embedded_docs_server.py
	@$(VENV_PYTHON) -m coverage report --fail-under=98 scripts/verify-embedded-docs-server.py

# Run macOS visualiser tests (XCTest)
.PHONY: test-mac-trails
test-mac-trails: ## Test native trail geometry without a GPU or app host
	@command -v swiftc >/dev/null 2>&1 || { echo "swiftc is required"; exit 1; }
	@set -eu; task_tmp=$$(mktemp -d); \
	trap 'rm -f "$$task_tmp/trail-tests"; rmdir "$$task_tmp"' EXIT; \
	swiftc -O tools/visualiser-macos/VelocityVisualiser/Models/TrackTrail.swift \
		tools/visualiser-macos/scripts/TrailGeometrySmoke.swift -o "$$task_tmp/trail-tests"; \
	"$$task_tmp/trail-tests"

test-mac:
	@echo "Running macOS visualiser tests..."
	@if [ "$$(uname)" != "Darwin" ]; then \
		echo "Skipping macOS tests (not on macOS)"; \
		exit 0; \
	fi
	@if [ ! -d "$(MAC_DIR)" ]; then \
		echo "Skipping macOS tests (project not found)"; \
		exit 0; \
	fi
	@if ! command -v xcodebuild >/dev/null 2>&1; then \
		echo "Skipping macOS tests (xcodebuild not found)"; \
		exit 0; \
	fi
	@$(MAKE) --no-print-directory $(PROTO_SWIFT_STUB)
	@printf '// BuildInfo.swift\n// Auto-generated by make test-mac. Do not edit manually.\n\nenum BuildInfo {\n    static let gitSHA = "%s"\n    static let buildTime = "%s"\n}\n' \
		"$(GIT_SHA)" \
		"$(BUILD_TIME)" \
		> $(MAC_DIR)/VelocityVisualiser/App/BuildInfo.swift
	@cd $(MAC_DIR) && xcodebuild $(MAC_XCODE_FLAGS) build-for-testing \
		-project VelocityVisualiser.xcodeproj \
		-scheme VelocityVisualiser \
		-skip-testing:VelocityVisualiserUITests \
		-derivedDataPath "$(abspath $(MAC_TEST_DERIVED_DATA))" \
		-destination 'platform=macOS'
	@cd $(MAC_DIR) && xcodebuild $(MAC_XCODE_FLAGS) test-without-building $(MAC_TEST_OPTIONS) \
		-project VelocityVisualiser.xcodeproj \
		-scheme VelocityVisualiser \
		-skip-testing:VelocityVisualiserUITests \
		-derivedDataPath "$(abspath $(MAC_TEST_DERIVED_DATA))" \
		-destination 'platform=macOS'

# Run macOS visualiser tests with coverage
# Coverage results are written to $(MAC_DIR)/coverage/
test-mac-cov:
	@echo "Running macOS visualiser tests with coverage..."
	@if [ "$$(uname)" != "Darwin" ]; then \
		echo "Skipping macOS coverage (not on macOS)"; \
		exit 0; \
	fi
	@if [ ! -d "$(MAC_DIR)" ]; then \
		echo "Skipping macOS coverage (project not found)"; \
		exit 0; \
	fi
	@if ! command -v xcodebuild >/dev/null 2>&1; then \
		echo "Skipping macOS coverage (xcodebuild not found)"; \
		exit 0; \
	fi
	@mkdir -p $(MAC_DIR)/coverage
	@$(MAKE) --no-print-directory $(PROTO_SWIFT_STUB)
	@printf '// BuildInfo.swift\n// Auto-generated by make test-mac-cov. Do not edit manually.\n\nenum BuildInfo {\n    static let gitSHA = "%s"\n    static let buildTime = "%s"\n}\n' \
		"$(GIT_SHA)" \
		"$(BUILD_TIME)" \
		> $(MAC_DIR)/VelocityVisualiser/App/BuildInfo.swift
	@cd $(MAC_DIR) && xcodebuild test \
		-project VelocityVisualiser.xcodeproj \
		-scheme VelocityVisualiser \
		-skip-testing:VelocityVisualiserUITests \
		-destination 'platform=macOS' \
		-enableCodeCoverage YES \
		-derivedDataPath "$(abspath $(MAC_TEST_DERIVED_DATA))" \
		-resultBundlePath ./coverage/TestResults.xcresult
	@echo ""
	@echo "Coverage data generated in $(MAC_DIR)/coverage/TestResults.xcresult"
	@echo "View in Xcode: open $(MAC_DIR)/coverage/TestResults.xcresult"
	@echo ""
	@# Extract coverage summary using xcrun xccov
	@if command -v xcrun >/dev/null 2>&1; then \
		echo "Coverage Summary:"; \
		xcrun xccov view --report $(MAC_DIR)/coverage/TestResults.xcresult 2>/dev/null | head -20 || echo "(xcrun xccov not available)"; \
	fi

# Generate coverage reports for all components
coverage: test-go-cov test-python-cov test-web-cov test-docs-offline-cov test-mac-cov
	@echo ""
	@echo "✓ All coverage reports generated:"
	@echo "  - Go:           coverage.html"
	@echo "  - Python:       htmlcov-python/index.html"
	@echo "  - Web:          $(WEB_DIR)/coverage/lcov-report/index.html"
	@echo "  - Offline docs: terminal reports (98% line thresholds)"
	@echo "  - macOS:        $(MAC_DIR)/coverage/TestResults.xcresult"

# Render the LOC + coverage chart SVG into dist/loc-coverage.svg.
# Reads coverage.out, coverage/lcov.info, and $(MAC_DIR)/coverage.info if
# present; any missing file degrades that bucket to un-hatched with a stderr
# warning. The web LCOV lives at coverage/lcov.info because jest's rootDir is
# the repo root (web/jest.config.js), so `make test-web-cov` writes there, not
# under web/. Used by .github/workflows/loc-coverage-chart.yml.
loc-coverage-chart:
	@command -v cloc >/dev/null 2>&1 || { \
	  echo "cloc not found. Install with: brew install cloc / apt-get install cloc"; \
	  exit 1; }
	@mkdir -p dist
	@python3 scripts/loc-coverage-chart.py \
	  --go-coverage coverage.out \
	  --web-coverage coverage/lcov.info \
	  --mac-coverage $(MAC_DIR)/coverage.info \
	  --output dist/loc-coverage.svg
	@echo "Wrote dist/loc-coverage.svg"

# Run performance regression test
.PHONY: test-perf test-perf-all perf-baseline perf-baseline-all

# The performance matrix has one cell per (capture, profile, host class).
# Host class is explicit rather than inferred from the platform pair, because
# a Pi and an ARM CI runner are both linux/arm64 and share nothing else. See
# docs/lidar/operations/performance-regression-testing.md.
ifeq ($(origin PERF_HOST_CLASS), undefined)
  ifeq ($(CI),true)
    PERF_HOST_CLASS := ci
  else ifeq ($(shell uname -s),Darwin)
    PERF_HOST_CLASS := mac
  else ifeq ($(shell uname -m),aarch64)
    PERF_HOST_CLASS := pi
  else
    PERF_HOST_CLASS := $(shell uname -s | tr 'A-Z' 'a-z')-$(shell uname -m)
  endif
endif

# Regression thresholds are per host class, because their noise floors differ
# by more than the regressions worth catching. The Pi is quiet and
# single-purpose, a workstation is quiet but shares a desktop, and a hosted
# runner is virtualised and shares a physical host with strangers. One number
# across all three is either too loose to catch anything on the Pi or a source
# of false failures in CI.
PERF_REGRESSION_THRESHOLD_pi ?= 0.20
PERF_REGRESSION_THRESHOLD_mac ?= 0.30
PERF_REGRESSION_THRESHOLD_ci ?= 0.50
PERF_REGRESSION_THRESHOLD ?= $(or $(PERF_REGRESSION_THRESHOLD_$(PERF_HOST_CLASS)),0.30)

# Repeats when capturing a baseline, also per host class: a shared runner needs
# more samples to produce a median worth committing.
PERF_BASELINE_REPEATS_pi ?= 5
PERF_BASELINE_REPEATS_mac ?= 5
PERF_BASELINE_REPEATS_ci ?= 9

# Profiles the perf gate runs. `detect` is measurable on demand but not gated:
# an unexercised gated profile is a set of numbers nobody can explain when it
# moves. See docs/plans/lidar-pipeline-profiles-plan.md.
PERF_GATED_PROFILES ?= full l3-only

# Share of frames allowed past pipeline.frame_budget_ms before the run fails.
PERF_MAX_OVER_BUDGET_PCT ?= 1.0

# Repeats used when capturing a baseline. One sample on a shared runner is not
# a measurement; the median of several is.
PERF_BASELINE_REPEATS ?= $(or $(PERF_BASELINE_REPEATS_$(PERF_HOST_CLASS)),5)

# perf-pcap-path resolves NAME to a capture, honouring .pcapng then .pcap.
define perf-resolve-pcap
	if [ -f "internal/lidar/perf/pcap/$$BASE_NAME.pcapng" ]; then \
		PCAP_FILE="internal/lidar/perf/pcap/$$BASE_NAME.pcapng"; \
	elif [ -f "internal/lidar/perf/pcap/$$BASE_NAME.pcap" ]; then \
		PCAP_FILE="internal/lidar/perf/pcap/$$BASE_NAME.pcap"; \
	else \
		echo "Error: PCAP file not found for $$BASE_NAME (.pcap or .pcapng)"; \
		exit 1; \
	fi
endef

test-perf:
	@NAME="$${NAME:-kirk0}"; \
	BASE_NAME="$${NAME%.*}"; \
	PROFILE="$${PROFILE:-full}"; \
	echo "Regression threshold: $(PERF_REGRESSION_THRESHOLD)"; \
	echo "Target: $$BASE_NAME  profile: $$PROFILE"; \
	$(perf-resolve-pcap); \
	BASELINE_FILE="internal/lidar/perf/baseline/baseline-$$BASE_NAME-$$PROFILE-$(PERF_HOST_CLASS).json"; \
	echo "Host class: $(PERF_HOST_CLASS)"; \
	./scripts/ensure-web-stub.sh; \
	./scripts/ensure-docs-stub.sh; \
	echo "Building lidar-bench..."; \
	go build -tags=pcap -o lidar-bench ./cmd/tools/lidar-bench; \
	EXIT_CODE=0; \
	if [ ! -f "$$BASELINE_FILE" ]; then \
		echo "No baseline at $$BASELINE_FILE."; \
		echo "Capture one with: make perf-baseline PROFILE=$$PROFILE"; \
		echo "Running the absolute frame-budget check only."; \
		./lidar-bench -pcap "$$PCAP_FILE" -profile "$$PROFILE" \
			-max-frames-over-budget-pct "$(PERF_MAX_OVER_BUDGET_PCT)" \
			-benchmark-output "$${BASE_NAME}_$${PROFILE}_benchmark.json" || EXIT_CODE=$$?; \
	else \
		echo "Running performance comparison against $$BASELINE_FILE..."; \
		./lidar-bench -pcap "$$PCAP_FILE" -profile "$$PROFILE" \
			-compare-baseline "$$BASELINE_FILE" \
			-regression-threshold "$(PERF_REGRESSION_THRESHOLD)" \
			-max-frames-over-budget-pct "$(PERF_MAX_OVER_BUDGET_PCT)" \
			-benchmark-output "$${BASE_NAME}_$${PROFILE}_benchmark.json" -quiet || EXIT_CODE=$$?; \
	fi; \
	rm -f lidar-bench; \
	if [ "$$CI" != "true" ]; then rm -f *_benchmark.json; fi; \
	exit $$EXIT_CODE

# =============================================================================
# EVIDENCE RUNS
# =============================================================================
# Replay the committed corpus through the production pipeline, writing
# immutable observations. CASE selects one corpus case (default: all of them);
# RUN names the output directories.
#
# The three paths are separate on purpose and the defaults keep them that way:
# captures are read from LIDAR_PCAP_DIR, which may be an external volume, while
# recordings and the observation database are written to the internal disk. A
# run that read and wrote one external device would spend its time waiting on
# it. The tool itself refuses -evidence-dir equal to -out, so the recorded
# artefacts and the immutable evidence cannot land on top of each other.
.PHONY: evidence-paths evidence-run
evidence-paths:
	@R="$${RUN:-<RUN>}"; \
	echo "captures (read):  $(abspath $(LIDAR_PCAP_DIR))"; \
	echo "recordings:       $(abspath $(LIDAR_EVIDENCE_DIR))/$$R/out"; \
	echo "observations:     $(abspath $(LIDAR_EVIDENCE_DIR))/$$R/observations"; \
	echo "vrlogs:           $(abspath $(LIDAR_VRLOG_DIR))"; \
	echo "plots:            $(abspath $(LIDAR_PLOTS_DIR))"; \
	echo "annotation packs: $(abspath $(LIDAR_ANNOTATION_DIR))"
	@echo ""
	@echo "override any of these in local.mk (untracked) or on the command line"

# DURATION caps the scored window in seconds (0 = the whole case, the
# default). A capped run still pays the -warmup cost, so it does not scale
# down proportionally, but skips scoring and recording everything after the
# cutoff — the difference between a 6-minute, 2 GB Columbus pass and a
# roughly one-minute one. It scores a different, smaller population than a
# full run, so the two are not byte-comparable; use a capped run to check
# that a code change reproduces (first vs. repeat, same DURATION) quickly,
# and an uncapped one when the comparison must match a prior full baseline.
EVIDENCE_DURATION ?= 0

evidence-run:
	@RUN="$${RUN:-evidence-$$(date +%Y%m%d-%H%M%S)}"; \
	ROOT="$(LIDAR_EVIDENCE_DIR)/$$RUN"; \
	OUT_DIR="$$ROOT/out"; \
	OBS_DIR="$$ROOT/observations"; \
	MANIFEST="$$ROOT/source-manifest.json"; \
	if [ -e "$$ROOT" ]; then \
		echo "Error: $$ROOT already exists. Evidence is write-once; choose another RUN."; \
		exit 1; \
	fi; \
	echo "Evidence run $$RUN (duration=$(EVIDENCE_DURATION)s, 0 = whole case)"; \
	$(MAKE) --no-print-directory evidence-paths RUN="$$RUN"; \
	echo ""; \
	echo "Writing the immutable source manifest..."; \
	mkdir -p "$$ROOT"; \
	go run -tags=pcap ./cmd/tools/lidar-state-estimation-baseline \
		-pcap-root "$(LIDAR_PCAP_DIR)" \
		-source-manifest "$$MANIFEST" -source-manifest-only \
		$${CASE:+-case "$$CASE"} || exit $$?; \
	echo "Replaying..."; \
	go run -tags=pcap ./cmd/tools/lidar-state-estimation-baseline \
		-pcap-root "$(LIDAR_PCAP_DIR)" \
		-existing-source-manifest "$$MANIFEST" \
		-out "$$OUT_DIR" -evidence-dir "$$OBS_DIR" \
		-duration "$(EVIDENCE_DURATION)" $${CASE:+-case "$$CASE"} $(EVIDENCE_FLAGS) || exit $$?; \
	echo ""; \
	echo "Evidence written to $$OBS_DIR/observations.db"

# Print which cell of the performance matrix this machine is in, and the policy
# that applies to it. Run this before reading any perf number: the same command
# means different things on different hosts, and the cell is what says which.
.PHONY: perf-policy
perf-policy:
	@echo "host class:            $(PERF_HOST_CLASS)   (override with PERF_HOST_CLASS=)"
	@echo "regression threshold:  $(PERF_REGRESSION_THRESHOLD)"
	@echo "baseline repeats:      $(PERF_BASELINE_REPEATS)"
	@echo "frames over budget:    $(PERF_MAX_OVER_BUDGET_PCT)% of $(shell python3 -c "import json;print(json.load(open('config/tuning.defaults.json'))['pipeline']['frame_budget_ms'])" 2>/dev/null)ms"
	@echo "gated profiles:        $(PERF_GATED_PROFILES)"
	@echo "baselines for this cell:"
	@ls internal/lidar/perf/baseline/*-$(PERF_HOST_CLASS).json 2>/dev/null || echo "  (none captured yet: make perf-baseline-all)"

# Run the gate across every gated profile, reporting all failures rather than
# stopping at the first: which profiles moved is the diagnostic.
test-perf-all:
	@EXIT_CODE=0; \
	for profile in $(PERF_GATED_PROFILES); do \
		echo ""; \
		echo "=== perf gate: $$profile ==="; \
		$(MAKE) --no-print-directory test-perf PROFILE=$$profile || EXIT_CODE=1; \
	done; \
	exit $$EXIT_CODE

# Benchmark a base commit against this working tree on this machine, alternately,
# and fail when the change costs more than PERF_AB_THRESHOLD of wall clock. A
# committed baseline cannot measure a change that also recaptures it; this can.
#     make test-perf-ab                       # against the merge base with origin/main
#     make test-perf-ab BASE=79ac3fee~1 ROUNDS=9
PERF_AB_THRESHOLD ?= 0.10
.PHONY: test-perf-ab
test-perf-ab:
	@ROUNDS="$${ROUNDS:-5}" PROFILES="$(PERF_GATED_PROFILES)" THRESHOLD="$(PERF_AB_THRESHOLD)" \
		./scripts/perf-ab.sh $(BASE)

# Capture a baseline for one profile as the median of PERF_BASELINE_REPEATS
# runs. Run this on the hardware the gate runs on: a baseline captured
# elsewhere measures that other machine. It writes the host class's baseline
# and a copy named for this host's CPU model, which test-perf prefers on a
# host with that CPU; hosted runners of one class differ by CPU generation.
perf-baseline:
	@NAME="$${NAME:-kirk0}"; \
	BASE_NAME="$${NAME%.*}"; \
	PROFILE="$${PROFILE:-full}"; \
	$(perf-resolve-pcap); \
	BASELINE_FILE="internal/lidar/perf/baseline/baseline-$$BASE_NAME-$$PROFILE-$(PERF_HOST_CLASS).json"; \
	./scripts/ensure-web-stub.sh; \
	./scripts/ensure-docs-stub.sh; \
	echo "Capturing $$PROFILE baseline on host class $(PERF_HOST_CLASS) from $$PCAP_FILE ($(PERF_BASELINE_REPEATS) runs, median)..."; \
	EXIT_CODE=0; \
	go build -tags=pcap -o lidar-bench ./cmd/tools/lidar-bench || EXIT_CODE=$$?; \
	if [ $$EXIT_CODE -eq 0 ]; then \
		./lidar-bench -pcap "$$PCAP_FILE" -profile "$$PROFILE" \
			-repeat "$(PERF_BASELINE_REPEATS)" \
			-max-frames-over-budget-pct 100 \
			-benchmark-output "$$BASELINE_FILE" -per-cpu-copy || EXIT_CODE=$$?; \
	fi; \
	rm -f lidar-bench; \
	if [ $$EXIT_CODE -ne 0 ]; then \
		echo "Capture failed ($$EXIT_CODE); $$BASELINE_FILE not updated"; \
		exit $$EXIT_CODE; \
	fi; \
	echo "Wrote $$BASELINE_FILE"

# Capture baselines for every gated profile.
perf-baseline-all:
	@for profile in $(PERF_GATED_PROFILES); do \
		$(MAKE) --no-print-directory perf-baseline PROFILE=$$profile || exit 1; \
	done

# =============================================================================
# DATABASE MIGRATIONS
# =============================================================================

.PHONY: migrate-up migrate-down migrate-status migrate-detect migrate-version migrate-force migrate-baseline schema-sync schema-erd schema-erd-dot schema-erd-from-dot

# Apply all pending migrations
migrate-up:
	@echo "Applying all pending migrations..."
	@go run ./cmd/velocity data migrate up

# Rollback one migration
migrate-down:
	@echo "Rolling back one migration..."
	@go run ./cmd/velocity data migrate down

# Show current migration status
migrate-status:
	@go run ./cmd/velocity data migrate status

# Detect schema version (for legacy databases)
migrate-detect:
	@echo "Detecting schema version..."
	@go run ./cmd/velocity data migrate detect

# Migrate to a specific version (usage: make migrate-version VERSION=3)
migrate-version:
	@if [ -z "$(VERSION)" ]; then \
		echo "Error: VERSION not specified"; \
		echo "Usage: make migrate-version VERSION=3"; \
		exit 1; \
	fi
	@echo "Migrating to version $(VERSION)..."
	@go run ./cmd/velocity data migrate version $(VERSION)

# Force migration version (recovery only, usage: make migrate-force VERSION=2)
migrate-force:
	@if [ -z "$(VERSION)" ]; then \
		echo "Error: VERSION not specified"; \
		echo "Usage: make migrate-force VERSION=2"; \
		exit 1; \
	fi
	@echo "Forcing migration version to $(VERSION)..."
	@go run ./cmd/velocity data migrate force $(VERSION)

# Baseline database at version (usage: make migrate-baseline VERSION=6)
migrate-baseline:
	@if [ -z "$(VERSION)" ]; then \
		echo "Error: VERSION not specified"; \
		echo "Usage: make migrate-baseline VERSION=6"; \
		exit 1; \
	fi
	@echo "Baselining database at version $(VERSION)..."
	@go run ./cmd/velocity data migrate baseline $(VERSION)

# Regenerate schema.sql from latest migrations
schema-sync:
	@echo "Regenerating schema.sql from latest migrations..."
	@bash scripts/sync-schema.sh

# LAYOUT: full (default) or auto — controls ERD grouping mode
LAYOUT ?= full

# Generate schema ERD (Entity-Relationship Diagram) as SVG
schema-erd:
	@echo "Generating schema ERD SVG (layout=$(LAYOUT))..."
	@bash scripts/sqlite-erd/graph.sh --layout '$(LAYOUT)' --generate internal/db/schema.sql

# Generate schema ERD DOT from schema.sql
schema-erd-dot:
	@DOT_FILE="$${DOT:-data/structures/SCHEMA.dot}"; \
		echo "Generating schema ERD DOT at $$DOT_FILE (layout=$(LAYOUT))..."; \
		bash scripts/sqlite-erd/graph.sh --layout '$(LAYOUT)' --generate-dot --dot-output "$$DOT_FILE" internal/db/schema.sql

# Render schema ERD SVG from an existing DOT file
schema-erd-from-dot:
	@DOT_FILE="$${DOT:-data/structures/SCHEMA.dot}"; \
		echo "Compiling schema ERD from $$DOT_FILE..."; \
		bash scripts/sqlite-erd/graph.sh --compile "$$DOT_FILE"

# =============================================================================
# FORMATTING (mutating)
# =============================================================================

.PHONY: format format-go format-python format-web format-mac format-docs format-sql

format: format-go format-web format-mac format-docs format-sql
	@echo "\nAll formatting targets complete."

format-go:
	@echo "Formatting Go source (gofmt)..."
	@gofmt -s -w . || true

format-python: ensure-python-tools
	@echo "Formatting Python (black, ruff) using venv at $(VENV_DIR)..."
	@$(VENV_PYTHON) -m black . || true
	@$(VENV_PYTHON) -m ruff check --fix . || true

format-web:
	@echo "Formatting web JS/TS in $(WEB_DIR) (prettier via pnpm or npx)..."
	@if [ -d "$(WEB_DIR)" ]; then \
		if command -v pnpm >/dev/null 2>&1; then \
			cd $(WEB_DIR) && pnpm run prettier:write || echo "prettier run failed or not configured"; \
		elif command -v npx >/dev/null 2>&1; then \
			cd $(WEB_DIR) && npx prettier --write . || echo "prettier run failed or not configured"; \
		else \
			echo "pnpm/npx not found; skipping JS/TS formatting in $(WEB_DIR)"; \
		fi; \
	else \
		echo "$(WEB_DIR) does not exist; skipping web formatting"; \
	fi
	@if [ -d "$(WEB_DIR)" ] && [ -d "public_html/src" ]; then \
		if command -v pnpm >/dev/null 2>&1; then \
			cd $(WEB_DIR) && pnpm exec prettier --write \
				../public_html/src/js \
				../public_html/src/css \
				../tools/scene-capture \
				2>/dev/null || echo "public_html src prettier skipped"; \
		elif command -v npx >/dev/null 2>&1; then \
			cd $(WEB_DIR) && npx prettier --write \
				../public_html/src/js \
				../public_html/src/css \
				../tools/scene-capture \
				2>/dev/null || echo "public_html src prettier skipped"; \
		else \
			echo "pnpm/npx not found; skipping public_html src formatting"; \
		fi; \
	fi

.PHONY: lint-mac
lint-mac: ## Check the native source and tests with the repository Swift format
	@command -v swift-format >/dev/null 2>&1 || { echo "swift-format is required"; exit 1; }
	@swift-format lint --configuration $(MAC_DIR)/.swift-format --recursive \
		$(MAC_DIR)/VelocityVisualiser $(MAC_DIR)/VelocityVisualiserTests \
		$(MAC_DIR)/scripts/TrailGeometrySmoke.swift

format-mac:
	@echo "Formatting macOS Swift code (swift-format)..."
	@if [ "$$(uname)" != "Darwin" ]; then \
		echo "Skipping macOS formatting (not on macOS)"; \
		exit 0; \
	fi
	@if [ ! -d "$(MAC_DIR)" ]; then \
		echo "Skipping macOS formatting (project not found)"; \
		exit 0; \
	fi
	@if command -v swift-format >/dev/null 2>&1; then \
		cd $(MAC_DIR) && find VelocityVisualiser -name '*.swift' -exec swift-format -i --configuration .swift-format {} \; ; \
		echo "✓ Swift formatting complete"; \
	else \
		echo "swift-format not found; install via: brew install swift-format"; \
		echo "Skipping macOS formatting"; \
	fi

format-docs: ensure-web-cache
	@echo "Fixing header metadata format..."
	@python3 scripts/check-doc-header-metadata.py --fix
	@echo "Normalising Markdown structure with prettier (proseWrap=preserve)..."
	@if command -v pnpm >/dev/null 2>&1; then \
		pnpm --dir $(WEB_DIR) exec prettier --ignore-path ../.prettierignore --write '../**/*.md'; \
	elif command -v npx >/dev/null 2>&1; then \
		npx prettier --write '**/*.md'; \
	else \
		echo "Skipping Markdown prettier formatting (pnpm/npx not found)"; \
	fi

format-sql:
	@echo "Formatting SQL files with sql-formatter..."
	@bash scripts/format-sql.sh

# =============================================================================
# LINTING (non-mutating, CI-friendly)
# =============================================================================

.PHONY: lint lint-go lint-python lint-web lint-docs lint-docs-offline check-docs-offline-links check-mermaid check-docs-format check-prose-width check-plan-hygiene check-backlog-format check-geometry-wording report-plan-hygiene check-quarter-blocks check-release-hashes update-release-json

lint: lint-go lint-web lint-docs lint-docs-offline check-buildinfo check-no-results check-experiments
	@echo "\nAll lint checks passed."

check-quarter-blocks: ## [gated] Reject quarter-block Unicode chars that break Pi console rendering
	@python3 scripts/check-quarter-blocks.py

check-mermaid: ## [gated] Validate Mermaid code fences in Markdown docs
	@python3 scripts/check-mermaid-blocks.py

# The check-only twin of format-docs: the same files, the same ignore list and the
# prettier that web/package.json pins. It does not fall back to a bare `npx prettier`
# as format-docs does, because that could check against a different version than the
# pre-commit hook writes with.
check-docs-format: ensure-web-cache ## [gated] Check Markdown formatting with the pinned prettier (check-only twin of format-docs)
	@if command -v pnpm >/dev/null 2>&1; then \
		echo "Checking Markdown formatting with prettier $$(pnpm --dir $(WEB_DIR) exec prettier --version)..."; \
		pnpm --dir $(WEB_DIR) exec prettier --ignore-path ../.prettierignore --check '../**/*.md'; status=$$?; \
		if [ $$status -eq 1 ]; then echo "Markdown is not prettier-formatted. Run 'make format-docs' and commit the result."; fi; \
		exit $$status; \
	else \
		echo "pnpm not found; cannot run the pinned prettier (install pnpm and retry)"; \
		exit 2; \
	fi

check-prose-width: ## Advisory: report prose lines over 99 columns (never fails CI)
	@python3 scripts/check-prose-line-width.py --report

check-plan-hygiene: ## [gated] Check plan-file canonical-link hygiene (hard-fail)
	@python3 scripts/check-plan-canonical-links.py --check

check-backlog-format: ## [gated] Validate D-37 backlog item format and D-32 release caps
	@python3 scripts/check-backlog-format.py

check-agent-doc-links: ## [gated] Reject Markdown links to agent-native document storage (documents live in the repo)
	@python3 scripts/check-agent-doc-links.py

check-geometry-wording: ## [gated] Reject wording that describes measured geometry as models, plans or reconstructions (D-38)
	@python3 scripts/check-geometry-wording.py

report-plan-hygiene: ## Advisory: report plan-file canonical-link hygiene (never fails CI)
	@python3 scripts/check-plan-canonical-links.py --report

check-release-hashes: ## [gated] Validate SHA256 hashes and sizes in release JSON files against download URLs
	@python3 scripts/check-release-hashes.py --check

update-release-json: ## Update release.json + os-list-velocity.json from GitHub Releases. ARGS='--ci --channel prerelease --validate'
	@python3 scripts/update-release-json.py $(ARGS)

lint-docs: check-devlog check-mermaid check-quarter-blocks check-release-hashes check-docs-format check-backlog-format check-geometry-wording check-agent-doc-links check-doc-structure check-citation-coverage ## Check Markdown formatting, document structure, citations, metadata, spelling, and release hashes
	@python3 scripts/check-doc-header-metadata.py
	@python3 scripts/check-british-spelling.py

check-docs-offline-links:
	@node scripts/check-docs-offline-links.js

# Non-mutating: validates the rendered offline docs site if one exists.
# To rebuild before linting, run `make build-docs-offline` (which itself
# invokes check-docs-offline-links).
lint-docs-offline: check-docs-offline-links

check-md-links: ## Check dead relative links and stale backtick paths in Markdown (no other lint)
	@printf '%s\n' 'to ignore a line add: <!-- link-ignore -->'
	@python3 scripts/check-relative-links.py
	@python3 scripts/check-backtick-paths.py

report-backtick-paths: ## Advisory: report stale backtick-quoted paths in Markdown (never fails CI)
	@python3 scripts/check-backtick-paths.py --report

check-agent-drift: ## Compare agent definitions between Copilot and Claude for drift
	@scripts/check-agent-drift.sh

.PHONY: check-devlog test-devlog devlog-consolidate
check-devlog: ## Validate per-PR development log fragments (DEVLOG_BASE enables PR policy)
	@python3 scripts/devlog.py check

test-devlog: ## Test journal consolidation, provenance, and PR policy
	@python3 -m unittest discover -s scripts -p test_devlog.py

devlog-consolidate: ## Fold landed fragments into DEVLOG in a clean main checkout (requires gh)
	@python3 scripts/devlog.py consolidate

check-no-results: ## Reject experiment result directories in the Git index
	@python3 scripts/check-no-results.py

test-no-results: ## Exercise the result-directory guard against real Git indexes
	@python3 -m unittest discover -s scripts -p test_check_no_results.py

check-bibliography: ## Advisory: references.bib sections against their soft caps, and entries nothing cites
	@python3 scripts/check-bibliography-budget.py

check-doc-structure: ## [gated] Research and plan titles, summaries, metadata, and heading hierarchy
	@python3 scripts/check-doc-structure.py

check-citation-coverage: ## [gated] Research and plan DOI/arXiv mentions and reference keys resolve in references.bib
	@python3 scripts/check-citation-coverage.py

.PHONY: check-doc-structure check-citation-coverage

.PHONY: check-no-results test-no-results check-bibliography

experiments-graph: ## Regenerate data/experiments/DEPENDENCIES.md from the experiment specs
	@go run ./cmd/tools/experiments graph -write

check-experiments: ## Validate the experiment specs and check DEPENDENCIES.md is the fresh render
	@go run ./cmd/tools/experiments validate
	@go run ./cmd/tools/experiments check-graph

.PHONY: experiments-graph check-experiments

check-buildinfo: ## Reject generated build stamps committed in BuildInfo.swift
	@scripts/check-buildinfo-placeholder.sh

fix-buildinfo: ## Reset BuildInfo.swift to its committed placeholder
	@scripts/check-buildinfo-placeholder.sh --fix

.PHONY: check-agent-drift report-backtick-paths check-md-links

.PHONY: check-buildinfo fix-buildinfo

.PHONY: check-config-order sync-config-order config-order-check config-order-sync

.PHONY: config-migrate config-validate selectors-validate

TUNING_CONFIG ?= config/tuning.defaults.json
SELECTORS ?= config/segment-selectors.defaults.json

config-migrate:
	@if [ -z "$(IN)" ]; then \
		echo "usage: make config-migrate IN=path/to/legacy.json [OUT=path/to/output.json]"; \
		exit 2; \
	fi
	@env GOCACHE="$(or $(GOCACHE),/tmp/velocity-report-go-cache)" go run ./cmd/tools/config-migrate --in "$(IN)" $(if $(OUT),--out "$(OUT)")

config-validate:
	@env GOCACHE="$(or $(GOCACHE),/tmp/velocity-report-go-cache)" go run ./cmd/tools/config-validate --in "$(TUNING_CONFIG)"

selectors-validate:
	@env GOCACHE="$(or $(GOCACHE),/tmp/velocity-report-go-cache)" go run ./cmd/tools/config-validate --selectors "$(SELECTORS)"

check-config-order:
	@./scripts/config-order-sync \
		--main-json config/tuning.defaults.json \
		--discover \
		--md-target config/CONFIG.md \
		--check

sync-config-order:
	@./scripts/config-order-sync \
		--main-json config/tuning.defaults.json \
		--discover \
		--md-target config/CONFIG.md

config-order-check: check-config-order

config-order-sync: sync-config-order

.PHONY: check-config-maths check-config-maths-strict readme-maths-check readme-maths-check-strict

check-config-maths:
	@./scripts/readme-maths-check

check-config-maths-strict: check-config-maths

readme-maths-check: check-config-maths

readme-maths-check-strict: check-config-maths-strict

lint-go:
	@echo "Checking Go formatting (gofmt -l)..."
	@files="$$(gofmt -l .)"; \
	if [ -n "$$files" ]; then \
		echo "The following Go files are not properly formatted:"; \
		echo "$$files"; \
		exit 1; \
	else \
		echo "OK"; \
	fi
	@echo "Checking database/sql import boundary..."
	@bash scripts/check-db-sql-imports.sh
	@echo "Checking SQLite driver standardisation..."
	@bash scripts/check-single-sqlite-driver.sh
	@echo "Running go vet..."
	@./scripts/ensure-web-stub.sh >/dev/null
	@./scripts/ensure-docs-stub.sh >/dev/null
	@go vet ./...

lint-python:
	@echo "Checking Python formatting (black --check, ruff)..."
	@if [ -x "$(VENV_DIR)/bin/black" ]; then \
		"$(VENV_DIR)/bin/black" --check .; \
	elif command -v black >/dev/null 2>&1; then \
		black --check .; \
	else \
		echo "black not found; install it with 'make install-python'"; \
		exit 2; \
	fi
	@if [ -x "$(VENV_DIR)/bin/ruff" ]; then \
		"$(VENV_DIR)/bin/ruff" check .; \
	elif command -v ruff >/dev/null 2>&1; then \
		ruff check .; \
	else \
		echo "ruff not found; install it with 'make install-python'"; \
		exit 2; \
	fi

lint-web:
	@echo "Checking web formatting & lint (prettier + eslint) in $(WEB_DIR)..."
	@if [ -d "$(WEB_DIR)" ]; then \
		if command -v pnpm >/dev/null 2>&1; then \
			cd $(WEB_DIR) && pnpm run lint || exit 1; \
		elif command -v npx >/dev/null 2>&1; then \
			(cd $(WEB_DIR) && npx prettier --check . && npx eslint .) || exit 1; \
		else \
			echo "pnpm/npx not found; cannot run prettier --check"; \
			exit 2; \
		fi; \
	else \
		echo "$(WEB_DIR) does not exist; skipping web format check"; \
	fi

# =============================================================================
# DIAGRAMS
# =============================================================================

DIAGRAMS_DIR = tools/rack-drawing

.PHONY: install-diagrams render-diagrams

install-diagrams:
	@echo "Installing build123d (3D CAD) into shared venv…"
	@if [ ! -d "$(VENV_DIR)" ]; then $(MAKE) install-python; fi
	@$(VENV_PIP) install --quiet build123d
	@echo "✓ build123d installed"

render-diagrams:
	@echo "Rendering rack-mount diagrams…"
	@if ! $(VENV_PYTHON) -c 'import build123d' 2>/dev/null; then \
		echo "build123d not found — run 'make install-diagrams' first."; exit 1; \
	fi
	@cd $(DIAGRAMS_DIR) && ../../$(VENV_PYTHON) draw_rack.py
	@echo "✓ Diagrams written to $(DIAGRAMS_DIR)/output/"

OVERLAYS_DIR = tools/guide-overlays

.PHONY: render-overlays render

render-overlays:
	@echo "Rendering guide-image overlays…"
	@$(VENV_PYTHON) $(OVERLAYS_DIR)/draw_overlays.py
	@echo "✓ Overlays written"

render: render-diagrams render-overlays

# S2 Hilbert-curve documentation assets. Node tooling under tools/, kept
# out of the production Go and web builds; see tools/s2-hilbert/README.md.
S2_HILBERT_DIR = tools/s2-hilbert

.PHONY: install-s2-hilbert render-s2-hilbert render-scene-map render-scene-map-mac render-scene-map-linux render-scene-data check-scene-data render-s2-composite test-s2-hilbert cache-basemap site-index

install-s2-hilbert:
	@if [ ! -d node_modules/s2js ]; then \
		echo "Installing root documentation tooling dependencies (pnpm)..."; \
		pnpm install; \
	fi

render-s2-hilbert: install-s2-hilbert
	@echo "Generating S2 Hilbert SVG assets..."
	@pnpm run --silent s2-hilbert:assets
	@echo "Generating the four-cell L10 composite..."
	@pnpm run --silent s2-hilbert:composite
	@echo "✓ Assets written to $(S2_HILBERT_DIR)/generated/"

# Cache the basemap tiles the scene map draws on, into the site's own assets.
# Fetched once and skipped when present, so a rebuild costs nothing. Tiles are
# gitignored: they are OpenStreetMap's to serve and ours only to cache, and the
# point of caching them is that a visitor's address never reaches a tile server.
cache-basemap: install-s2-hilbert
	@echo "Caching basemap tiles (once; cached on disk)..."
	@pnpm run --silent s2-hilbert:basemap

# Rebuild the archive site index from the field marks and the segment analysis.
# Everything downstream — scene identity, titles, positions, the map — derives
# from it, so it runs first whenever the scenes are regenerated.
site-index:
	@echo "Rebuilding the archive site index from $(abspath $(LIDAR_PCAP_DIR))/s2..."
	@python3 tools/s2-archive/build-site-index.py --archive "$(LIDAR_PCAP_DIR)"

# Merge the surveys published from clips (Clips page: dataset id, location,
# completed extract) into site-index.json, from the running server. PRUNE=1
# drops clip entries the server no longer serves.
.PHONY: site-index-clips
site-index-clips:
	@LIDAR_API_URL=$${LIDAR_API_URL:-http://localhost:8080/api/lidar} \
		python3 tools/s2-archive/merge-clip-sites.py $(if $(PRUNE),--prune)

# Regenerate everything the scenes pages are made of, in dependency order: the
# site index from the archive, then the page data and the map, then the site
# itself.
#
# The last step is not optional. Each published scene's page is paginated from
# the page data, but a page only becomes a URL when Eleventy runs, so stopping
# before the build leaves a freshly published scene answering 404 — which is
# exactly what kept happening while this ended one step early.
render-scene-map: install-s2-hilbert site-index
	@echo "Deriving the scene page data and the scene map..."
	@pnpm run --silent s2-hilbert:scene-map
	@$(MAKE) --no-print-directory build-public-html
	@echo "✓ index, scene pages, map and site rebuilt — every published scene has a URL"

# The analysis the index is built from lives in the archive, and each machine
# mounts that archive somewhere different. These pin the location per platform
# whatever local.mk says; override the path with SCENE_ARCHIVE_MAC/_LINUX.
SCENE_ARCHIVE_MAC ?= /Volumes/lidar/lidar/pcaps
SCENE_ARCHIVE_LINUX ?= /mnt/captures/lidar

render-scene-map-mac:
	@$(MAKE) --no-print-directory render-scene-map LIDAR_PCAP_DIR="$(SCENE_ARCHIVE_MAC)"

render-scene-map-linux:
	@$(MAKE) --no-print-directory render-scene-map LIDAR_PCAP_DIR="$(SCENE_ARCHIVE_LINUX)"

# The part of render-scene-map that needs no archive. The hand-authored inputs
# are tools/s2-archive/map-marks.json and public_html/scene-overrides.json; a
# change to either needs only this. The marks are re-applied to the checked-in
# site index (their join needs only each site's start, which the index holds),
# then the page data and the map are derived from the index and the marks.
render-scene-data: install-s2-hilbert
	@echo "Re-applying the field marks to the site index..."
	@python3 tools/s2-archive/build-site-index.py --marks-only >/dev/null
	@echo "Deriving the scene page data and the scene map..."
	@pnpm run --silent s2-hilbert:scene-map

# The files render-scene-data writes are checked in but never edited by hand.
# Regenerate them and fail on any difference, so a hand edit — which the next
# render would silently revert — is caught at review rather than after it.
SCENE_DATA_OUTPUTS = tools/s2-archive/site-index.json public_html/src/_data/scenes.json \
	public_html/src/_includes/scene-map.svg public_html/src/city/sites.json public_html/src/scenes

check-scene-data: render-scene-data
	@if [ -n "$$(git status --porcelain -- $(SCENE_DATA_OUTPUTS))" ]; then \
		git --no-pager diff --stat -- $(SCENE_DATA_OUTPUTS); \
		git status --short -- $(SCENE_DATA_OUTPUTS); \
		echo "✗ Generated scene files are out of date or were edited by hand."; \
		echo "  Edit tools/s2-archive/map-marks.json or public_html/scene-overrides.json,"; \
		echo "  then run 'make render-scene-data' and commit the result."; \
		exit 1; \
	fi
	@echo "✓ Generated scene files match their sources"

render-s2-composite: install-s2-hilbert
	@echo "Generating the four-cell L10 composite..."
	@pnpm run --silent s2-hilbert:composite

test-s2-hilbert: install-s2-hilbert
	@echo "Running S2 Hilbert generator tests..."
	@pnpm run --silent test:s2-hilbert

# =============================================================================
# SCENE WEB ASSETS
# =============================================================================
# The point-cloud recordings behind the published scene pages, rebuilt from the
# S2 corpus of trimmed captures — one PCAPNG per site, already clipped to the
# site bounds, as published in the dataset. Each one is replayed through the
# live pipeline, recorded as a VRLOG and exported to
# public_html/src/scenes/<site>/assets/.
#
# The corpus is the source rather than the original rolling captures because it
# is the thing anyone else can download: a scene rebuilt from it is a scene a
# reader can reproduce. `SCENE_SOURCE=archive` still replays the originals, for
# reproducing a scene published before the dataset existed.
#
# This is slow and it needs a running server. In one shell:
#
#     make dev-go-lidar LIDAR_PCAP_DIR=/Volumes/lidar/lidar/pcaps
#
# and in another:
#
#     make scene-assets-status     # what is outstanding, and how long it will take
#     make scene-assets            # rebuild everything outstanding
#     make scene-assets SITES=laguna-eddy
#
# Resumable: a finished scene carries a .rebuilt marker and is skipped, so an
# interrupted batch — or an unplugged drive — costs only the scene in flight.
# `make scene-assets-clean` drops the markers when the settings change and the
# scenes have to be made again.

# S2_CORPUS_DIR, the published dataset root, is set with the LiDAR paths at
# the top of this file: clip staging and the scene publisher name the same one.

# Replay settings. The reason for each is in tools/s2-archive/publish-scenes.py
# — in short, half speed stays until perf0003 decides the speed, and the
# settling pass settles the background model before the recorded pass, so the
# export keeps every rotation of the capture rather than cutting the opening
# 40 s of transient. They live here so a rebuild does not depend on somebody
# remembering to export three variables.
SCENE_SPEED_MODE ?= scaled
SCENE_SPEED_RATIO ?= 0.5
SCENE_SETTLE ?= 1
SCENE_SOURCE ?= corpus
# Which estimate the published trail draws: online (the tracker's posterior,
# as every scene so far) or smoothed (the whole-track RTS smoother over the
# replay's filter record, `velocity scene export --smoothed-trail`). The export
# header's trail_estimator names which. Decided by l5est0002; online until then.
SCENE_TRAIL ?= online
# Named on every replay start, relative to the server's --lidar-config-dir
# (config/ under dev-go-lidar), so a batch never inherits a file the server
# last had applied from the Status page's replay form.
SCENE_TUNING_CONFIG ?= tuning.defaults.json

SCENE_ASSETS_ENV := \
	LIDAR_PCAP_DIR=$(abspath $(LIDAR_PCAP_DIR)) \
	S2_CORPUS_DIR=$(abspath $(S2_CORPUS_DIR)) \
	SCENE_SOURCE=$(SCENE_SOURCE) \
	REPLAY_SPEED_MODE=$(SCENE_SPEED_MODE) \
	REPLAY_SPEED_RATIO=$(SCENE_SPEED_RATIO) \
	REPLAY_SETTLE=$(SCENE_SETTLE) \
	REPLAY_TUNING_CONFIG=$(SCENE_TUNING_CONFIG) \
	SCENE_TRAIL=$(SCENE_TRAIL)

SCENE_PUBLISH := tools/s2-archive/publish-scenes.py
SCENES_DIR := public_html/src/scenes

.PHONY: scene-assets scene-assets-status scene-assets-clean scene-corpus-verify

# Rebuild every outstanding scene, then the pages and map that list them.
# publish-scenes.py refreshes the map after each scene too, so a fourteen-hour
# batch never leaves a finished scene looking unpublished; this last call is for
# the case where every scene was already done and none of them triggered it.
scene-assets:
	@$(MAKE) --no-print-directory scene-assets-preflight
	@$(SCENE_ASSETS_ENV) python3 $(SCENE_PUBLISH) $(SITES) $(if $(FORCE),--force)
	@$(MAKE) --no-print-directory render-scene-map

# What a rebuild would do: which scenes are published, which are outstanding,
# which sites cannot be resolved to packets, and roughly how long it will take.
# Reads the corpus manifest and the markers only — no server, no replay.
scene-assets-status:
	@$(SCENE_ASSETS_ENV) python3 $(SCENE_PUBLISH) $(SITES) --status

# Drop the .rebuilt markers so the next rebuild does the work again. The assets
# themselves stay put: a scene keeps serving its old recording until there is a
# new one to swap in.
scene-assets-clean:
	@if [ -n "$(SITES)" ]; then \
		for site in $(SITES); do rm -f $(SCENES_DIR)/$$site/.rebuilt; done; \
		echo "✓ markers dropped for: $(SITES)"; \
	else \
		find $(SCENES_DIR) -name .rebuilt -delete; \
		echo "✓ every scene marker dropped; the next rebuild starts from nothing"; \
	fi

# The corpus is 70-odd GB on an external volume, and a capture that is present
# but truncated fails in the middle of a replay rather than at the start. Check
# the sizes the manifest recorded before committing an evening to it; SHA=1
# checks the digests too, which reads every byte and takes a while.
scene-corpus-verify:
	@S2_CORPUS_DIR=$(abspath $(S2_CORPUS_DIR)) SHA=$(SHA) \
		python3 tools/s2-archive/verify-corpus.py

# Everything the batch needs before it starts: a binary that answers to the
# name `velocity`, the server running, and every wanted site resolvable to a
# capture. Each of these has, at least once, been discovered an hour into a run.
#
# The binary is multi-call and dispatches on argv[0], so `scene export` is only
# reachable under that name. Do not build to ./velocity — that is the operator's
# symlink to whichever build is current, and overwriting it with a second
# 131 MB copy is not what anyone meant.
.PHONY: scene-assets-preflight scene-build-preflight
scene-assets-preflight: scene-build-preflight
	@report=$$($(SCENE_ASSETS_ENV) python3 $(SCENE_PUBLISH) $(SITES) --status 2>&1) || { \
		echo "$$report"; \
		echo "Some sites could not be resolved to packets; nothing ran."; \
		exit 1; }

# The half of the preflight every scene batch shares, whatever it replays: the
# binary, stamped with this checkout, and the server answering. scene-variants
# runs it too; it resolves its own sites, from its set file.
scene-build-preflight:
	@if [ ! -e velocity ]; then \
		if [ -x velocity-report-local ]; then \
			ln -s velocity-report-local velocity; \
			echo "✓ linked velocity -> velocity-report-local (scene export dispatches on argv[0])"; \
		else \
			echo "No velocity binary. Build one first:"; \
			echo "    make build-radar-local"; \
			exit 1; \
		fi; \
	fi
	@# An existing `velocity` is taken as given above, so a stale one is accepted
	@# in silence — and every asset it exports records the build that made it.
	@# Published provenance cannot be corrected after the fact, so refuse here.
	@sha=$$(./velocity version 2>/dev/null | awk '/git sha:/ {print $$3}'); \
	head=$$(git rev-parse HEAD 2>/dev/null); \
	if [ "$$sha" != "$$head" ]; then \
		echo "./velocity is not this checkout: it reports git sha '$$sha', HEAD is '$$head'."; \
		echo "A run would publish assets stamped with the wrong build. Rebuild and relink:"; \
		echo "    make build-radar-local && ln -sf velocity-report-local velocity"; \
		exit 1; \
	fi
	@curl -fsS --max-time 5 http://localhost:8080/api/lidar/playback/status >/dev/null 2>&1 || { \
		echo "The LiDAR server is not answering on :8080."; \
		echo "Start it in another shell:"; \
		echo "    make dev-go-lidar LIDAR_PCAP_DIR=$(LIDAR_PCAP_DIR)"; \
		exit 1; }

# =============================================================================
# SCENE VARIANT EXPORTS
# =============================================================================
# One window of a site replayed once for each tuning config of a set, every run
# exported as a web scene in a published scene's assets/ layout, per
# docs/plans/lidar-scene-variant-exports-plan.md. The replay is publish-scenes'
# own, with the variant's tuning_config on the start request, so the replay
# settings, corpus and binary checks are the scene-assets ones above.
#
# A set is local output, never committed: it goes under SCENE_VARIANTS_DIR,
# outside the checkout, and the script refuses a directory inside it.
#
#     make scene-variants-status SET=tools/s2-archive/scene-variants/geometry-convergence.json
#     make scene-variants SET=tools/s2-archive/scene-variants/geometry-convergence.json [SITES='1st-mission'] [FORCE=1] [COMPARE=1]
#     make scene-variants-recipes SET=... RECIPE=path/to/base-recipe.json

SCENE_VARIANTS_DIR ?= $(LIDAR_DATA_DIR)/scene-variants
SCENE_VARIANTS := tools/s2-archive/export-scene-variants.py
SCENE_VARIANTS_ENV := $(SCENE_ASSETS_ENV) SCENE_VARIANTS_DIR=$(abspath $(SCENE_VARIANTS_DIR))
SCENE_VARIANTS_USAGE := Usage: make scene-variants SET=tools/s2-archive/scene-variants/<set>.json [SITES='a b'] [FORCE=1] [COMPARE=1]

.PHONY: scene-variants scene-variants-status scene-variants-recipes

# The script checks the set, the sites, the run records and every config
# against GET /api/lidar/configs before it replays anything, and stops if any
# of them is wrong.
scene-variants:
	@test -n "$(SET)" || { echo "$(SCENE_VARIANTS_USAGE)"; exit 1; }
	@$(MAKE) --no-print-directory scene-build-preflight
	@$(SCENE_VARIANTS_ENV) python3 $(SCENE_VARIANTS) "$(SET)" $(if $(SITES),--sites $(SITES)) $(if $(FORCE),--force) $(if $(COMPARE),--compare)

# What a run would do: each variant made or outstanding, every config checked
# against the server when it answers, and the replay time outstanding.
scene-variants-status:
	@test -n "$(SET)" || { echo "Usage: make scene-variants-status SET=tools/s2-archive/scene-variants/<set>.json"; exit 1; }
	@$(SCENE_VARIANTS_ENV) python3 $(SCENE_VARIANTS) "$(SET)" --status $(if $(SITES),--sites $(SITES))

# One scene-capture recipe per variant, from a hand-authored base recipe with
# the frame and views to compare at; render each with make capture-scene.
scene-variants-recipes:
	@test -n "$(SET)" -a -n "$(RECIPE)" || { echo "Usage: make scene-variants-recipes SET=<set>.json RECIPE=<base-recipe>.json"; exit 1; }
	@$(SCENE_VARIANTS_ENV) python3 $(SCENE_VARIANTS) "$(SET)" --recipes "$(RECIPE)" | while read -r recipe; do \
		echo "  make capture-scene RECIPE=$$recipe"; \
	done

# Lane proposals across every registered clip, without replaying scenes
# (docs/plans/lidar-lane-field-batch-plan.md). The server queues one
# lane_proposals job per clip whose lanes are stale or missing and runs them;
# this follows them to the end. The server talks to Gerardus at its
# --gerardus-url, which must be the one the visualiser reads. FORCE=1 re-runs
# current clips too; DRY=1 says what it would do. LIDAR_API_URL names another
# server.
#
#     make lane-fields [FORCE=1] [DRY=1]
LANE_FIELDS_API ?= http://localhost:8080/api/lidar
.PHONY: lane-fields
lane-fields:
	@LIDAR_API_URL="$(or $(LIDAR_API_URL),$(LANE_FIELDS_API))" python3 tools/s2-archive/lane-fields.py $(if $(FORCE),--force) $(if $(DRY),--dry-run)

# =============================================================================
# LIDAR SCENE CAPTURE
# =============================================================================
# Deterministic multi-angle stills of a recorded scene export, per
# docs/plans/lidar-deterministic-scene-capture-plan.md. tools/scene-capture is
# a self-contained Node/Playwright project with its own lockfile — kept out of
# the root and web/ dependency trees so its Chromium download is never an
# implicit cost of an unrelated install.

.PHONY: capture-scene test-scene-capture

capture-scene: install-scene-capture-browser
	@test -n "$(RECIPE)" || (echo "Usage: make capture-scene RECIPE=path/to/recipe.json [ARGS='--overwrite']"; exit 1)
	@case "$(RECIPE)" in \
		/*) recipe="$(RECIPE)" ;; \
		*) recipe="$(CURDIR)/$(RECIPE)" ;; \
	esac; \
	cd $(SCENE_CAPTURE_DIR) && node cli.mjs "$$recipe" $(ARGS)

# Pure recipe/geometry logic, no Playwright import: safe to run without the
# Chromium download, and included in the aggregate `test` target below.
test-scene-capture: install-scene-capture
	@echo "Running scene-capture tool tests..."
	@cd $(SCENE_CAPTURE_DIR) && node --test "test/*.test.mjs"

# =============================================================================
# UTILITIES
# =============================================================================

.PHONY: version-exact version-bump log-go-tail log-go-cat log-go-tail-all git-fs git-files

version-exact:
	@if [ -z "$(VER)" ]; then \
		echo "Usage: make version-exact VER=<version> [TARGETS='<targets>']"; \
		echo ""; \
		echo "Example: make version-exact VER=0.4.0-pre2"; \
		echo "         make version-exact VER=0.5.0 TARGETS='--makefile --mac'"; \
		echo ""; \
		echo "When TARGETS is omitted, set-version.sh defaults to --all."; \
		echo ""; \
		./scripts/set-version.sh; \
		exit 1; \
	fi
	@./scripts/set-version.sh $(VER) $(TARGETS)

version-bump:
	@./scripts/version-bump.sh

log-go-tail:
	@# Tail the most recent velocity log; auto-switches when the server restarts
	@if ! ls logs/velocity-[0-9]*.log >/dev/null 2>&1; then \
		echo "No logs found in logs/ (try: make dev-go)"; exit 1; \
	fi; \
	trap 'kill $$tailpid 2>/dev/null; exit 0' INT TERM; \
	prev=""; \
	while true; do \
		latest=$$(ls -1t logs/velocity-[0-9]*.log 2>/dev/null | head -n1); \
		if [ "$$latest" != "$$prev" ] && [ -n "$$latest" ]; then \
			if [ -n "$$prev" ]; then \
				kill $$tailpid 2>/dev/null; wait $$tailpid 2>/dev/null; \
				echo ""; echo "--- New log detected, switching ---"; echo ""; \
			fi; \
			echo "==> $$latest"; \
			tail -n 50 -f "$$latest" & tailpid=$$!; \
			prev="$$latest"; \
		fi; \
		sleep 2; \
	done

log-go-cat:
	@# Cat the entire most recent velocity log file (can be piped to grep, etc.)
	@if [ -d logs ] && [ $$(ls -1 logs/velocity-[0-9]*.log 2>/dev/null | wc -l) -gt 0 ]; then \
		latest=$$(ls -1t logs/velocity-[0-9]*.log 2>/dev/null | head -n1); \
		cat "$$latest"; \
	else \
		echo "No logs found in logs/ (try: make dev-go)"; exit 1; \
	fi

log-go-tail-all:
	@# Tail the most recent standard and debug velocity logs; auto-switches on restart
	@if ! ls logs/velocity-[0-9]*.log >/dev/null 2>&1; then \
		echo "No logs found in logs/ (try: make dev-go)"; exit 1; \
	fi; \
	trap 'kill $$mainpid $$debugpid 2>/dev/null; exit 0' INT TERM; \
	prev_main=""; prev_debug=""; mainpid=""; debugpid=""; \
	while true; do \
		main=$$(ls -1t logs/velocity-[0-9]*.log 2>/dev/null | head -n1); \
		debug=$$(ls -1t logs/velocity-debug-*.log 2>/dev/null | head -n1); \
		if [ "$$main" != "$$prev_main" ] && [ -n "$$main" ]; then \
			[ -n "$$mainpid" ] && { kill $$mainpid 2>/dev/null; wait $$mainpid 2>/dev/null; echo "--- New main log detected ---"; }; \
			echo "==> $$main"; \
			tail -n 50 -f "$$main" & mainpid=$$!; \
			prev_main="$$main"; \
		fi; \
		if [ "$$debug" != "$$prev_debug" ] && [ -n "$$debug" ]; then \
			[ -n "$$debugpid" ] && { kill $$debugpid 2>/dev/null; wait $$debugpid 2>/dev/null; echo "--- New debug log detected ---"; }; \
			echo "==> $$debug"; \
			tail -n 50 -f "$$debug" & debugpid=$$!; \
			prev_debug="$$debug"; \
		fi; \
		sleep 2; \
	done

# Free internal-disk space: pick folders (agent worktrees, /private/tmp, scratch) in a curses
# list, copy each to lidar and/or the NAS with SHA-256 verification, then remove the original.
# Destinations default to dated folders; set DATA_LOGISTICS_LIDAR / _NAS / _ROOTS in local.mk.
# See docs/platform/operations/data-logistics.md.
DATA_LOGISTICS = DATA_LOGISTICS_LIDAR="$(DATA_LOGISTICS_LIDAR)" DATA_LOGISTICS_NAS="$(DATA_LOGISTICS_NAS)" \
	DATA_LOGISTICS_ROOTS="$(DATA_LOGISTICS_ROOTS)" /usr/bin/python3 -I tools/data-logistics/data_logistics.py
.PHONY: data-logistics data-logistics-scan
data-logistics:
	@$(DATA_LOGISTICS) pick $(ARGS)

data-logistics-scan:
	@$(DATA_LOGISTICS) scan $(ARGS)

# Agent worktrees of the main checkout (resolved through git, so it works from any worktree).
# Merged, clean worktrees: press x (seconds); unsaved work: w; ignored data you need: l.
DATA_LOGISTICS_WORKTREES ?= $(dir $(shell git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)).claude/worktrees
.PHONY: data-logistics-worktrees data-logistics-worktrees-dry
data-logistics-worktrees:
	@$(DATA_LOGISTICS) pick --root "$(DATA_LOGISTICS_WORKTREES)" --min-mb 500 $(ARGS)

data-logistics-worktrees-dry:
	@$(DATA_LOGISTICS) pick --root "$(DATA_LOGISTICS_WORKTREES)" --min-mb 500 --dry-run $(ARGS)

# Opt-in checks. Supply a peak estimate, including temporary and linked output.
AGENT_INTERNAL_FLOOR ?= 48
AGENT_LIDAR_FLOOR ?= 128
AGENT_MAX_LINKED ?= 8
AGENT_MAX_LINKED_GIB ?= 16
.PHONY: agent-storage-check
agent-storage-check:
	@/usr/bin/python3 -I tools/data-logistics/preflight.py \
		--internal-floor "$(AGENT_INTERNAL_FLOOR)" --lidar-floor "$(AGENT_LIDAR_FLOOR)" \
		--max-linked "$(AGENT_MAX_LINKED)" --max-linked-gib "$(AGENT_MAX_LINKED_GIB)" $(ARGS)

.PHONY: data-logistics-growth
data-logistics-growth:
	@DATA_LOGISTICS_ROOTS="$(DATA_LOGISTICS_ROOTS)" /usr/bin/python3 -I tools/data-logistics/growth.py watch $(ARGS)

git-fs:
	@git fetch origin main >/dev/null 2>&1 || true; \
	git diff --name-only --diff-filter=ACMRTUXB origin/main...HEAD -- "$(or $(DIR),.)" | sort -u

git-files:
	@git fetch origin main >/dev/null 2>&1 || true; \
	git diff --name-only origin/main...HEAD

# =============================================================================
# DATA VISUALIZATION
# =============================================================================

.PHONY: plot-noise-sweep plot-multisweep plot-noise-buckets profile-macos-lidar run-pcap-stats run-pcap-stats-10s

# Noise sweep line plot (neighbour=1, closeness=2.5 by default)
plot-noise-sweep:
	@[ -z "$(FILE)" ] && echo "Usage: make plot-noise-sweep FILE=data.csv [OUT=plot.png]" && exit 1 || true
	@[ ! -f "$(FILE)" ] && echo "File not found: $(FILE)" && exit 1 || true
	$(VENV_PYTHON) data/explore/multisweep-graph/plot_noise_sweep.py --file "$(FILE)" \
		--out "$${OUT:-noise-sweep.png}" --neighbour $${NEIGHBOUR:-1} --closeness $${CLOSENESS:-2.5}

# Multi-sweep grid (neighbour=1 by default)
plot-multisweep:
	@[ -z "$(FILE)" ] && echo "Usage: make plot-multisweep FILE=data.csv [OUT=plot.png]" && exit 1 || true
	@[ ! -f "$(FILE)" ] && echo "File not found: $(FILE)" && exit 1 || true
	$(VENV_PYTHON) data/explore/multisweep-graph/plot_multisweep.py --file "$(FILE)" \
		--out "$${OUT:-multisweep.png}" --neighbour $${NEIGHBOUR:-1}

# Per-noise bar charts (neighbour=1, closeness=2.5 by default)
plot-noise-buckets:
	@[ -z "$(FILE)" ] && echo "Usage: make plot-noise-buckets FILE=data.csv [OUT_DIR=plots/]" && exit 1 || true
	@[ ! -f "$(FILE)" ] && echo "File not found: $(FILE)" && exit 1 || true
	$(VENV_PYTHON) data/explore/multisweep-graph/plot_noise_buckets.py --file "$(FILE)" \
		--out-dir "$${OUT_DIR:-noise-plots}" --neighbour $${NEIGHBOUR:-1} --closeness $${CLOSENESS:-2.5}

# macOS process profiling at fixed cadence:
# 1) Poll idle metrics for IDLE seconds.
# 2) Trigger PCAP replay via API.
# 3) Continue polling until replay completes.
# Usage:
#   make profile-macos-lidar PCAP=/abs/path/file.pcapng [INTERVAL=5] [IDLE=120] [SENSOR=hesai-pandar40p] [BASE_URL=http://127.0.0.1:8080]
profile-macos-lidar:
	@[ -z "$(PCAP)" ] && echo "Usage: make profile-macos-lidar PCAP=/abs/path/file.pcapng [INTERVAL=5] [IDLE=120] [SENSOR=hesai-pandar40p] [BASE_URL=http://127.0.0.1:8080]" && exit 1 || true
	@[ ! -f "$(PCAP)" ] && echo "PCAP file not found: $(PCAP)" && exit 1 || true
	@./scripts/perf/macos_profile_lidar.sh \
		--pcap "$(PCAP)" \
		--interval $${INTERVAL:-5} \
		--idle-seconds $${IDLE:-120} \
		--sensor $${SENSOR:-hesai-pandar40p} \
		--base-url $${BASE_URL:-http://127.0.0.1:8080}

# PCAP capture statistics — packet continuity, rotation timing and receipt jitter
# Accepts a single file or a directory (recursively finds .pcap/.pcapng)
# Usage:
#   make run-pcap-stats PCAP=capture.pcap
#   make run-pcap-stats PCAP=./data/captures/
run-pcap-stats:
	@if [ -z "$(PCAP)" ]; then \
		echo "Usage: make run-pcap-stats PCAP=<file-or-directory>"; \
		echo ""; \
		echo "  PCAP  Path to a .pcap/.pcapng file or a directory."; \
		echo "        If a directory, recursively finds all .pcap/.pcapng files."; \
		exit 1; \
	fi
	@if [ -d "$(PCAP)" ]; then \
		files=$$(find "$(PCAP)" -type f \( -name '*.pcap' -o -name '*.pcapng' \) ! -name '._*' | sort); \
		if [ -z "$$files" ]; then \
			echo "No .pcap/.pcapng files found in $(PCAP)"; \
			exit 1; \
		fi; \
		count=$$(echo "$$files" | wc -l | tr -d ' '); \
		echo "Found $$count PCAP file(s) in $(PCAP)"; \
		for f in $$files; do \
			go run -tags=pcap ./cmd/tools/pcap-analyse -pcap "$$f" -stats || true; \
		done; \
	elif [ -f "$(PCAP)" ]; then \
		go run -tags=pcap ./cmd/tools/pcap-analyse -pcap "$(PCAP)" -stats; \
	else \
		echo "Error: $(PCAP) not found"; \
		exit 1; \
	fi

# PCAP per-10s frame rate — grep-friendly one-line-per-bucket output
# Usage:
#   make run-pcap-stats-10s PCAP=capture.pcap
#   make run-pcap-stats-10s PCAP=./data/captures/
run-pcap-stats-10s:
	@if [ -z "$(PCAP)" ]; then \
		echo "Usage: make run-pcap-stats-10s PCAP=<file-or-directory>"; \
		echo ""; \
		echo "  PCAP  Path to a .pcap/.pcapng file or a directory."; \
		echo "        If a directory, recursively finds all .pcap/.pcapng files."; \
		exit 1; \
	fi
	@if [ -d "$(PCAP)" ]; then \
		files=$$(find "$(PCAP)" -type f \( -name '*.pcap' -o -name '*.pcapng' \) ! -name '._*' | sort); \
		if [ -z "$$files" ]; then \
			echo "No .pcap/.pcapng files found in $(PCAP)"; \
			exit 1; \
		fi; \
		count=$$(echo "$$files" | wc -l | tr -d ' '); \
		echo "Found $$count PCAP file(s) in $(PCAP)"; \
		for f in $$files; do \
			go run -tags=pcap ./cmd/tools/pcap-analyse -pcap "$$f" -stats-10s || true; \
		done; \
	elif [ -f "$(PCAP)" ]; then \
		go run -tags=pcap ./cmd/tools/pcap-analyse -pcap "$(PCAP)" -stats-10s; \
	else \
		echo "Error: $(PCAP) not found"; \
		exit 1; \
	fi

# =============================================================================
# API SHORTCUTS (LiDAR HTTP API)
# =============================================================================

.PHONY: api-grid-status api-grid-reset api-grid-heatmap \
        api-snapshot api-snapshots \
        api-acceptance api-acceptance-reset \
        api-params api-params-set \
        api-persist api-export-snapshot api-export-next-frame \
        api-status api-start-pcap api-stop-pcap api-switch-data-source

# Grid endpoints
api-grid-status:
	@./scripts/api/lidar/get_grid_status.sh $(SENSOR)

api-grid-reset:
	@./scripts/api/lidar/reset_grid.sh $(SENSOR)

api-grid-heatmap:
	@./scripts/api/lidar/get_grid_heatmap.sh $(SENSOR) $(AZIMUTH) $(THRESHOLD)

# Snapshot endpoints
api-snapshot:
	@./scripts/api/lidar/get_snapshot.sh $(SENSOR)

api-snapshots:
	@./scripts/api/lidar/get_snapshots.sh $(SENSOR)

# Acceptance endpoints
api-acceptance:
	@./scripts/api/lidar/get_acceptance.sh $(SENSOR)

api-acceptance-reset:
	@./scripts/api/lidar/reset_acceptance.sh $(SENSOR)

# Parameter endpoints
api-params:
	@./scripts/api/lidar/get_params.sh $(SENSOR)

api-params-set:
	@[ -z "$(PARAMS)" ] && echo "Usage: make api-params-set SENSOR=sensor-id PARAMS='{\"noise_relative\": 0.15}'" && exit 1 || true
	@./scripts/api/lidar/set_params.sh $(SENSOR) '$(PARAMS)'

# Persistence and export endpoints
api-persist:
	@./scripts/api/lidar/trigger_persist.sh $(SENSOR)

api-export-snapshot:
	@./scripts/api/lidar/export_snapshot.sh $(SENSOR) $(SNAPSHOT_ID) $(OUT)

api-export-next-frame:
	@./scripts/api/lidar/export_next_frame.sh $(SENSOR) $(OUT)

# Status & data source endpoints
api-status:
	@./scripts/api/lidar/get_status.sh $(BASE_URL)

# PCAP replay
api-start-pcap:
	@[ -z "$(PCAP)" ] && echo "Usage: make api-start-pcap PCAP=file.pcap [BASE_URL=http://127.0.0.1:8080]" && exit 1 || true
	@[ ! -f "$(PCAP)" ] && echo "PCAP file not found: $(PCAP)" && exit 1 || true
	@./scripts/api/lidar/start_pcap.sh "$(PCAP)" $(SENSOR) $(BASE_URL)

api-stop-pcap:
	@./scripts/api/lidar/stop_pcap.sh $(SENSOR) $(BASE_URL)

api-switch-data-source:
	@[ -z "$(SOURCE)" ] && echo "Usage: make api-switch-data-source SOURCE={live|pcap} [PCAP=file.pcap] [SENSOR=hesai-pandar40p] [BASE_URL=http://127.0.0.1:8080]" && exit 1 || true
	@if [ "$(SOURCE)" = "pcap" ]; then \
		[ -z "$(PCAP)" ] && echo "PCAP file required when SOURCE=pcap" && exit 1 || true; \
		[ ! -f "$(PCAP)" ] && echo "PCAP file not found: $(PCAP)" && exit 1 || true; \
		./scripts/api/lidar/switch_data_source.sh $(SOURCE) "$(PCAP)" $(SENSOR) $(BASE_URL); \
	else \
		./scripts/api/lidar/switch_data_source.sh $(SOURCE) $(SENSOR) $(BASE_URL); \
	fi

PCL_FRAME_EXPORT_BIN ?= /tmp/pcl-frame-export

.PHONY: build-pcl-frame-export
build-pcl-frame-export: ## Build the offline one-frame PCL compatibility exporter
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(PCL_FRAME_EXPORT_BIN)" ./cmd/tools/pcl-frame-export

# Route SLAM spike (docs/plans/lidar-route-slam-minimum-plan.md). Outputs are
# raw evidence and location history: write them outside the checkout.
LIDAR_MOTION_EXPORT_BIN ?= /tmp/lidar-motion-export
LIDAR_EGO_TRACK_BIN ?= /tmp/lidar-ego-track

.PHONY: build-lidar-motion-export
build-lidar-motion-export: ## Build the motion-segment LAS exporter (route SLAM S0)
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(LIDAR_MOTION_EXPORT_BIN)" ./cmd/tools/lidar-motion-export

.PHONY: build-lidar-ego-track
build-lidar-ego-track: ## Build the ego-track kinematics tool (speed, jerk, jitter from a trajectory)
	go build -ldflags "$(LDFLAGS)" -o "$(LIDAR_EGO_TRACK_BIN)" ./cmd/tools/lidar-ego-track

# Offline harness builds are cached by commit outside the checkout.
EXPERIMENT_TOOLS_DIR ?= $(CURDIR)/.tmp/experiment-tools

.PHONY: build-lidar-pillars
build-lidar-pillars: ## Build the offline PointPillars comparison driver
	@mkdir -p "$(EXPERIMENT_TOOLS_DIR)"
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/lidar-pillars" ./cmd/tools/lidar-pillars
.PHONY: build-following-review
build-following-review: ## Build the stamped operator following-review preparer
	@mkdir -p "$(EXPERIMENT_TOOLS_DIR)"
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/following-review-prepare" ./cmd/tools/following-review-prepare

.PHONY: build-radar-lidar-survey
build-radar-lidar-survey: ## Build the offline radar/LiDAR survey importer
	@mkdir -p "$(EXPERIMENT_TOOLS_DIR)"
	go build -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/radar-lidar-survey" ./cmd/tools/radar-lidar-survey

.PHONY: build-experiment-tools check-harness-notes
build-experiment-tools: ## Build stamped offline experiment executors (requires libpcap)
	@./scripts/ensure-web-stub.sh
	@./scripts/ensure-docs-stub.sh
	@mkdir -p "$(EXPERIMENT_TOOLS_DIR)"
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/lidar-state-estimation-baseline" ./cmd/tools/lidar-state-estimation-baseline
	go build -tags=pcap -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/lidar-box-eval" ./cmd/tools/lidar-box-eval
	go build -ldflags "$(LDFLAGS)" -o "$(EXPERIMENT_TOOLS_DIR)/lidar-ground-truth-eval" ./cmd/tools/lidar-ground-truth-eval

check-harness-notes: ## Check bounded experiment run notes
	@go run ./cmd/tools/experiments check-notes $(HARNESS_NOTE_FLAGS)

.PHONY: check-harness-pr
check-harness-pr: ## Guard experiment notes against HARNESS_BASE (local or CI)
	@python3 scripts/check-harness-pr.py

.PHONY: test-worker-hygiene
test-worker-hygiene: ## Test worker archival and cleanup guards without live mounts
	@python3 -m unittest discover -s scripts -p test_worker_hygiene.py
