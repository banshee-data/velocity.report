package labelset

import (
	"github.com/banshee-data/velocity.report/internal/lidar/annotation"
	"os"
	"path/filepath"
	"testing"
)

func TestAgentAttributionSurvivesPublish(t *testing.T) {
	const author = "agent:example/model@v2.3"
	dir, ls := newSet(t)
	ls.State.Records.Objects[1].Class = "cyclist"
	for i := range ls.State.Masks {
		m := &ls.State.Masks[i]
		if m.ObjectID == "obj_b" {
			m.Members = Union(m.Members, Ranges{{407, 1}})
		}
		if m.Pose != nil {
			m.Pose.Width += 0.2
		}
	}
	if err := ls.Save(Change{Author: author}); err != nil {
		t.Fatal(err)
	}
	if n, err := Verify(dir); err != nil || n != 2 {
		t.Fatalf("replay %d: %v", n, err)
	}
	dest := filepath.Join(t.TempDir(), "published")
	if err := Publish(dir, dest); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dest, JournalFile)); !os.IsNotExist(err) {
		t.Fatal("journal unexpectedly published")
	}
	got, err := Open(dest)
	if err != nil {
		t.Fatal(err)
	}
	if got.StateDigest() != ls.StateDigest() || got.State.Records.Objects[1].Provenance.Author != author {
		t.Fatal("lost author or digest")
	}
	for _, m := range got.State.Masks {
		switch {
		case m.ObjectID == "obj_b":
			if m.Provenance.Author != author || m.Provenance.Algorithm != "cluster_chain" {
				t.Fatal("lost membership attribution")
			}
		case m.Pose != nil:
			if m.Pose.Provenance.Author != author || m.Provenance.Author != "" {
				t.Fatal("pose changed mask author")
			}
		default:
			if m.Provenance.Author != "dd" {
				t.Fatal("overwrote human credit")
			}
		}
	}
}

func TestAgentCannotReviewMembership(t *testing.T) {
	dir, ls := newSet(t)
	addMember(t, ls, 40)
	for _, author := range []string{"agent:example/model", "agent:example/model@2"} {
		if ls.Save(Change{Author: author}) == nil {
			t.Fatal("accepted agent edit of reviewed membership")
		}
	}
	if n, err := Verify(dir); err != nil || n != 1 {
		t.Fatalf("rejected save changed history %d: %v", n, err)
	}
	s := testState()
	s.Records.Objects[0].Provenance = annotation.Provenance{Author: "agent:example/model@2"}
	if s.Validate(Pandar40P) == nil {
		t.Fatal("accepted agent-reviewed object")
	}
}
