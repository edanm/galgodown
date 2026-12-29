#!/bin/sh
# Run many tune.cjs configurations at once. Each argument is one set of env assignments.
d=$(mktemp -d); i=0
for c in "$@"; do i=$((i+1)); (eval "env $c node $(dirname "$0")/tune.cjs ${N:-40} ${SIZE:-battle}" | sed "s|^|$c :: |" > $d/$(printf %03d $i)) & done
wait; cat $d/*; rm -r $d
