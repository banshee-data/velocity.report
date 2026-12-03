# velocity.report for iPad

A foreground, one-screen field recorder for the Hesai Pandar40P. It binds an IPv4 UDP
socket to the iPad's wired address and the selected sensor point port, accepts Pandar40P
point packets from one sender, and writes batched classic PCAP internally. No server,
sensor control, GPS packet capture, arbitrary interface sniffing, or external-drive
streaming. The SwiftUI shell stays separate from the UDP recorder and PCAP encoding.
The Captures directory is excluded from device backups; export files you want to keep.

The product is the velocity.report field app, not a fork of VelocityVisualiser. A future
embedded analysis engine and a user-controlled server should process the same captures and
produce the same review artifacts. First qualify capture, then measure replay parity on a
real iPad before running the tracker alongside capture.

## Build and TestFlight

Open the shared **VelocityReport** scheme in Xcode, or run these from the repository root:

| Target                | Result                                             |
| --------------------- | -------------------------------------------------- |
| `make test-ios`       | Native macOS UDP loopback and PCAP checks          |
| `make build-ios`      | Unsigned iPad simulator build                      |
| `make archive-ios`    | Signed release archive without upload              |
| `make testflight-ios` | Signed archive and internal-only TestFlight upload |

For signing, use Xcode 26 or newer. Register the explicit bundle ID **`report.velocity`**
(or choose another and pass it consistently) and create the matching iOS app record in
App Store Connect. Sign into the correct developer team in Xcode, or provide an approved
App Store Connect team key through `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID`.
The signing target defaults to developer team `5S9QWG46BV`. Set `APPLE_TEAM_ID` to use a
different team. Keep the private key outside Git and out of chat. Run from a clean checkout:

```sh
IOS_BUNDLE_ID=report.velocity make testflight-ios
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

1. Power the sensor separately. Connect the iPad through a USB-C Ethernet adaptor; set a
   static iPad Ethernet IPv4 on the sensor subnet (and enter that same address in the app).
   Set the Pandar40P's unicast destination to this IP. Match the sensor's point UDP port:
   2369 for the usual velocity.report setup or 2368 for the Hesai factory default.
2. Start capture and check the receive and write counters. Stay in the foreground. The app
   prevents auto-lock while recording. Allow Local Network access if iPadOS prompts.
3. Tap **Stop and save**. Only **Saved · file closed** means the file was flushed, closed and
   renamed. Export with **Share saved PCAP**, or copy it from Files → On My iPad →
   velocity.report → Captures. Failed or interrupted recordings retain a `.partial` suffix.
4. Replay the file in velocity.report on the matching UDP port. Headers are reconstructed
   Ethernet/IPv4/UDP, not wire evidence. The PCAP timestamp is iPad userspace receive time;
   payloads, including sensor timestamps and optional sequence bytes, are unchanged.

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
A nominally closed file or a successful loopback does not establish lossless field capture.
