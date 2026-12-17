# Optional local.mk include. Keep preflight.py next to this file.
# Check explicit goals at parse time, before Make can schedule parallel prerequisites.
vr_storage_dir := $(dir $(lastword $(MAKEFILE_LIST)))
vr_storage_build := build-mac test-mac test-mac-cov build-ios test-ios build-ios-perception \
    build-radar-local build-velocity build-velocity-% build-image build-web build-public-html \
    build-docs-offline test test-go test-go-cov test-go-cov-pcap test-perf-all perf-baseline-all \
    build-experiment-tools release-mac
vr_storage_write := dev-go-lidar dev-go-lidar-trace dev-go-lidar-both scene-assets scene-variants
vr_storage_goals := $(filter $(vr_storage_build) $(vr_storage_write),$(MAKECMDGOALS))
ifneq ($(strip $(vr_storage_goals)),)
AGENT_INTERNAL_FLOOR ?= 48
AGENT_LIDAR_FLOOR ?= 128
AGENT_MAX_LINKED ?= 8
AGENT_MAX_LINKED_GIB ?= 16
AGENT_INTERNAL_GIB ?= 12
AGENT_LINKED_GIB ?= 2
vr_storage_quote = '$(subst ','"'"',$(1))'
vr_storage_args = --internal-floor $(call vr_storage_quote,$(AGENT_INTERNAL_FLOOR)) \
    --internal-gib $(call vr_storage_quote,$(AGENT_INTERNAL_GIB)) \
    --max-linked $(call vr_storage_quote,$(AGENT_MAX_LINKED)) \
    --max-linked-gib $(call vr_storage_quote,$(AGENT_MAX_LINKED_GIB))
ifeq ($(wildcard .git/HEAD),)
vr_storage_args += --linked-gib $(call vr_storage_quote,$(AGENT_LINKED_GIB))
endif
ifneq ($(filter $(vr_storage_write),$(MAKECMDGOALS)),)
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
