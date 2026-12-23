package scene

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	sceneexport "github.com/banshee-data/velocity.report/internal/scene"
)

func readStudy(t *testing.T) passageStudy {
	t.Helper()
	name := "study"
	if os.Getenv("PASSAGE_FACE") == "1" {
		name = "face"
	}
	if os.Getenv("PASSAGE_PARTIAL") == "1" {
		name = "partial"
	}
	if os.Getenv("PASSAGE_DELAYED") == "1" {
		name = "delayed"
	}
	if os.Getenv("PASSAGE_SURFACE") == "1" {
		name = "surface"
	}
	study, err := loadPassageStudy("../../../config/experiments/passage/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	return study
}

func TestDelayedManifest(t *testing.T) {
	t.Setenv("PASSAGE_SURFACE", "")
	t.Setenv("PASSAGE_PARTIAL", "1")
	t.Setenv("PASSAGE_DELAYED", "")
	a := readStudy(t)
	t.Setenv("PASSAGE_DELAYED", "1")
	b := readStudy(t)
	for _, wait := range []int{0, 3} {
		bad := b
		bad.Delayed = &l5tracks.DelayPolicy{MaxWait: wait}
		path := filepath.Join(t.TempDir(), "bad.json")
		data, err := json.Marshal(bad)
		if err != nil || os.WriteFile(path, data, 0600) != nil {
			t.Fatal("write invalid policy fixture")
		}
		if _, err := loadPassageStudy(path); err == nil || err.Error() != "invalid delayed visibility policy" {
			t.Fatalf("accepted invalid wait or wrong failure: %v", err)
		}
	}
	if b.Delayed == nil || b.Delayed.MaxWait != 2 || !slices.Equal(a.Sites, b.Sites) || !slices.Equal(append(a.Arms, "delayed"), b.Arms) {
		t.Fatal("delayed inputs or arms changed")
	}
	b.Delayed = nil
	if !reflect.DeepEqual(a.TurnPolicy, b.TurnPolicy) {
		t.Fatal("delayed arm changed earlier thresholds")
	}
}

func TestFaceManifest(t *testing.T) {
	t.Setenv("PASSAGE_SURFACE", "")
	t.Setenv("PASSAGE_DELAYED", "")
	t.Setenv("PASSAGE_PARTIAL", "")
	t.Setenv("PASSAGE_FACE", "")
	original := readStudy(t)
	t.Setenv("PASSAGE_FACE", "1")
	face := readStudy(t)
	if face.Face == nil || original.Face != nil || !slices.Equal(face.Sites, original.Sites) {
		t.Fatal("face study must reuse the same inputs")
	}
	face.Face = nil
	if face.TurnPolicy != original.TurnPolicy {
		t.Fatal("changed base policy")
	}
}

func TestPassageStudyManifest(t *testing.T) {
	seen := map[string]bool{}
	for _, s := range readStudy(t).Sites {
		if seen[s.Name] || !filepath.IsLocal(s.Name) || filepath.Base(s.Name) != s.Name || s.Name == "." || s.Junction[2] <= 0 || len(s.SHA256) != 64 {
			t.Fatal(s)
		}
		seen[s.Name] = true
	}
}

// TestPassageStudy is an opt-in batch entry point for the Mac and Linux
// worker. Pin both the complete scene part and the VV observations before
// scoring. Each output directory is write-once and local to the run.
func TestPassageStudy(t *testing.T) {
	name := os.Getenv("PASSAGE_SITE")
	if name == "" {
		t.Skip("requires recorded passage study inputs")
	}
	study := readStudy(t)
	dir, cases, dest := os.Getenv("SHADOW_CONTROL_PART"), os.Getenv("PASSAGE_CASES"), os.Getenv("PASSAGE_OUTPUT")
	if !filepath.IsAbs(dir) || !filepath.IsAbs(cases) || !filepath.IsAbs(dest) {
		t.Fatal("expected absolute input and output paths")
	}
	var j l8analytics.Intersection
	var digest string
	var noTurns bool
	for _, s := range study.Sites {
		if s.Name == name {
			j = l8analytics.Intersection{X: s.Junction[0], Y: s.Junction[1], Radius: s.Junction[2]}
			digest = s.SHA256
			noTurns = s.NoTurnControls
		}
	}
	chunks, err := filepath.Glob(filepath.Join(dir, "frames", "chunk_*.ndjson.gz"))
	if err != nil || len(chunks) == 0 {
		t.Fatal("missing frames", err)
	}
	hash := sha256.New()
	var h sceneexport.Header
	files := append([]string{filepath.Join(dir, "header.json"), filepath.Join(dir, "index.json")}, chunks...)
	for i, path := range append(files, cases) {
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if i == 0 {
			if err = json.Unmarshal(data, &h); err != nil {
				t.Fatal(err)
			}
		}
		sum := sha256.Sum256(data)
		hash.Write(sum[:])
	}
	if fmt.Sprintf("%x", hash.Sum(nil)) != digest {
		t.Fatal("unknown site or changed inputs", name)
	}
	tracks := shadowControlTracks(t)
	f, err := os.Open(cases)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	var members surfaceIndex
	if study.Surface != nil {
		members, err = readSurfaceIndex(witnessPath(t, study, ""))
		if err != nil {
			t.Fatal(err)
		}
	}
	counts, err := readPassageWindows(f, h, tracks, study.Partial, members)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.Mkdir(dest, 0700); err != nil {
		t.Fatal(err)
	}
	for _, arm := range study.Arms {
		audit := projectArm(j, tracks, counts, arm, study.TurnPolicy)
		data, err := json.Marshal(movementEnvelope{"intersection_v1", arm, h, j, audit})
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(dest, arm+".json"), data, 0600); err != nil {
			t.Fatal(err)
		}
	}
	studyControls(t, study.TurnPolicy, j, tracks, noTurns, study.NegativeSHA[name])
}

