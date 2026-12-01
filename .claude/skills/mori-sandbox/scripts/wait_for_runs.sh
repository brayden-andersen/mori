#!/usr/bin/env bash
# Print the GitHub Actions runs for one commit until all of them have finished.
#
#   bash .claude/skills/mori-sandbox/scripts/wait_for_runs.sh <sha-prefix> [branch]
#
# Meant for the Monitor tool after a deploy: each change of state is printed once, then "DONE".
# Branch defaults to the Pages branch. Every run's conclusion is printed, including failures, so a
# red run is never mistaken for silence. Uses the public GitHub API (no token needed for a public repo).
sha="${1:?usage: wait_for_runs.sh <sha-prefix> [branch]}"
branch="${2:-claude/festive-allen-tw9q27}"
repo="brayden-andersen/mori"
prev=""
while true; do
  s=$(curl -s "https://api.github.com/repos/$repo/actions/runs?branch=$branch&per_page=10" | python3 -I -c "
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
for r in d.get('workflow_runs', []):
    if r['head_sha'].startswith(sys.argv[1]):
        print(f\"{r['name']} ({r['event']}): {r['status']} {r['conclusion']}\")
" "$sha" || true)
  if [ "$s" != "$prev" ]; then echo "$s"; prev="$s"; fi
  if [ -n "$s" ] && ! echo "$s" | grep -qE "queued|in_progress|waiting|pending|requested"; then echo DONE; break; fi
  sleep 30
done
