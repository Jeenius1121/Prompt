#!/usr/bin/env bash
# Usage: scripts/ci-run.sh "<step name>" <command> [args...]
#
# Runs the command and, if it fails, repeats the end of its output as a GitHub error annotation,
# so the cause can be read from the check run (annotations API) without opening the full log.
set -uo pipefail
name="$1"
shift
log="$(mktemp)"
"$@" 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if [ "$status" -ne 0 ]; then
  message="$(tail -n 60 "$log" | tr -d '\r' | sed -e 's/%/%25/g' | awk 'BEGIN { ORS = "%0A" } { print }')"
  echo "::error title=${name} (exit ${status})::${message}"
fi
rm -f "$log"
exit "$status"
