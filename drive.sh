#!/bin/bash
# Autonomous run: one brief, fresh Pi session after each one ends, until STATUS.md says DONE or the time cap.
set -u; cd "$(dirname "$0")"; mkdir -p logs
CAP=${CAP:-36000}; T0=$(date +%s); n=0
PI="env PI_LOCAL_KEEP=1 pi-local -p --mode json --thinking medium"
while [ $(( $(date +%s) - T0 )) -lt "$CAP" ]; do
  n=$((n+1)); s=$(date +%s)
  if [ $n -eq 1 ]; then MSG="Build the game in BRIEF.md. Follow AGENTS.md. Start by writing a plan in STATUS.md."
  else MSG="Continue building the game in BRIEF.md. Follow AGENTS.md: read STATUS.md and the git log, test the current index.html in the browser, then fix or build the next most important thing."; fi
  timeout 3600 $PI "$MSG" > logs/s$n.jsonl 2> logs/s$n.err
  echo "session $n: exit $? in $(( $(date +%s)-s ))s, total $(( ($(date +%s)-T0)/60 )) min, commits $(git rev-list --count HEAD 2>/dev/null)" | tee -a logs/summary.txt
  git add -A >/dev/null 2>&1; git commit -qm "driver: end of session $n" >/dev/null 2>&1
  head -1 STATUS.md | grep -qx "DONE" && { echo "DONE after $n sessions" | tee -a logs/summary.txt; break; }
done
echo "=== end $(date +%H:%M) after $(( ($(date +%s)-T0)/60 )) min" | tee -a logs/summary.txt
