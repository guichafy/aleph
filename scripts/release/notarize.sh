#!/bin/bash
set +x
set -euo pipefail
umask 077

: "${APPLE_API_KEY_BASE64:?Missing notarization key}"
: "${APPLE_API_KEY_ID:?Missing notarization key ID}"
: "${APPLE_API_ISSUER_ID:?Missing notarization issuer}"
export -n APPLE_API_KEY_BASE64 APPLE_API_KEY_ID APPLE_API_ISSUER_ID
work=$(mktemp -d "${RUNNER_TEMP:?}/notary.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' INT TERM HUP
printf '%s' "$APPLE_API_KEY_BASE64" | base64 -D > "$work/auth.p8"
ditto -c -k --sequesterRsrc --keepParent "$RUNNER_TEMP/input/Aleph.app" "$work/submission.zip"
# Do not print Apple's raw diagnostics, URLs or authentication arguments.
if ! xcrun notarytool submit "$work/submission.zip" --wait --timeout 45m \
  --key "$work/auth.p8" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER_ID" \
  --output-format json > "$work/result.json" 2>"$work/error"; then
  echo "Apple submission failed or timed out. Check private notarytool history." >&2
  exit 1
fi
if [[ "$(plutil -extract status raw "$work/result.json")" != Accepted ]]; then
  echo "Apple did not accept this build. Check private notarytool history." >&2
  exit 1
fi
