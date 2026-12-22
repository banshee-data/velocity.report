package main

import (
	"bytes"
	"path/filepath"
	"strings"
	"testing"
)

func TestSurveyCommand(t *testing.T) {
	path := filepath.Join(t.TempDir(), "survey.db")
	var first, second bytes.Buffer
	for _, output := range []*bytes.Buffer{&first, &second} {
		if err := run(t.Context(), "testdata/synthetic.json", path, output); err != nil {
			t.Fatal(err)
		}
	}
	if first.String() != second.String() || !strings.Contains(first.String(), `"paired": 1`) {
		t.Fatalf("unexpected output: %s / %s", &first, &second)
	}
}
