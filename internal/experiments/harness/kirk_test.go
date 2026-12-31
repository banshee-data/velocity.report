package harness

import (
	"slices"
	"testing"

	"github.com/banshee-data/velocity.report/internal/experiments"
)

func TestKirkTuningScope(t *testing.T) {
	for _, tc := range []experiments.Step{
		{Kind: "box_eval", Params: map[string]any{"kirk0_tuning": true}},
		{Kind: "state_estimation_baseline", Params: map[string]any{"kirk0_tuning": true, "duration": 10}},
		{Kind: "ground_truth_eval", Params: map[string]any{"kirk0_tuning": true, "split_role": "held_out"}},
	} {
		if _, err := params(tc); err == nil {
			t.Errorf("accepted %+v", tc)
		}
	}
	p, err := params(experiments.Step{Kind: "ground_truth_eval", Params: map[string]any{"kirk0_tuning": true, "split_role": "tuning"}})
	if err != nil {
		t.Fatal(err)
	}
	if p.checkCase(&experiments.Spec{}) == nil {
		t.Fatal("accepted missing corpus")
	}
	if _, err = p.scoreArgs([]string{"perframe"}, Reference{Split: "held_out"}); err == nil {
		t.Fatal("accepted other split")
	}
	for _, cmd := range []string{"perframe", "retention"} {
		args, err := p.scoreArgs([]string{cmd}, Reference{Split: "kirk0-tuning"})
		if err != nil || !slices.Contains(args, "obj_788622b5") || !slices.Contains(args, "-allow-tuning-split") || slices.Contains(args, "-min-domain-share") {
			t.Fatalf("args %v: %v", args, err)
		}
		for _, flag := range []string{"-a-declared-baseline", "-b-declared-baseline", "-a-stage", "-b-stage"} {
			if slices.Contains(args, flag) != (cmd == "perframe") {
				t.Fatalf("%s flags %v", cmd, args)
			}
		}
		args, err = (Parameters{}).scoreArgs([]string{cmd}, Reference{})
		if err != nil || len(args) != 1 {
			t.Fatalf("changed defaults %v: %v", args, err)
		}
	}
}
