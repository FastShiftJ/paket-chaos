#!/bin/bash
# Alle Testfahrer parallel laufen lassen
O=$(mktemp -d); for d in vorsichtig normal tasten sprung wild; do npx -y tsx tests/probe.ts $d > $O/$d 2>&1 & done; wait
grep -h "Ruhe\|km/h\|Bremsen\|Schritt" $O/normal
for d in vorsichtig normal tasten sprung wild; do grep "^$d\|rror" $O/$d; done; rm -r $O
