package harness

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestMirroredHeartbeat(t *testing.T) {
	o, _ := fixture(t)
	o.LocalStatusDir = t.TempDir()
	if _, err := Tick(context.Background(), o); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"heartbeat.json", "last-run.json"} {
		local, err := os.ReadFile(filepath.Join(o.LocalStatusDir, name))
		if err != nil {
			t.Fatal(err)
		}
		remote, err := os.ReadFile(filepath.Join(o.Host.EvidenceRoot, "status", name))
		if err != nil || string(local) != string(remote) {
			t.Fatalf("mirror mismatch for %s: %v", name, err)
		}
	}
	stop := o.startPulse(Status{State: "running test"}, 5*time.Millisecond)
	var pulse Status
	for deadline := time.Now().Add(2 * time.Second); time.Now().Before(deadline); {
		if readJSON(filepath.Join(o.LocalStatusDir, "heartbeat.json"), &pulse) == nil && pulse.State == "running test" {
			break
		}
		time.Sleep(5 * time.Millisecond)
	}
	if err := stop(); err != nil || pulse.State != "running test" || pulse.Updated.IsZero() {
		t.Fatalf("pulse: %+v, %v", pulse, err)
	}
}

func TestLocalHeartbeatPrecedesEvidenceAccess(t *testing.T) {
	o, _ := fixture(t)
	o.LocalStatusDir = filepath.Join(o.Root, "status")
	if _, err := Tick(context.Background(), o); err == nil {
		t.Fatal("accepted status writes inside checkout")
	}
	o.LocalStatusDir = t.TempDir()
	o.Host.EvidenceRoot = filepath.Join(t.TempDir(), "unavailable")
	if err := os.WriteFile(o.Host.EvidenceRoot, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := Tick(context.Background(), o); err == nil {
		t.Fatal("expected evidence access failure")
	}
	var s Status
	if err := readJSON(filepath.Join(o.LocalStatusDir, "heartbeat.json"), &s); err != nil || s.State != "checking" {
		t.Fatalf("missing local start: %+v, %v", s, err)
	}
}
