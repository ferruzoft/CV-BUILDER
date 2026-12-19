#!/usr/bin/env bash
# Stop hook: when there are uncommitted changes in code, run the fast checks (format, lint,
# typecheck, unit tests — about a minute). On failure exit 2 so Claude keeps working with the
# reason. The full `npm run verify` (build + E2E) stays in the verify skill.

input="$(cat)"
active="$(printf '%s' "$input" | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{try{process.stdout.write(String(JSON.parse(s).stop_hook_active===true))}catch(e){process.stdout.write('false')}})")"
# Already continuing because of this hook: do not loop.
[ "$active" = "true" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
changes="$(git status --porcelain -- src tests themes fixtures scripts 2>/dev/null)"
[ -z "$changes" ] && exit 0

failed=0
report=""
run() {
  local output
  if ! output="$("$@" 2>&1)"; then
    failed=1
    report+=$'\n'"== FAILED: $*"$'\n'"$(printf '%s\n' "$output" | tail -n 25)"
  fi
}

run npx prettier --check src tests themes fixtures scripts
run npx eslint . --max-warnings=0
run npm run --silent typecheck
run npx vitest run

if [ "$failed" -ne 0 ]; then
  echo "Quick checks failed on uncommitted changes (fix them, or tell the user why they are expected):$report" >&2
  exit 2
fi
exit 0
