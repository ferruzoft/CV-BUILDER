#!/usr/bin/env bash
# Builds an unpacked app for the current OS, runs the whole E2E suite against it, then removes it.
# Usage: package-e2e.sh [playwright args…]   (run from the repository root)
#   e.g. package-e2e.sh tests/e2e/structure.spec.ts --repeat-each=3   to chase a flaky test
set -euo pipefail

root="$(pwd)"
if [[ ! -f "$root/electron-builder.yml" ]]; then
  echo "Run this from the repository root." >&2
  exit 1
fi

# Its own folder, the only one it deletes: release/<version>/ may hold installers that were published.
out="release/e2e-test"

npm run build >/dev/null

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) target=(--win dir --x64) ;;
  Darwin*) target=(--mac dir) ;;
  *) target=(--linux dir) ;;
esac
# A test build, never published: normal `npm run build` (test hooks on) and the Node inspector fuse on, which
# Playwright needs to attach. Releases ship with both off (`npm run dist:*`, scripts/check-release.mjs; ADR 0035).
npx electron-builder "${target[@]}" -c.electronFuses.enableNodeCliInspectArguments=true \
  -c.directories.output="$out" --publish never >/dev/null

exe=""
for candidate in \
  "$out/win-unpacked/CV Builder.exe" \
  "$out/mac-universal/CV Builder.app/Contents/MacOS/CV Builder" \
  "$out/mac/CV Builder.app/Contents/MacOS/CV Builder" \
  "$out/mac-arm64/CV Builder.app/Contents/MacOS/CV Builder" \
  "$out/linux-unpacked/cv-builder"; do
  if [[ -e "$candidate" ]]; then exe="$root/$candidate"; break; fi
done
if [[ -z "$exe" ]]; then
  echo "Packaged executable not found under $out" >&2
  exit 1
fi

echo "Resources:"; ls "$(dirname "$exe")/resources" 2>/dev/null || true
status=0
CV_BUILDER_E2E_EXECUTABLE="$exe" npx playwright test "$@" || status=$?
rm -rf "$out"
exit "$status"
