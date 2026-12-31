package annotation

import "testing"

const testAgent = "agent:example/lidar-v2@2026-11-21"

func TestAuthorNamespace(t *testing.T) {
	for _, s := range []string{"", "Alice Smith", "agent smith", testAgent} {
		if err := ValidateAuthor(s); err != nil {
			t.Errorf("%q: %v", s, err)
		}
	}
	for _, s := range []string{"agent:", "agent:example/model", "agent:model@1", "agent:example/model@latest", "Agent:example/model@1", " " + testAgent, testAgent + " ", "agent:example/model@unknown"} {
		if ValidateAuthor(s) == nil {
			t.Errorf("accepted %q", s)
		}
	}
}

func TestPhysicalAgentProposalAndHumanReview(t *testing.T) {
	p := physPack(t)
	physSidecar(t, p)
	edit := editFrom(t, p, car1Only(p))
	edit.Change.Author = testAgent
	out, err := SavePhysicalEdit(p, edit)
	if err != nil {
		t.Fatal(err)
	}
	o, _ := out.Document.Object("car-1")
	for _, r := range []PhysicalReview{o.Body.Review, o.Keyframes[0].Review} {
		if r.Provenance.Author != testAgent || r.Status != StatusProposed {
			t.Fatalf("proposal %+v", r)
		}
	}
	req := reviewOf(t, p, PhysicalRecordBody, "car-1", "body-car-1")
	req.Reviewer.Author = testAgent
	if _, err = ReviewPhysicalRecord(p, req); err == nil {
		t.Fatal("agent reviewed its own proposal")
	}
	req.Reviewer.Author = "reviewer"
	reviewed, err := ReviewPhysicalRecord(p, req)
	if err != nil {
		t.Fatal(err)
	}
	o, _ = reviewed.Document.Object("car-1")
	if o.Body.Review.Provenance.Author != testAgent || o.Body.Review.Status != StatusReviewed || reviewed.Document.Change.Author != "reviewer" {
		t.Fatal("lost distinct generator and reviewer")
	}
}
