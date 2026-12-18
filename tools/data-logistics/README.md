# data-logistics

Moves folders off the internal disk to the lidar volume and/or the NAS, with SHA-256
verified copies, through a curses picker. Run it with `make data-logistics`, or
`make data-logistics-scan` for a read-only table.

Documentation: [docs/platform/operations/data-logistics.md](../../docs/platform/operations/data-logistics.md).

Tests: `make test-python`, or
`/usr/bin/python3 -m pytest tools/data-logistics/test_data_logistics.py`.

For unattended work, use the [shared storage guard](../../docs/plans/platform-agent-storage-plan.md#operate-the-shared-guard).
It checks admission and can pause a managed job. The picker remains a separate manual operation.
