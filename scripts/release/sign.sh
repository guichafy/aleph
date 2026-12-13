#!/bin/bash
set +x
set -euo pipefail

fail() { echo "$1" >&2; exit 1; }
umask 077

: "${APPLE_P12_BASE64:?Missing signing certificate}"
: "${APPLE_P12_PASSWORD:?Missing certificate password}"
: "${APPLE_TEAM_ID:?Missing Apple team}"
: "${ALEPH_RELEASE_VERSION:?Missing version}"
[[ "$APPLE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]] || fail "Invalid Apple team ID"
export -n APPLE_P12_BASE64 APPLE_P12_PASSWORD APPLE_TEAM_ID

app="${RUNNER_TEMP:?}/input/Aleph.app"
info="$app/Contents/Info.plist"
[[ -z "$(find "$app" -type l -print -quit)" ]] || fail "Unexpected symlink in bundle"
[[ "$(plutil -extract CFBundleIdentifier raw "$info")" == com.ptolomeu.app ]] || fail "Unexpected bundle ID"
[[ "$(plutil -extract CFBundleExecutable raw "$info")" == launcher ]] || fail "Unexpected launcher"
[[ "$(plutil -extract CFBundleVersion raw "$info")" == "$ALEPH_RELEASE_VERSION" ]] || fail "App version does not match plan"

work=$(mktemp -d "$RUNNER_TEMP/sign.XXXXXXXX")
keychain="$work/release.keychain-db"
original=()
while IFS= read -r item; do
  original+=("$item")
done < <(security list-keychains -d user | sed -E 's/^[[:space:]]*"//;s/"$//')
[[ -n "${original[0]:-}" ]] || exit 1
cleanup() {
  security list-keychains -d user -s "${original[@]}" || true
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
password=$(openssl rand -hex 32)
printf '%s' "$APPLE_P12_BASE64" | base64 -D > "$work/identity.p12"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 1800 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$work/identity.p12" -k "$keychain" -P "$APPLE_P12_PASSWORD" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" >/dev/null
# Trust evaluation must also find the G2 intermediate imported from the P12.
security list-keychains -d user -s "$keychain" "${original[@]}"
identity=$(security find-identity -v -p codesigning "$keychain" |
  awk -v team="($APPLE_TEAM_ID)" '/"Developer ID Application: / && index($0, team) { print $2 }')
[[ "$identity" =~ ^[[:xdigit:]]{40}$ ]] || { echo "Expected one valid Developer ID Application identity" >&2; exit 1; }

sign() {
  codesign --force --sign "$identity" --keychain "$keychain" --timestamp --options runtime "$@"
}
# The devkit also places native code under Resources. Sign it explicitly,
# then seal the whole bundle (including the main launcher) last.
for path in MacOS/{bspatch,zig-zstd,libasar.dylib,libElectrobunCore.dylib,libNativeWrapper.dylib} \
            Resources/{uninstall,app/native/liboverlay.dylib}; do
  sign "$app/Contents/$path"
done
sign --entitlements scripts/release/bun.plist "$app/Contents/MacOS/bun"
sign "$app"
codesign --verify --strict --deep "$app"
codesign --verify -R="anchor apple generic and certificate leaf[subject.OU] = \"$APPLE_TEAM_ID\" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists" "$app"