// Check the same candidate in each arm. Separate an unavailable rival
// from an observed one. Both control families preserve observation times.
func studyDecisions(policy l5tracks.TurnPolicy, tracks []l5tracks.PassageFragment, edges []l5tracks.PassageLink, adverse bool) [7]bool {
	// Indices 5 and 6 are diagnostic bounds. Masked breaks have no native
	// pair witness. Never count an invented return window as a recovered turn.
	partial := policy.Partial
	policy.Partial = nil
	if len(edges) != 1 {
		return [7]bool{}
	}
	var counts map[[2]string][10]int
	if adverse && edges[0].Decision == "too_far" {
		counts = map[[2]string][10]int{{"a", "b"}: {100, 75, 50, 20, 10, 20, 30, 40, 50, 60}}
	}
	b := l5tracks.ShadowPassages(tracks, edges, counts)
	accepted := func(edge l5tracks.PassageLink) bool {
		return edge.Competitor == nil && (edge.Decision == "linked" || edge.Shadow != nil && edge.Shadow.Reason == "would_link")
	}
	verdict := [7]bool{accepted(edges[0]), accepted(b[0]), accepted(b[0]), accepted(b[0]), accepted(b[0])}
	if edges[0].Decision != "linked" && b[0].Shadow == nil {
		verdict[2] = accepted(policy.TurnPassages(tracks, b, false)[0])
		base := policy
		base.Face = nil
		verdict[3] = accepted(base.TurnPassages(tracks, b, true)[0])
		verdict[4] = verdict[3]
		if policy.Face != nil && !verdict[3] {
			face := policy.TurnPassages(tracks, b, true)[0]
			verdict[4] = accepted(face)
			if partial != nil && face.Shadow != nil && (face.Shadow.Reason == "face_support" || face.Shadow.Reason == "face_motion") {
				verdict[5] = true
				if adverse {
					// Challenge every eligible false pair with a favourable collapse.
					// This only bounds what the missing observations could permit.
					injected := *partial
					var spans [10]l5tracks.VisibleSpan
					for i := range spans {
						x := float64(i) * .5
						spans[i] = l5tracks.VisibleSpan{Rear: x, Front: x + 4, Count: 100}
					}
					spans[3].Front -= 1.5
					spans[3].Count = 20
					injected.Windows = map[[2]string][10]l5tracks.VisibleSpan{{"a", "b"}: spans}
					policy.Partial = &injected
					verdict[6] = accepted(policy.TurnPassages(tracks, b, true)[0])
				}
			}
		}
	}
	return verdict
}

