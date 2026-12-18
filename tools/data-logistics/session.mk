# Install in the private common Git directory under agent-storage/. This
# bootstrap can be in MAKEFILES for the whole user session. Apply the profile
# only at the root of the owning checkout or one of its linked worktrees.
vr_session_dir := $(dir $(lastword $(MAKEFILE_LIST)))
vr_session_common := $(abspath $(vr_session_dir)/..)
ifeq ($(CURDIR)/.git,$(vr_session_common))
include $(vr_session_dir)profile.mk
else ifeq ($(wildcard .git/HEAD),)
ifneq ($(wildcard .git),)
ifeq ($(shell test -f .git && grep -Fq 'gitdir: $(vr_session_common)/worktrees/' .git && printf yes),yes)
include $(vr_session_dir)profile.mk
endif
endif
endif
