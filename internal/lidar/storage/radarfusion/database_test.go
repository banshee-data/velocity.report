package radarfusion

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOpenRefusesUnsafeDestinations(t *testing.T) {
	dir := t.TempDir()
	for _, tc := range []struct {
		name string
		path string
		want string
	}{
		{"empty", "", "path is required"},
		{"directory", dir, "regular file"},
		{"invalid path", filepath.Join(dir, "survey\x00.sqlite"), "invalid argument"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if db, err := Open(t.Context(), tc.path); err == nil || !strings.Contains(err.Error(), tc.want) {
				if db != nil {
					db.Close()
				}
				t.Fatalf("Open error = %v, want %q", err, tc.want)
			}
		})
	}
	target := filepath.Join(dir, "corrupt.sqlite")
	if err := os.WriteFile(target, []byte(strings.Repeat("not SQLite", 128)), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(t.Context(), target); err == nil {
		t.Fatal("opened a corrupt database")
	}
	link := filepath.Join(dir, "link.sqlite")
	if err := os.Symlink(target, link); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(t.Context(), link); err == nil || !strings.Contains(err.Error(), "regular file") {
		t.Fatalf("symlink error = %v", err)
	}
}

func TestMigrationFailureLeavesReusableDatabase(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "survey.db")
	conn, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	db := &DB{conn}
	defer db.Close()
	if err := db.migrate(ctx, "CREATE TABLE incomplete (id INTEGER); INSERT INTO absent VALUES (1);"); err == nil {
		t.Fatal("partially applied migration was accepted")
	}
	assertCount(t, db, "sqlite_schema", 0)
	// A partial v1 schema can succeed as SQL but must not commit when v2
	// cannot find its target table.
	if err := db.migrate(ctx, "CREATE TABLE incomplete (id INTEGER);"); err == nil {
		t.Fatal("failed v2 migration was accepted")
	}
	assertCount(t, db, "sqlite_schema", 0)
	var version int
	if err := db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&version); err != nil || version != 0 {
		t.Fatalf("partially applied migration version = %d (%v)", version, err)
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if err := db.migrate(cancelled, migrateUp); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled migration error = %v", err)
	}
	if err := db.migrate(ctx, migrateUp); err != nil {
		t.Fatal(err)
	}
	again, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer again.Close()
	assertCount(t, again, "observation", 0)
}

func TestImportRejectsInvalidOrConflictingEvidence(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := syntheticSurvey(t)
	if _, err := db.Import(ctx, s, ""); err == nil || !strings.Contains(err.Error(), "build identity") {
		t.Fatalf("missing build identity error = %v", err)
	}
	bad := s
	bad.SurveyID = ""
	if _, err := db.Import(ctx, bad, "test"); err == nil || !strings.Contains(err.Error(), "placement") {
		t.Fatalf("invalid survey error = %v", err)
	}
	bad = s
	bad.Geometry.ApproachDeg = new(math.NaN())
	if _, err := db.Import(ctx, bad, "test"); err == nil || !strings.Contains(err.Error(), "NaN") {
		t.Fatalf("unrepresentable manifest error = %v", err)
	}
	closed, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := db.Import(closed, s, "test"); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled import error = %v", err)
	}
	assertCount(t, db, "pairing_run", 0)
	if _, err := db.Import(ctx, s, "test"); err != nil {
		t.Fatal(err)
	}
	s.RadarSource.Clock += " conflicting declaration"
	if _, err := db.Import(ctx, s, "test"); err == nil || !strings.Contains(err.Error(), "immutable clock declaration") {
		t.Fatalf("conflicting clock error = %v", err)
	}
	assertCount(t, db, "pairing_run", 1)
}