func studyControls(t *testing.T, policy l5tracks.TurnPolicy, j l8analytics.Intersection, tracks []l5tracks.PassageFragment, noTurns bool, negativeSHA string) {
	var turnEligible, negativeEligible, stressBlind, stressVisible int
	var probes []visibilityProbe
	var good, blind, visible, lost, added, distinct [5]int
	var cuts, negative, withContext, faceLost, faceBlind, faceVisible int
	nArms := 4
	if policy.Face != nil {
		nArms++
	}
	ids := map[string][5]bool{}
	gains := map[string][5]int{}
	type sample struct {
		ID, Arm  string
		From, To l5tracks.PassagePoint
	}
	examples := map[string]sample{}

	visitTurnCuts(j, tracks, func(id string, near, parts []l5tracks.PassageFragment, edges []l5tracks.PassageLink) {
		cuts++
		ok := studyDecisions(policy, append(near, parts...), edges, false)
		if ok[5] {
			turnEligible++
		}
		seen := ids[id]
		if ok[3] && !ok[4] {
			faceLost++
		}
		if !ok[1] && ok[4] {
			arm := "curve"
			if !ok[3] {
				arm = "face"
			}
			if ok[2] {
				arm = "body"
			}
			key := arm + "-" + id
			if _, found := examples[key]; !found {
				before := parts[0].Observed
				examples[key] = sample{id, arm, before[len(before)-1], parts[1].Observed[0]}
			}
			g := gains[id]
			if ok[2] {
				g[2]++
			}
			if ok[3] {
				g[3]++
			}
			g[4]++
			gains[id] = g
		}
		for i, v := range ok[:5] {
			if v {
				good[i]++
				seen[i] = true
			}
			if !v && ok[0] {
				lost[i]++
			}
		}
		ids[id] = seen
	})
	for id, g := range gains {
		if !ids[id][0] {
			t.Logf("new coverage %s body %d curve %d face %d", id, g[2], g[3], g[4])
		}
	}
	data, err := json.Marshal(examples)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(os.Getenv("PASSAGE_OUTPUT"), "controls.json"), data, 0600); err != nil {
		t.Fatal(err)
	}
	for _, seen := range ids {
		for i, v := range seen {
			if v {
				distinct[i]++
			}
		}
	}
	// Include weak bodies and short gaps excluded from the original
	// five-interval challenge. Two co-visible IDs are a negative proxy.
	visitCoexisting(tracks, func(k, r, i, j int) {
		p, q := tracks[k].Observed, tracks[r].Observed
		for step := 1; step <= 5; step++ {
			parts := []l5tracks.PassageFragment{{ID: "a", Observed: p[i-11 : i+1], End: p[i+step].T}, {ID: "b", Observed: q[j+step : j+step+12], End: q[j+step+11].T}}
			edges := l5tracks.PassageLinks(parts, 0, 0, 30)
			if len(edges) != 1 || edges[0].From != "a" {
				continue
			}
			negative++
			raw := studyDecisions(policy, parts, edges, true)
			if raw[4] && !raw[3] {
				faceBlind++
			}
			if raw[5] {
				negativeEligible++
				probes = append(probes, visibilityProbe{From: tracks[k].ID, To: tracks[r].ID,
					End: parts[0].End, Before: parts[0].Observed, After: parts[1].Observed, Rival: q[max(0, j-11) : j+1]})
			}
			if raw[6] {
				stressBlind++
			}
			for n, v := range raw[:5] {
				if v {
					blind[n]++
					if !raw[0] {
						added[n]++
					}
				}
			}
			if j < 2 {
				continue
			}
			withContext++
			if !raw[0] && !raw[1] && !raw[2] && !raw[3] && !raw[4] && !raw[5] {
				continue
			}
			rival := l5tracks.PassageFragment{ID: "c", Observed: q[max(0, j-11) : j+1], End: q[j].T}
			context := studyDecisions(policy, append(parts, rival), edges, true)
			if context[4] && !context[3] {
				faceVisible++
			}
			if context[6] {
				stressVisible++
			}
			for n, v := range context[:5] {
				if v {
					visible[n]++
				}
			}
		}
	})
	t.Logf("turn cuts %d accepted %v lost %v tracks %d represented %v", cuts, good[:nArms], lost[:nArms], len(ids), distinct[:nArms])
	t.Logf("negative %d blind %v added %v with-context %d visible %v", negative, blind[:nArms], added[:nArms], withContext, visible[:nArms])
	if policy.Face != nil {
		t.Logf("face vs curve lost %d extra blind %d extra visible %d", faceLost, faceBlind, faceVisible)
		if faceLost+faceBlind+faceVisible != 0 {
			t.Error("face regression against curve")
		}
	}
	if policy.Partial != nil {
		data, err := json.Marshal(probes)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(os.Getenv("PASSAGE_OUTPUT"), "negative.json"), data, 0600); err != nil {
			t.Fatal(err)
		}
		if policy.Delayed != nil {
			if turnEligible != 0 {
				t.Fatal("new turn windows require bound witnesses")
			}
			if len(probes) > 0 || negativeSHA != "" {
				checkNegativeReturns(t, policy, probes, data, negativeSHA)
			}
		}
		t.Logf("partial eligible turns %d negatives %d synthetic collapse blind %d visible %d", turnEligible, negativeEligible, stressBlind, stressVisible)
	}
	if added[2] > 0 || added[3] > 0 || lost[2] > 0 || lost[3] > 0 {
		t.Error("study added a false join or withheld an accepted turn")
	}
	if (cuts == 0) != noTurns || negative == 0 {
		t.Fatal("unexpected control cohort")
	}
}

