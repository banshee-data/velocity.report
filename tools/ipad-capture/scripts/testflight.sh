#!/usr/bin/env bash
set -euo pipefail

project="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo="$(git -C "$project" rev-parse --show-toplevel)"
version="${1:?Pass the repository version}"
mode="${2:-upload}"
APPLE_TEAM_ID="${APPLE_TEAM_ID:-5S9QWG46BV}"
IOS_BUNDLE_ID="${IOS_BUNDLE_ID:-report.velocity.pcapture}"

[[ "$mode" == upload || "$mode" == archive ]] || { echo "Expected upload or archive." >&2; exit 2; }
if [[ "$IOS_BUNDLE_ID" == report.velocity ]]; then
    echo "report.velocity is reserved for Perception. Use report.velocity.pcapture for p-Capture." >&2
    exit 2
fi
if [[ ! "$IOS_BUNDLE_ID" =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ||
      ! "${APPLE_TEAM_ID}" =~ ^[A-Z0-9]{10}$ ]]; then
    echo "Use a valid p-Capture bundle ID and its Apple developer team ID." >&2
    exit 2
fi
[[ -z "$(git -C "$repo" status --porcelain)" ]] || {
    echo "TestFlight needs a clean checkout so the build stamp identifies the source." >&2
    exit 2
}
marketing="${IOS_MARKETING_VERSION:-${version%%-*}}"
[[ "$marketing" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
    echo "Set IOS_MARKETING_VERSION to three numeric components." >&2
    exit 2
}
sha="$(git -C "$repo" rev-parse HEAD | cut -c1-7)"
epoch="$(date +%s)"
utc="$(date -u -r "$epoch" '+%Y-%m-%dT%H:%M:%SZ')"
# Three numeric components, monotonically increasing per UTC minute.
# 2020-01-01 Unix epoch = 1577836800.
day=$(( (epoch - 1577836800) / 86400 ))
minute=$(( (epoch % 86400) / 60 ))
build="${IOS_BUILD_NUMBER:-$day.$((minute / 100)).$((minute % 100))}"
[[ "$build" =~ ^[1-9][0-9]{0,3}(\.[0-9]{1,2}){0,2}$ ]] || {
    echo "Set IOS_BUILD_NUMBER to a valid, unused Apple build number." >&2
    exit 2
}
xcversion="$(xcodebuild -version | awk 'NR == 1 {print $2}')"
[[ "${xcversion%%.*}" =~ ^[0-9]+$ ]] && (( ${xcversion%%.*} >= 26 )) || {
    echo "Select Xcode 26 or newer." >&2
    exit 2
}
auth=()
if [[ -n "${ASC_KEY_PATH:-}${ASC_KEY_ID:-}${ASC_ISSUER_ID:-}" ]]; then
    [[ -f "${ASC_KEY_PATH:-}" && -n "${ASC_KEY_ID:-}" && -n "${ASC_ISSUER_ID:-}" ]] || {
        echo "Set ASC_KEY_PATH, ASC_KEY_ID and ASC_ISSUER_ID together." >&2
        exit 2
    }
    auth=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID"
        -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi
output="$(mktemp -d "${TMPDIR:-/tmp}/velocity-ios.XXXXXXXX")"
archive="$output/p-Capture.xcarchive"
cat > "$output/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
    <key>method</key><string>app-store-connect</string>
    <key>destination</key><string>upload</string>
    <key>teamID</key><string>$APPLE_TEAM_ID</string>
    <key>signingStyle</key><string>automatic</string>
    <key>manageAppVersionAndBuildNumber</key><false/>
    <key>testFlightInternalTestingOnly</key><true/>
</dict></plist>
PLIST
echo "p-Capture ${version}+${sha}+${utc} (Apple ${marketing} build ${build})"
echo "Archive: $archive"
# macOS still ships Bash 3.2: with nounset, use the conditional array expansion for no credentials.
xcodebuild -project "$project/p-Capture.xcodeproj" -scheme p-Capture \
    -configuration Release -destination 'generic/platform=iOS' -archivePath "$archive" \
    -allowProvisioningUpdates ${auth[@]+"${auth[@]}"} \
    "PRODUCT_BUNDLE_IDENTIFIER=$IOS_BUNDLE_ID" "DEVELOPMENT_TEAM=$APPLE_TEAM_ID" \
    "MARKETING_VERSION=$marketing" "CURRENT_PROJECT_VERSION=$build" \
    "VELOCITY_REPO_VERSION=$version" "VELOCITY_GIT_SHA=$sha" "VELOCITY_BUILD_UTC=$utc" archive

info="$archive/Products/Applications/p-Capture.app/Info.plist"
assert_stamp() {
    local key="$1" expected="$2" actual
    actual="$(/usr/libexec/PlistBuddy -c "Print :$key" "$info")"
    [[ "$actual" == "$expected" ]] || { echo "Archive stamp mismatch: $key" >&2; exit 1; }
}
assert_stamp CFBundleDisplayName p-Capture
assert_stamp CFBundleIdentifier "$IOS_BUNDLE_ID"
assert_stamp CFBundleShortVersionString "$marketing"
assert_stamp CFBundleVersion "$build"
assert_stamp VelocityRepoVersion "$version"
assert_stamp VelocityGitSHA "$sha"
assert_stamp VelocityBuildUTC "$utc"
[[ "$(/usr/bin/plutil -extract UIDeviceFamily json -o - "$info")" == '[1,2]' ]] || {
    echo "Archive must support both iPhone and iPad." >&2
    exit 1
}

if [[ "$mode" == upload ]]; then
    xcodebuild -exportArchive -archivePath "$archive" -exportPath "$output/export" \
        -exportOptionsPlist "$output/ExportOptions.plist" -allowProvisioningUpdates ${auth[@]+"${auth[@]}"}
    echo "Upload sent. Check App Store Connect for processing and internal tester availability."
fi
