#!/bin/sh
# All three board sizes in parallel
for s in skirmish battle war; do node "$(dirname "$0")/tune.cjs" ${1:-40} $s & done; wait
