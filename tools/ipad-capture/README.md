# velocity.report for iPhone and iPad

A foreground field recorder for the Hesai Pandar40P on iOS and iPadOS 17 or later. It binds
an IPv4 UDP socket to the device’s wired address and the selected sensor point port, accepts Pandar40P
point packets from one sender, and writes batched classic PCAP internally. No server,
sensor control, GPS packet capture, arbitrary interface sniffing, or external-drive
streaming. The SwiftUI shell stays separate from the UDP recorder and PCAP encoding.
The Captures directory is excluded from device backups. Export files you want to keep.

**velocity.report p-Capture** owns live recording. Open a closed capture in the
[separate perception app](../ios-perception/README.md) for inspection. The
[mobile architecture decision](../../docs/ui/ios-capture-and-perception.md) keeps the
recorder independently installable and gates engine integration on physical iPhone replay.

## Build and TestFlight

Open the shared **VelocityReport** scheme in Xcode, or run these from the repository root:

| Target                | Result                                             |
| --------------------- | -------------------------------------------------- |
| `make test-ios`       | Native macOS UDP preview, PCAP and PCAPNG checks   |
| `make test-ios-ui`    | iPad simulator preview, capture and Files export   |
| `make build-ios`      | Unsigned iPhone and iPad simulator build           |
| `make archive-ios`    | Signed release archive without upload              |
| `make testflight-ios` | Signed archive and internal-only TestFlight upload |

The **VelocityReport** target now builds the recorder as **`report.velocity.pcapture`**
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

1. Power the sensor separately. Connect the iPhone or iPad through a compatible wired
   Ethernet adaptor. Set a static Ethernet IPv4 address on the sensor subnet. **Automatic Ethernet**
   selects the address when iOS identifies a wired interface with one IPv4 address. If the direct
   link is unclassified or has multiple addresses, pick the device’s wired address from **Client IPv4**.
   Use **Refresh Addresses** after connecting the adaptor or **Enter manually** to type the address.
   Set the Pandar40P’s unicast destination to this IP. Match the sensor’s point UDP port:
   2369 for the usual velocity.report setup or 2368 for the Hesai factory default.
2. Check the **Packet arrival rate** chart before tapping **Start capture**. The app listens on the
   selected destination UDP port and keeps preview counters in memory. Blue bars show preview
   traffic. Red bars show traffic arriving during a recording. Select **5 s** for approximately one
   minute or **10 s** for two minutes. Bins align to local wall-clock boundaries and the latest bin
   updates as packets arrive. Tap the chart to inspect the number of packets in an interval.
   **UDP payload size** filters the chart by datagram payload bytes. **Other sizes** groups sizes
   beyond the limit of 16 individually tracked sizes in a preview session.
   Tap **Start capture** once you see the expected traffic. The recorder writes valid Pandar40P
   point packets in small batches to its **Captures** folder on the device’s internal storage.
   The chart filter affects the preview display only. You can start without selecting a folder.
   Allow Local Network access if iOS or iPadOS prompts.
3. Tap **Stop and save**. Open a part from the saved run if the app created multiple files.
   Capture details checks the PCAP. Tap **Save a Copy to Files…**, choose a destination,
   and tap **Save**. The original stays in **Captures**.
   If the export is cancelled or the destination fails, reopen the capture and try again.
   You can also copy it directly in Files from **On My iPhone** or **On My iPad** → the recorder’s
   app folder → **Captures**. [Finder File Sharing](https://support.apple.com/en-gb/119585) can copy
   the same folder over USB.
4. Replay the file in velocity.report on the matching UDP port. Headers are reconstructed
   Ethernet/IPv4/UDP. The PCAP records userspace receive times and preserves UDP payloads,
   including sensor timestamps and optional sequence bytes.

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
  The first figure is Apple's volume estimate for user-requested writes to the Captures folder.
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
The app's forward-gap counter is a live hint, not a reconciled loss measure; duplicate and
late packets both increment the non-forward counter. Unnumbered packets cannot prove delivery.
Include an interrupted run on each device and adaptor combination you plan to use in the field.
Compare the last checkpoint shown on screen, the
recovered packet count and final timestamp against the mirror. Record the interruption method
alongside the result. An orderly background save and a sudden power interruption exercise
different paths.
For split recordings, compare sequence numbers across each file boundary as well as within parts.
