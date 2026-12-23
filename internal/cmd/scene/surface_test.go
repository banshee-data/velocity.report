package scene

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSurfaceIndex(t *testing.T) {
	path := filepath.Join(t.TempDir(), "witness")
	if _, err := readSurfaceIndex(path); err == nil {
		t.Fatal("absent")
	}
	const good = `{"time_ns":11,"cluster_id":2,"rotation":20,"matches_observation":true,"count":2,"members":[{"packet":12,"firing":0,"xyz":[1,2,3]},{"packet":12,"firing":1,"xyz":[1,3,4]}]}`
	for _, raw := range []string{"{", good + good, strings.Replace(good, "count\":2", "count\":3", 1), strings.Replace(good, "[1,2,3]", "[1,null,3]", 1), strings.Replace(good, "firing\":1", "firing\":0", 1), strings.Replace(good, "[1,2,3]", "[1,2,1e10]", 1)} {
		if err := os.WriteFile(path, []byte(raw), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := readSurfaceIndex(path); err == nil {
			t.Fatal(raw)
		}
	}
	if err := os.WriteFile(path, []byte(good+`{"time_ns":12,"cluster_id":2,"rotation":21,"matches_observation":false}`), 0600); err != nil {
		t.Fatal(err)
	}
	index, err := readSurfaceIndex(path)
	if err != nil || len(index) != 2 || index[memberKey{11, 2}].points[1][2] != 4 || index[memberKey{12, 2}].points != nil {
		t.Fatal(index, err)
	}
}
