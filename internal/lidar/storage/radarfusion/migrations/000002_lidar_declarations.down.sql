ALTER TABLE pairing_run DROP COLUMN lidar_pose_calibration;
ALTER TABLE pairing_run DROP COLUMN lidar_observation_source;

PRAGMA user_version = 1;
