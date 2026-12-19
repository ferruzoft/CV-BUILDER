#!/usr/bin/env bash
# PreToolUse(Bash) hook: blocks `git commit` when a file git would version contains the owner's private CV
# data (npm run check:privacy). Exit 2 blocks the tool call; stderr goes to Claude.
# The settings `if` filter is best-effort, so the command is checked here too.

input="$(cat)"
cmd="$(printf '%s' "$input" | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{try{const j=JSON.parse(s);process.stdout.write(String((j.tool_input&&j.tool_input.command)||''))}catch(e){}})")"

case "$cmd" in
  *"git commit"*) ;;
  *) exit 0 ;;
esac

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
if ! out="$(node scripts/check-privacy.mjs 2>&1)"; then
  {
    echo "Commit blocked by check:privacy (private CV data in versioned files, or the check's self-test failed)."
    echo "$out"
    echo "Replace private values with fictitious data (fixtures/cv-fixture.json style), then commit again."
  } >&2
  exit 2
fi
exit 0