// TestAllPassageSites runs one site at a time from a worker-local staging
// directory. Reuse TestPassageStudy's digest and output checks for each.
func TestAllPassageSites(t *testing.T) {
	root, output := os.Getenv("PASSAGE_ROOT"), os.Getenv("PASSAGE_OUTPUT")
	if root == "" {
		t.Skip("requires staged passage study inputs")
	}
	if !filepath.IsAbs(root) || !filepath.IsAbs(output) {
		t.Fatal("expected absolute study directories")
	}
	if err := os.Mkdir(output, 0700); err != nil {
		t.Fatal(err)
	}
	for _, s := range readStudy(t).Sites {
		if !t.Run(s.Name, func(t *testing.T) {
			t.Setenv("PASSAGE_SITE", s.Name)
			t.Setenv("SHADOW_CONTROL_PART", filepath.Join(root, s.Name, "part"))
			t.Setenv("PASSAGE_CASES", filepath.Join(root, s.Name, "cases.ndjson"))
			t.Setenv("PASSAGE_OUTPUT", filepath.Join(output, s.Name))
			TestPassageStudy(t)
		}) {
			t.FailNow()
		}
	}
}

// visibilityProbe retains the two legs and the other vehicle's approach
// so VV can query the original measurements of a masked negative pair.
type visibilityProbe struct {
	End                  float64 `json:"-"`
	From, To             string
	Before, After, Rival []l5tracks.PassagePoint
}

// Bind the archived VV spans to the exact ordered legs before using them.
// A stale or permuted control set must never look like zero adverse joins.
func checkNegativeReturns(t *testing.T, policy l5tracks.TurnPolicy, probes []visibilityProbe, legs []byte, digest string) {
	t.Helper()
	root := os.Getenv("PASSAGE_NEGATIVES")
	if !filepath.IsAbs(root) {
		t.Fatal("need absolute PASSAGE_NEGATIVES")
	}
	data, err := os.ReadFile(filepath.Join(root, os.Getenv("PASSAGE_SITE")+".json"))
	if err != nil || fmt.Sprintf("%x", sha256.Sum256(append(legs, data...))) != digest {
		t.Fatal("negative window fingerprint mismatch", err)
	}
	var rows [][]l5tracks.VisibleSpan
	if json.Unmarshal(data, &rows) != nil || len(rows) != len(probes) {
		t.Fatal("invalid control set")
	}
	study := readStudy(t)
	if policy.Surface != nil {
		probeMembers(t, study, probes, rows)
	}
	for i, r := range probes {
		if len(rows[i]) != 10 {
			t.Fatal("invalid control window")
		}
		partial := *policy.Partial
		partial.Windows = map[[2]string][10]l5tracks.VisibleSpan{{"a", "b"}: [10]l5tracks.VisibleSpan(rows[i])}
		policy.Partial = &partial
		parts := []l5tracks.PassageFragment{{ID: "a", Observed: r.Before, End: r.End}, {ID: "b", Observed: r.After, End: r.After[len(r.After)-1].T}}
		edges := l5tracks.PassageLinks(parts, 0, 0, 30)
		rival := l5tracks.PassageFragment{ID: "c", Observed: r.Rival, End: r.Rival[len(r.Rival)-1].T}
		if policy.Surface != nil {
			delayedControls(t, policy, r, parts, rival, study.MaskReturns)
		}
		for _, tracks := range [][]l5tracks.PassageFragment{parts, append(parts, rival)} {
			prior := l5tracks.ShadowPassages(tracks, edges, nil)
			got := policy.TurnPassages(tracks, prior, true)
			if len(got) != 1 || got[0].Shadow == nil {
				t.Fatal("unresolved negative", i)
			}
			s := got[0].Shadow
			t.Logf("negative witness %s/%s %.6f rival=%t %s %s", r.From, r.To, r.After[0].T, len(tracks) > 2, s.Method, s.Reason)
			if s.Reason == "would_link" && got[0].Competitor == nil {
				t.Error("accepted negative witness", i)
			}
		}
	}
}
