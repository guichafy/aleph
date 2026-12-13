#!/bin/bash
set -euo pipefail

fail() { echo "$1" >&2; exit 1; }

version=${1:?Missing version}
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$version" == "${ALEPH_RELEASE_VERSION:?}" ]] || fail "Release version changed"
[[ "${ALEPH_RELEASE_DIGEST:?}" =~ ^[a-f0-9]{64}$ ]] || fail "Missing or invalid artifact digest"
zip="aleph-$version-macos-arm64.zip"
archives=(aleph-*-macos-arm64.zip)
[[ ${#archives[@]} == 1 && -f "$zip" && ! -L "$zip" ]] || fail "Expected one regular release ZIP"
echo "$ALEPH_RELEASE_DIGEST  $zip" | shasum -a 256 -c -

# semantic-release repeats this immediately before tagging, after the smoke tests.
if [[ ${2:-} == --check-digest ]]; then exit 0; fi
dir="${RUNNER_TEMP:?}/verified"
mkdir "$dir"
ditto -x -k "$zip" "$dir"
app="$dir/Aleph.app"
[[ "$(plutil -extract CFBundleVersion raw "$app/Contents/Info.plist")" == "$version" ]] || fail "ZIP contains the wrong app version"
codesign --verify --deep --strict -R='identifier "com.ptolomeu.app" and anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$app"
xcrun stapler validate "$app"
spctl --assess --type execute "$app"
