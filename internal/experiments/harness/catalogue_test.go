package harness

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/experiments"
	"github.com/banshee-data/velocity.report/internal/lidar/eligibility"
)

func TestPortableCatalogueBindings(t *testing.T) {
	root := "../../.."
	cat, err := loadCatalogue(root)
	if err != nil {
		t.Fatal(err)
	}
	m, err := eligibility.LoadManifest(filepath.Join(root, "config/cohorts/cohort-manifest.json"))
	if err != nil {
		t.Fatal(err)
	}
	var first struct {
		Cases []struct {
			ID string `json:"id"`
		} `json:"cases"`
	}
	if err := readJSON(filepath.Join(root, "data/experiments/corpora/first-segment-corpus.json"), &first); err != nil {
		t.Fatal(err)
	}
	if len(first.Cases) != 23 || len(cat.Captures) != 24 {
		t.Fatal("expected 23 D2 cases and Kirk0")
	}
	var ids []string
	for i, c := range cat.Captures {
		a := m.Capture(c.SHA256, c.Filename)
		if a.CaptureID != c.CaptureID || a.Conflict != "" {
			t.Fatalf("cohort identity mismatch: %+v", c)
		}
		if i < 23 {
			if c.Corpus != "d2-first-segment" || c.CaseID != first.Cases[i].ID || a.SiteID != c.CaseID || c.CaseID == "embarcadero-folsom" {
				t.Fatalf("wrong D2 selection: %+v", c)
			}
			ids = append(ids, c.CaseID)
		} else if c.Corpus != "kirk-labelled" || c.CaseID != "kirk0" || c.CaptureID != "kirk0" {
			t.Fatalf("wrong Kirk selection: %+v", c)
		}
		if c.CaseID == "ashbury-downey" && c.CaptureID != "ashbury-downey-full-20260901" {
			t.Fatal("Ashbury link stub must never be selected")
		}
	}
	for _, name := range []string{"arrow-worker.example.json", "hydra.captures.json"} {
		h, err := readProfile(filepath.Join(root, "deploy/harness", name))
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range cat.Captures {
			v, err := c.resolve(root, h)
			if err != nil {
				t.Fatal(err)
			}
			sub := "s2"
			if c.CaseID == "kirk0" || c.CaseID == "ashbury-downey" && h.Worker == "arrow-worker" {
				sub = ""
			}
			if v.path != filepath.Join(h.CaptureRoot, sub, c.Filename) {
				t.Fatalf("wrong path: %s", v.path)
			}
		}
	}
	set, err := experiments.Load(root)
	if err != nil {
		t.Fatal(err)
	}
	if got := set.Get("l5id0011").CaseIDs(); !slices.Equal(got, ids) {
		t.Fatalf("unresolved D2 cases: %v", got)
	}
}

func TestCaptureWaitDoesNotBuildOrUseAttempt(t *testing.T) {
	o, _ := fixture(t)
	original := o.buildTools
	o.buildTools = func(context.Context, string, string, string) (string, string, error) {
		t.Fatal("built before preflight")
		return "", "", nil
	}
	for _, tc := range []struct{ body, want string }{
		{"XSym\n0017\nlink stub", "SMB link stub"},
		{strings.Repeat("a", len(testPCAP)), "invalid PCAPNG"},
		{testPCAP + "!", "bytes"},
		{testPCAP[:20] + "x" + testPCAP[21:], "SHA-256 mismatch"},
	} {
		put(t, o.Host.CaptureRoot, "kirk0.pcapng", tc.body)
		status, err := Tick(context.Background(), o)
		if err != nil || !strings.Contains(status.Skipped["host0001"], tc.want) {
			t.Fatalf("%+v %v", status, err)
		}
		run := activeRun(t, o)
		records, err := ledgerFor(o, run).Records(run.Slug)
		if err != nil || run.State != "capture wait" || len(records) != 0 || len(run.Sources) != 0 {
			t.Fatalf("invalid input consumed an attempt or was pinned: %+v %v", run, err)
		}
	}
	put(t, o.Host.CaptureRoot, "kirk0.pcapng", testPCAP)
	o.buildTools = original
	if _, err := Tick(context.Background(), o); err != nil || activeRun(t, o).State != "complete" {
		t.Fatalf("failed recovery: %v", err)
	}
}

