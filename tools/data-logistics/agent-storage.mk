# Load once, either through the session bootstrap or at the end of local.mk.
ifndef vr_storage_loaded
vr_storage_loaded := yes
vr_storage_dir := $(dir $(lastword $(MAKEFILE_LIST)))
vr_storage_quote = '$(subst ','"'"',$(1))'

# Reuse the account's warm dependency stores. Keep mutable Xcode products in
# separate checkout and target directories, even when no build is requested.
ifneq ($(wildcard /System/Library/CoreServices/SystemVersion.plist),)
export GOCACHE := $(HOME)/Library/Caches/go-build
export GOMODCACHE := $(HOME)/go/pkg/mod
export PNPM_CONFIG_STORE_DIR := $(HOME)/Library/pnpm/store
export PIP_CACHE_DIR := $(HOME)/Library/Caches/pip
vr_storage_cache := $(HOME)/.cache/velocity-report/agent-build
vr_storage_key := $(shell printf '%s' $(call vr_storage_quote,$(CURDIR)) | /usr/bin/shasum -a 256 | cut -c 1-20)
ifeq ($(strip $(vr_storage_key)),)
$(error Cannot identify the native build directory)
endif
vr_storage_native := $(vr_storage_cache)/native/$(vr_storage_key)
VISUALISER_BUILD_DIR ?= $(vr_storage_native)/visualiser
MAC_TEST_DERIVED_DATA ?= $(vr_storage_native)/mac-tests
IOS_BUILD_DIR ?= $(vr_storage_native)/capture
IOS_PERCEPTION_BUILD_DIR ?= $(vr_storage_native)/perception
endif

# Check explicit goals at parse time, before scheduling parallel prerequisites.
vr_storage_build := build-% test test-go test-go-shard test-go-cov% test-mac% test-ios% \
    test-velocity-% test-radar-% test-perf% test-web% test-docs-offline% test-public-html \
    test-python-cov coverage perf-baseline% release-mac release-build-% archive-ios \
    testflight-ios install-web install-public-html install-docs-offline install-scene-capture% \
    install-transcribe install-python run-mac dev-mac dmg-mac% run-pcap-split
vr_storage_write := dev-go-lidar dev-go-lidar-trace dev-go-lidar-both scene-assets scene-variants
# These launchers daemonise the actual writer or delegate replay to an
# already-running server. Neither process group can be paused by the guard.
# Reject them before any admission work or parallel prerequisites. The root
# Makefile also enforces this on fresh checkouts without the installed profile.
ifeq ($(VR_STORAGE_MANAGED),1)
ifneq ($(filter dev-go $(vr_storage_write),$(MAKECMDGOALS)),)
$(error Storage hold. Managed launcher cannot supervise the evidence writer for $(filter dev-go $(vr_storage_write),$(MAKECMDGOALS)))
endif
endif
vr_storage_goals := $(filter $(vr_storage_build) $(vr_storage_write),$(MAKECMDGOALS))
ifneq ($(strip $(vr_storage_goals)),)
ifneq ($(and $(vr_storage_cache),$(wildcard $(vr_storage_cache)/tmp/.)),)
export GOTMPDIR := $(vr_storage_cache)/tmp
endif
AGENT_INTERNAL_FLOOR ?= 48
AGENT_LIDAR_FLOOR ?= 128
AGENT_MAX_LINKED ?= 8
AGENT_MAX_LINKED_GIB ?= 16
AGENT_INTERNAL_GIB ?= 12
AGENT_LINKED_GIB ?= 2
vr_storage_args = --internal-floor $(call vr_storage_quote,$(AGENT_INTERNAL_FLOOR)) \
    --internal-gib $(call vr_storage_quote,$(AGENT_INTERNAL_GIB)) \
    --max-linked $(call vr_storage_quote,$(AGENT_MAX_LINKED)) \
    --max-linked-gib $(call vr_storage_quote,$(AGENT_MAX_LINKED_GIB))
ifeq ($(wildcard .git/HEAD),)
vr_storage_args += --linked-gib $(call vr_storage_quote,$(AGENT_LINKED_GIB))
endif
ifneq ($(filter $(vr_storage_write),$(MAKECMDGOALS)),)
# Unmanaged evidence targets keep their admission-only checks.
# Require a per-job estimate. Read the four directory overrides from local.mk
# before this include, or fall back to the same paths as the root Makefile.
vr_storage_base := $(or $(LIDAR_DATA_DIR),../sensor_data/lidar)
vr_storage_args += --lidar-uuid $(call vr_storage_quote,$(VR_LIDAR_UUID)) \
    --lidar-floor $(call vr_storage_quote,$(AGENT_LIDAR_FLOOR)) \
    --lidar-gib $(call vr_storage_quote,$(AGENT_LIDAR_GIB)) \
    --lidar-output $(call vr_storage_quote,$(or $(LIDAR_VRLOG_DIR),$(vr_storage_base)/vrlog)) \
    --lidar-output $(call vr_storage_quote,$(or $(LIDAR_PLOTS_DIR),$(vr_storage_base)/plots)) \
    --lidar-output $(call vr_storage_quote,$(or $(LIDAR_ANNOTATION_DIR),$(vr_storage_base)/annotation-packs))
ifneq ($(filter scene-variants,$(MAKECMDGOALS)),)
vr_storage_args += --lidar-output $(call vr_storage_quote,$(or $(SCENE_VARIANTS_DIR),$(vr_storage_base)/scene-variants))
endif
endif
vr_storage_result := $(shell /usr/bin/python3 -I $(call vr_storage_quote,$(vr_storage_dir)preflight.py) $(vr_storage_args) 1>&2 && printf PASS)
ifneq ($(vr_storage_result),PASS)
$(error Storage hold before $(vr_storage_goals). Check capacity and peak estimates)
endif
endif
endif
