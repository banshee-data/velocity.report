# p-Capture for iPhone and iPad

A foreground field recorder for IPv4 UDP traffic on iOS and iPadOS 16 or later. It listens
on the selected local address and port range, previews incoming streams, and records one source
and destination port to a classic PCAP. The default setup captures Hesai Pandar40P point packets
on UDP port 2369. Recording folders are excluded from device backups. Export files you want
to keep.

**p-Capture** owns live recording. Open a closed capture in the
[separate perception app](../ios-perception/README.md) for inspection. The
[mobile architecture decision](../../docs/ui/ios-capture-and-perception.md) keeps the
recorder independently installable and gates engine integration on physical iPhone replay.

## Build and TestFlight

Open the shared **p-Capture** scheme in Xcode, or run these from the repository root:

| Target                | Result                                             |
| --------------------- | -------------------------------------------------- |
| `make test-ios`       | Native macOS UDP discovery, PCAP and PCAPNG checks |
| `make test-ios-ui`    | iPad simulator preview, capture and Files export   |
| `make build-ios`      | Unsigned iPhone and iPad simulator build           |
| `make archive-ios`    | Signed release archive without upload              |
| `make testflight-ios` | Signed archive and internal-only TestFlight upload |

The **p-Capture** target now builds the recorder as **`report.velocity.pcapture`**
for both device families. This replaces `report.velocity` for p-Capture. The release
script uses the new bundle ID by default, and its App Store Connect record is
**`6842736039`**. Earlier installs under `report.velocity` keep their own app storage.
Export any recordings you need through Files before switching to the new p-Capture
install. For signing, use Xcode 26 or newer. See the
[distribution plan](../../docs/ui/ios-capture-and-perception.md#app-identities-and-distribution)
for the Perception record and upgrade sequence.
Sign into the correct developer team in Xcode or provide an approved
App Store Connect team key through `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID`.
The signing target defaults to developer team `5S9QWG46BV`. Set `APPLE_TEAM_ID` to use a
different team. `IOS_BUNDLE_ID` can select a separately registered private build.
`report.velocity` is reserved for Perception. Keep the private key outside Git and out
of chat. Run this from a clean checkout.

```sh
make testflight-ios
```

The build screen and archive contain the full repository version, seven-character commit SHA,
and UTC build datetime. Apple receives a numeric marketing version without the prerelease
suffix and a separate build number. The default build number increases by UTC minute; wait
for the next minute or set a newer unused `IOS_BUILD_NUMBER` for same-minute retries.
`IOS_MARKETING_VERSION` overrides the Apple marketing version when needed. The test target
does not use signing credentials. Upload is manual and does not submit to App Review; wait for
Apple processing, complete any export compliance prompt, then add the build to an internal group.
See [Apple's upload requirements](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds).

## First wired capture

On iPhone X, install the latest iOS 16 update and use a powered Lightning to USB 3 Camera
Adapter with a compatible USB Ethernet adaptor. Use the
[bench procedure](#prove-packet-delivery-on-the-bench) to qualify the phone and adaptor
for a field session. See [Apple's supported Ethernet adaptors](https://support.apple.com/en-us/111811).

1. Power the sensor separately. Connect the iPhone or iPad through a compatible wired
   Ethernet adaptor. Set a static Ethernet IPv4 address on the sensor subnet. **Automatic Ethernet**
   selects the address when iOS identifies a wired interface with one IPv4 address. If the direct
   link is unclassified or has multiple addresses, pick the device’s wired address from **Client IPv4**.
   Use **Refresh Addresses** after connecting the adaptor or **Enter manually** to type the address.
   Set the Pandar40P’s unicast destination to this IP. Match the sensor’s point UDP port:
   2369 for the usual velocity.report setup or 2368 for the Hesai factory default.
2. Set **Listen on UDP** to the sensor’s point port if it differs from the default. Check the
   **Packet arrival rate** chart before tapping **Start capture**. The app keeps preview counters
   in memory. Blue bars show preview traffic. Red bars show traffic arriving during a recording.
   The chart shows up to five seconds of arrival rates in completed 100 ms slots aligned to the
   local clock. Tap the chart to inspect a slot. Faint horizontal marks show an observed zero.
   Blank slots are gaps in listening. The chart scale leaves 8% above the highest visible bar
   and falls gradually after a peak leaves the chart. The **Live estimate** dial shows the most
   recent 100 ms of traffic, including a weighted share of the preceding slot when listening was
   continuous. It displays compact rates such as 314, 1.4k and 14k.
   **UDP payload size** filters the chart by datagram payload bytes. **Other sizes** groups sizes
   beyond the limit of 16 individually tracked sizes in a preview session.
   Tap **Start capture** once you see the expected traffic. The recorder writes valid Pandar40P
   point packets in small batches to a dated folder on the device’s internal storage.
   The payload-size filter affects the chart only. You can start without selecting a folder.
   Allow Local Network access if iOS or iPadOS prompts.
3. Tap **Stop capture**, then choose **Stop and save** or **Keep recording**.
   Open a part from the saved run if the app created multiple files.
   Capture details checks the PCAP. Tap **Save a Copy to Files…**, choose a destination,
   and tap **Save**. The original stays in **Captures**.
   If the export is cancelled or the destination fails, reopen the capture and try again.
   You can also copy it directly from the dated folder in Files under **On My iPhone** or
   **On My iPad** → **p-Capture**.
4. Replay the file in velocity.report on the matching UDP port. Headers are reconstructed
   Ethernet/IPv4/UDP. Each PCAP record uses the kernel's socket timestamp when available.
   Otherwise the app records the time it read the datagram. The UDP payload retains the
   sensor's own timestamp and optional sequence bytes.

## Transfer and delete captures by date

Each run saves directly under **p-Capture** in a `yyyy-mm-dd` folder named for the device’s
local date when the run started. All parts of a run that crosses midnight stay in that folder.

On a Mac, connect the device, select it in Finder, open **Files**, and expand **p-Capture**.
Each day is a separate item. Drag a day to the Mac to copy it. To remove a day from the device,
select it and press Command-Delete after checking the copy. Stop recording before transferring
or deleting the current day. [Finder File Sharing](https://support.apple.com/en-gb/119585)

In p-Capture, open a day under **Captures**, then open a file (or a part of a split run) and tap
**Delete File…**. Use **Delete Day…** only after verifying the copied folder. Bulk deletion is
blocked when the displayed day still includes legacy files outside its dated folder, or when
the file list changes after the confirmation is opened.

## Update recordings from older versions

Open p-Capture after updating. It moves recordings from its earlier **Captures** folder into
the new date folders. It uses the capture start time in the recorder’s filename, including for
interrupted and recovered files. The recorded time is converted to the device’s current time
zone. Files with no recognised recorder timestamp use their file modification date. Split
captures keep their part order and saved run duration.

The first p-Capture builds used the separate **velocity.report** app container. Stop any older
recording, then **copy**, not move, its **Captures** folder out through Files or Finder File
Sharing. To inspect a capture without importing it, open the exported file with
**Open Capture from Files…**. To organise the old runs in p-Capture, copy the folder into the
top level of **p-Capture** and reopen the app. If p-Capture already has a **Captures** folder,
do not replace it. Back up both folders before reconciling filenames. Verify the dated folders
and split-run summaries against the export before removing the old app or its files. If a filename already exists in its date folder,
p-Capture leaves the conflicting original in **Captures** and still moves other recordings.

## Discover and record another UDP stream

1. Select the device’s local IPv4 address and tap **Listen on UDP**. Enter one UDP port or
   enter the first and last of up to 32 consecutive ports, then tap **Apply**. The app reports
   ports it could not bind and listens on the available ports in that range.
2. Open **Observed UDP streams** and choose **Last 5 seconds** for active traffic or
   **Last 5 minutes** for intermittent sources. Each row shows the sender’s IPv4 address and
   the destination port. The list keeps up to 64 recent streams from datagrams sent to the app’s
   listeners.
3. Tap a row to select its source IPv4 and destination port. If you know those values, enter
   them through **Record from**. For a range, choose a destination before starting. A blank
   **Source IPv4** records from the first matching sender on that port. The app remembers
   one selection. Set **Packets to save** to **UDP datagrams** for a general UDP stream.
4. Tap **Start capture**. The app uses the open listener and saves the selected datagrams
   with their original payloads and UDP ports. Observed streams stay visible independently
   of the recording filter.

## Read capture status

The status banner stays visible as you scroll. Blue indicates that the app is arming or ready.
Red indicates recording or saving. Amber marks an interruption or a capture that needs attention.
During recording, **Elapsed** measures the run time. **Last packet** shows how recently the
recorder accepted a packet. **Steady traffic** tracks a stretch of accepted packets with gaps
shorter than five seconds. When you see **No matching packets in the last 5 seconds**, the next
accepted packet starts a new stretch.
On wider iPad layouts, capture controls and live readings appear side by side.

### Distinguish a late read from missing packets

Open **Current run → Timing and buffer** while recording or after stopping.

- **Write buffer** shows how many bytes are waiting for the writer, including work in
  progress. **Peak buffered** retains the highest reading, even after the writer catches
  up. The socket reader continues during file changes and storage flushes. If the queue
  fills, recording stops with a warning and the writer drains the accepted records.
- **Longest receive gap** measures the longest interval between reads of accepted
  datagrams. A quiet sensor can cause a long gap. **Longest socket delay** measures the
  longest wait between a kernel timestamp and the app reading that packet. The latter
  requires kernel timestamps and can be affected by a device clock adjustment.
- **Arrival jitter** smooths the absolute difference between successive arrival
  intervals. It starts after three packets and restarts if the timestamp source changes
  or the clock steps backwards. **Kernel timestamps** and **App timestamps** count
  records from each source. Classic PCAP has no per-record flag to distinguish them.
- **Estimated missing packets** counts skipped Pandar sequence numbers and gives
  credit for late packets up to 4,096 positions behind the highest sequence reached.
  **Forward sequence gaps** counts all skipped numbers, including those later received.
  **Non-forward sequences** includes both duplicates and late arrivals.

For example, receiving 10, 12, 11 gives one forward gap and zero estimated missing
packets. A sensor restart or a very late arrival can distort the estimate. A gap in
receive times alone cannot establish packet loss. For an independent check, use the
[mirror procedure](#prove-packet-delivery-on-the-bench).

## Copy finished parts during a recording

With five-minute splitting enabled, **Completed capture parts** shows saved parts while the
next part records. **Verified** means the app checked the local PCAP structure, byte count
and packet count and calculated the displayed SHA-256. Choose **Copy part to Files…** for
one part or **Copy all verified parts to Files…** for the verified group. In the Files picker,
choose a destination such as **On My iPad** or **iCloud Drive**. The originals stay in
**Captures**. Each new part becomes eligible after the recorder finishes saving it.

## Storage, interrupted recordings and validation

- By default, the app closes each PCAP part after five minutes while the same UDP listener keeps
  running. The next part starts with the next valid packet, so quiet periods do not create empty
  files. **Captures** groups the numbered parts under one run and shows the elapsed time from Start
  to Stop. Open the group to inspect, recover or export its parts in order. The list marks known
  missing parts and estimates the duration if an interruption prevented saving the final duration.
  To make one continuous file, turn off **Split every five minutes** in **Capture settings** before
  you start. The file then grows until you stop or reach the storage reserve, and opening or
  transferring a very large file can hit memory or file-size limits.
- The app requests that the display stay awake while it is in the foreground, on external power
  or battery, including when Low Power Mode is enabled. It releases that request when backgrounded.
  Test display behaviour on the actual device in Low Power Mode before a field session.
- Expand **Storage** to compare **Available for recording** with **Filesystem free space**.
  The first figure is Apple's volume estimate for user-requested writes to the capture storage.
  The second reports free blocks on that filesystem. The figures can differ as the system
  manages storage. The recorder falls back to the filesystem reading when the estimate is unavailable.
  [Apple's guidance on checking volume capacity](https://developer.apple.com/documentation/foundation/checking-volume-storage-capacity)
  **Space before cutoff** excludes a 128 MiB reserve. **Time to storage stop** uses the most recent
  measured write rate and appears once packets arrive. Storage can change between checks, and a
  write can fail before the estimate reaches zero. Look in **Captures** for an interrupted recording.
- The recorder requests a storage flush about once per second when new packets have been written.
  **Checkpointed packets** counts the records covered by the last successful flush. Moving the app
  to the background stops the listener and requests an orderly save if recording. The main screen keeps
  the interruption notice across relaunches. Start a new capture on return. After a crash or power loss, open the interrupted
  recording and tap **Recover complete packets…** to turn its readable prefix into a recovered
  PCAP. Recovery removes an unfinished final record and preserves complete records. Apple describes
  [forced flushes as best effort](https://developer.apple.com/documentation/xcode/reducing-disk-writes).
  The time between checkpoints is a target for reducing loss. The loss window during a physical
  power interruption still needs bench measurement.
- Open a saved capture or tap **Open Capture from Files…** to inspect a classic `.pcap` or a
  Wireshark `.pcapng` in place. Capture details show structural validation, the packet count,
  the first and last packet timestamps in UTC, and a packet-arrival rate chart. PCAPNG files can
  contain multiple interfaces with different timestamp resolutions. Packets without timestamps
  count towards the total and are listed separately. Chart bins widen for long captures and
  include empty intervals. Recordings made by the app save as classic `.pcap`.

## Prove packet delivery on the bench

Start the Mac mirror capture before the app and stop it afterwards. Mirror the
sensor's switch port onto the Mac and select the wired interface and matching unicast
destination, e.g.:

```sh
sudo tcpdump -i enX -n -s 0 -w hesai-reference.pcap 'udp and dst host 192.168.1.100 and dst port 2369'
```

Enable a sensor sequence number in **every** point packet and use one sensor, without a
restart during a run. Record dual-return for ten minutes at each of 10 Hz and 20 Hz; reserve
at least 3 GB per run. Confirm zero reference-kernel drops and continuous mirror sequence
numbers before treating the Mac trace as a reference. Compare the app and mirror over the
same first-to-last sequence span: count missing, duplicate and out-of-order packets and
compare UDP payload bytes for matched sequences. Do not line up on host timestamps.
Check the live estimate against the complete sequence comparison. Unnumbered packets
cannot prove delivery.
Include an interrupted run on each device and adaptor combination you plan to use in the field.
Compare the last checkpoint shown on screen, the
recovered packet count and final timestamp against the mirror. Record the interruption method
alongside the result. An orderly background save and a sudden power interruption exercise
different paths.
For split recordings, compare sequence numbers across each file boundary as well as within parts.
