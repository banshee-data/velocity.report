CREATE TABLE source (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('radar', 'lidar')),
  sha256 TEXT NOT NULL,
  native_clock TEXT NOT NULL
) STRICT;

CREATE TABLE observation (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES source (id),
  source_key TEXT NOT NULL,
  native_ns INTEGER NOT NULL,
  clock_epoch TEXT,
  sensor_uptime_ns INTEGER,
  host_write_ns INTEGER,
  reported_speed REAL,
  raw_event TEXT NOT NULL CHECK (json_valid(raw_event)),
  fingerprint TEXT NOT NULL,
  UNIQUE (source_id, source_key)
) STRICT;

CREATE TABLE lidar_speed_estimate (
  estimator_id TEXT NOT NULL,
  observation_id TEXT NOT NULL REFERENCES observation (id),
  speed_mps REAL NOT NULL,
  PRIMARY KEY (estimator_id, observation_id)
) STRICT;

CREATE TABLE radar_settings (
  id TEXT PRIMARY KEY,
  record TEXT NOT NULL CHECK (json_valid(record))
) STRICT;

CREATE TABLE clock_model (
  id TEXT PRIMARY KEY,
  record TEXT NOT NULL CHECK (json_valid(record))
) STRICT;

CREATE TABLE geometry_model (
  id TEXT PRIMARY KEY,
  record TEXT NOT NULL CHECK (json_valid(record))
) STRICT;

CREATE TABLE pairing_run (
  id TEXT PRIMARY KEY,
  survey_id TEXT NOT NULL,
  placement_evidence TEXT NOT NULL,
  radar_source_id TEXT NOT NULL REFERENCES source (id),
  lidar_source_id TEXT NOT NULL REFERENCES source (id),
  lidar_estimator_id TEXT NOT NULL,
  radar_settings_id TEXT NOT NULL REFERENCES radar_settings (id),
  clock_model_id TEXT NOT NULL REFERENCES clock_model (id),
  geometry_model_id TEXT NOT NULL REFERENCES geometry_model (id),
  policy_version TEXT NOT NULL,
  build TEXT NOT NULL,
  pair_tolerance_ns INTEGER NOT NULL,
  lidar_coverage TEXT NOT NULL CHECK (json_valid(lidar_coverage))
) STRICT;

CREATE TABLE run_observation (
  run_id TEXT NOT NULL REFERENCES pairing_run (id),
  observation_id TEXT NOT NULL REFERENCES observation (id),
  PRIMARY KEY (run_id, observation_id)
) STRICT;

CREATE TABLE pair_decision (
  run_id TEXT NOT NULL,
  radar_id TEXT NOT NULL,
  lidar_id TEXT,
  aligned_ns INTEGER,
  clock_uncertainty_ns INTEGER,
  status TEXT NOT NULL CHECK (status IN ('paired', 'ambiguous', 'unmatched', 'unsupported')),
  reason TEXT NOT NULL,
  CHECK ((status = 'paired') = (lidar_id IS NOT NULL)),
  PRIMARY KEY (run_id, radar_id),
  UNIQUE (run_id, lidar_id),
  FOREIGN KEY (run_id, radar_id) REFERENCES run_observation (run_id, observation_id),
  FOREIGN KEY (run_id, lidar_id) REFERENCES run_observation (run_id, observation_id)
) STRICT;

CREATE TABLE pair_candidate (
  run_id TEXT NOT NULL,
  radar_id TEXT NOT NULL,
  lidar_id TEXT NOT NULL,
  residual_ns INTEGER NOT NULL,
  membership TEXT NOT NULL,
  direction TEXT NOT NULL,
  lane TEXT,
  PRIMARY KEY (run_id, radar_id, lidar_id),
  FOREIGN KEY (run_id, radar_id) REFERENCES pair_decision (run_id, radar_id),
  FOREIGN KEY (run_id, lidar_id) REFERENCES run_observation (run_id, observation_id)
) STRICT;

CREATE TABLE speed_comparison (
  run_id TEXT NOT NULL,
  radar_id TEXT NOT NULL,
  radar_mps REAL,
  lidar_mps REAL NOT NULL,
  radar_minus_lidar_mps REAL,
  correction_method TEXT NOT NULL,
  radar_radial_mps REAL,
  lidar_radial_mps REAL,
  radial_residual_mps REAL,
  CHECK ((radar_radial_mps IS NULL) = (lidar_radial_mps IS NULL)),
  CHECK ((radar_radial_mps IS NULL) = (radial_residual_mps IS NULL)),
  CHECK ((radar_mps IS NULL) = (radar_minus_lidar_mps IS NULL)),
  PRIMARY KEY (run_id, radar_id),
  FOREIGN KEY (run_id, radar_id) REFERENCES pair_decision (run_id, radar_id)
) STRICT;
