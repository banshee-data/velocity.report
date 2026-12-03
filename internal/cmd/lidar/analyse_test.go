//go:build pcap

package lidar

import (
	"bytes"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/pcapanalyse"
)

func TestAnalyseRejectsBadInputs(t *testing.T) {
	for _, tc := range []struct {
		args []string
		code int
	}{
		{[]string{"-h"}, 0},
		{[]string{"-nope"}, 2},
		{nil, 2},
		{[]string{"-pcap", "unused", "-port", "-1"}, 2},
		{[]string{"-pcap", "unused", "extra"}, 2},
		{[]string{"-reference", "missing.pcapng"}, 1},
	} {
		var out, stderr bytes.Buffer
		if got := analyse(tc.args, &out, &stderr); got != tc.code {
			t.Errorf("analyse(%q) = %d, want %d: %s", tc.args, got, tc.code, stderr.String())
		}
	}
}

func TestPrintCaptureHealth(t *testing.T) {
	expected, missing := uint64(42), uint64(2)
	var buf bytes.Buffer
	printCaptureHealth(&buf, pcapanalyse.Report{File: "a.pcap", Port: 2369, Reference: true, Streams: []pcapanalyse.Stream{
		{Valid: 40, Numbered: 40, Expected: &expected, Missing: &missing, SensorRotationMS: pcapanalyse.Range{Samples: 1, Min: 100, Mean: 100, Max: 100}},
		{Valid: 1},
	}})
	for _, want := range []string{"Reference a.pcap", "42 expected, 2 missing", "100.000–100.000", "Sequence span unavailable", "rotation intervals unavailable"} {
		if !strings.Contains(buf.String(), want) {
			t.Errorf("missing %q in %s", want, buf.String())
		}
	}
}