func TestImportDetectsMissingEvidenceAndCommitFailure(t *testing.T) {
	for _, tc := range []struct {
		name string
		sql  string
		want string
	}{
		{"ignored source", `CREATE TRIGGER ignore_row BEFORE INSERT ON source
			BEGIN SELECT RAISE(IGNORE); END;`, "read immutable clock declaration"},
		{"ignored lidar observation", `CREATE TRIGGER ignore_row BEFORE INSERT ON observation
			WHEN NEW.id LIKE 'observation/%' BEGIN SELECT RAISE(IGNORE); END;`, "read immutable observation"},
		{"ignored speed", `CREATE TRIGGER ignore_row BEFORE INSERT ON lidar_speed_estimate
			BEGIN SELECT RAISE(IGNORE); END;`, "read immutable LiDAR estimate"},
		{"deferred constraint", `CREATE TABLE audit_guard (
			source_id TEXT REFERENCES source(id) DEFERRABLE INITIALLY DEFERRED
		);
		CREATE TRIGGER ignore_row AFTER INSERT ON pairing_run
			BEGIN INSERT INTO audit_guard VALUES ('missing'); END;`, "FOREIGN KEY constraint failed"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ctx := t.Context()
			db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			if _, err := db.Exec(tc.sql); err != nil {
				t.Fatal(err)
			}
			if _, err := db.Import(ctx, syntheticSurvey(t), "test"); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("import error = %v, want %q", err, tc.want)
			}
			assertCount(t, db, "pairing_run", 0)
			assertCount(t, db, "source", 0)
			if _, err := db.Exec("DROP TRIGGER ignore_row"); err != nil {
				t.Fatal(err)
			}
			if _, err := db.Import(ctx, syntheticSurvey(t), "test"); err != nil {
				t.Fatalf("retry after rollback: %v", err)
			}
		})
	}
}

func TestStoreModelRefusesUnrepresentableCalibration(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	w := surveyWriter{ctx: ctx, tx: tx}
	if _, err := w.storeModel("geometry_model", Geometry{ApproachDeg: new(math.Inf(1))}); err == nil {
		t.Fatal("persisted nonfinite angle")
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	assertCount(t, db, "geometry_model", 0)
}

func TestLidarSourceDeclarationsRoundTrip(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "survey.db")
	db, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	s := syntheticSurvey(t)
	first, err := db.Import(ctx, s, "test")
	if err != nil {
		db.Close()
		t.Fatal(err)
	}
	// A second extraction and pose may describe the same raw capture.
	secondSource := s.LidarSource
	secondSource.ObservationSource += "-new-extraction"
	secondSource.PoseCalibration += "-new-calibration"
	s.LidarSource = secondSource
	second, err := db.Import(ctx, s, "test")
	if err != nil {
		db.Close()
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, tc := range []struct {
		run string
		src LidarSource
	}{
		{first.RunID, syntheticSurvey(t).LidarSource},
		{second.RunID, secondSource},
	} {
		var source, observation, pose string
		if err := db.QueryRowContext(ctx, `SELECT s.sha256, r.lidar_observation_source, r.lidar_pose_calibration
			FROM pairing_run r JOIN source s ON r.lidar_source_id = s.id WHERE r.id = ?`, tc.run).
			Scan(&source, &observation, &pose); err != nil || source != tc.src.SHA256 ||
			observation != tc.src.ObservationSource || pose != tc.src.PoseCalibration {
			t.Fatalf("declarations lost for %s: %q, %q, %q (%v)", tc.run, source, observation, pose, err)
		}
	}
	assertCount(t, db, "pairing_run", 2)
	assertCount(t, db, "observation", 15)
}

//go:embed migrations/000002_lidar_declarations.down.sql
var migrateDownV2 string

func TestSurveyV1Migration(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "survey.db")
	db, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	s := syntheticSurvey(t)
	first, err := db.Import(ctx, s, "test")
	if err != nil {
		t.Fatal(err)
	}
	// Simulate a database from the first, unmerged pilot. Retain the
	// observations and pairing decisions but remove the added declarations.
	if _, err := db.ExecContext(ctx, migrateDownV2); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, "UPDATE pairing_run SET policy_version='unique-gate-v1'"); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var source, pose *string
	if err := db.QueryRowContext(ctx, "SELECT lidar_observation_source, lidar_pose_calibration FROM pairing_run WHERE id=?", first.RunID).
		Scan(&source, &pose); err != nil || source != nil || pose != nil {
		t.Fatalf("migration invented historical provenance: %v %v (%v)", source, pose, err)
	}
	assertCount(t, db, "pair_decision", 5)
	// A fresh import must not overwrite the historical run.
	second, err := db.Import(ctx, s, "new-test-build")
	if err != nil || first.RunID == second.RunID {
		t.Fatalf("new run was not created: %+v (%v)", second, err)
	}
	if err := db.QueryRowContext(ctx, "SELECT lidar_observation_source, lidar_pose_calibration FROM pairing_run WHERE id=?", second.RunID).
		Scan(&source, &pose); err != nil || source == nil || pose == nil ||
		*source != s.LidarSource.ObservationSource || *pose != s.LidarSource.PoseCalibration {
		t.Fatalf("fresh provenance missing: %v %v (%v)", source, pose, err)
	}
	assertCount(t, db, "pairing_run", 2)
}