func TestCaptureReceiptsAcrossHosts(t *testing.T) {
	o, _ := fixture(t)
	h := o.Host
	h.CaptureSubdir = "s2"
	c := h.Corpora["kirk0"]
	c.CaseSubdirs = map[string]string{"kirk0": "."}
	h.Corpora["kirk0"] = c
	put(t, h.CaptureRoot, "s2/kirk0.pcapng", "XSym link stub")
	dir := t.TempDir()
	profile, receipt := filepath.Join(dir, "host.json"), filepath.Join(dir, "receipt.json")
	save := func(path string, x any) {
		t.Helper()
		if err := atomicJSON(path, x); err != nil {
			t.Fatal(err)
		}
	}
	save(profile, h)
	first, err := VerifyCaptures(o.Root, profile, "")
	if err != nil {
		t.Fatal(err)
	}
	save(receipt, first)
	if _, err := VerifyCaptures(o.Root, profile, receipt); err == nil {
		t.Fatal("accepted own receipt")
	}
	h.Worker = "hydra"
	h.CaptureRoot = t.TempDir()
	delete(c.CaseSubdirs, "kirk0")
	put(t, h.CaptureRoot, "s2/kirk0.pcapng", testPCAP)
	save(profile, h)
	if _, err := VerifyCaptures(o.Root, profile, receipt); err != nil {
		t.Fatal(err)
	}
	first.Catalogue.Captures[0].Bytes++
	save(receipt, first)
	if _, err := VerifyCaptures(o.Root, profile, receipt); err == nil {
		t.Fatal("accepted different catalogue")
	}
	c.CaseSubdirs["kirk0"] = "../other"
	save(profile, h)
	if _, err := readProfile(profile); err == nil {
		t.Fatal("accepted escaping subdirectory")
	}
}

func TestCatalogueRejectsEscapingLink(t *testing.T) {
	o, _ := fixture(t)
	outside := o.Host.CaptureRoot
	o.Host.CaptureRoot = t.TempDir()
	if err := os.Symlink(filepath.Join(outside, "kirk0.pcapng"), filepath.Join(o.Host.CaptureRoot, "kirk0.pcapng")); err != nil {
		t.Fatal(err)
	}
	cat, err := loadCatalogue(o.Root)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = cat.check(o.Root, o.Host, "kirk0", "kirk0"); err == nil {
		t.Fatal("followed escaping symlink")
	}
}

func TestBaselineUsesCaseOverride(t *testing.T) {
	o, bin := fixture(t)
	o.Host.CaptureSubdir = "s2"
	c := o.Host.Corpora["kirk0"]
	c.CaseSubdirs = map[string]string{"kirk0": "."}
	o.Host.Corpora["kirk0"] = c
	put(t, o.Host.CaptureRoot, "s2/kirk0.pcapng", "XSym link stub")
	put(t, bin, "lidar-state-estimation-baseline", `#!/bin/sh
while [ "$#" -gt 0 ]; do
 case "$1" in
 -out) shift; out="$1";;
 -pcap-root) shift; root="$1";;
 -pcap-subdir) shift; subdir="$1";;
 esac
 shift
done
[ "$subdir" = . ] && [ -r "$root/$subdir/kirk0.pcapng" ] || exit 42
mkdir -p "$out"
printf '%s\n' '{"cases":[{"first_run_frames":10,"duration_seconds":1}]}' > "$out/phase0-summary.json"
`)
	if _, err := Tick(context.Background(), o); err != nil {
		t.Fatal(err)
	}
	r := activeRun(t, o)
	if r.State != "complete" || r.Sources[filepath.Join(o.Host.CaptureRoot, "kirk0.pcapng")] != digest([]byte(testPCAP)) {
		t.Fatalf("wrong capture: %+v", r)
	}
}

func TestRejectCountOnlyReplay(t *testing.T) {
	o, _ := fixture(t)
	path := "data/experiments/host/host0001.md"
	raw, err := os.ReadFile(filepath.Join(o.Root, path))
	if err != nil {
		t.Fatal(err)
	}
	put(t, o.Root, path, strings.Replace(string(raw), ", sites: [kirk0]", "", 1))
	gitTest(t, o.Root, "add", path)
	gitTest(t, o.Root, "commit", "-m", "unresolved case")
	o.DryRun = true
	st, err := Tick(context.Background(), o)
	if err != nil || !strings.Contains(st.Skipped["host0001"], "explicit case sites") {
		t.Fatalf("unexpected selection: %+v %v", st, err)
	}
}
