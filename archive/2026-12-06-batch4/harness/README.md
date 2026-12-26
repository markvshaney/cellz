Measurement tools, not a contract: they assert the numbers `Cellz-DESIGN.md` states, so rename internals freely and fix these in the same change.

Exit-code convention: every suite (`conformance.js`, `pref.js`, `ui.js`) ends with `process.exit(fail ? 1 : 0)`, so a failed assertion exits nonzero and `a && b && c` chains stop. `conformance.js` documents this with a self-test: it re-runs itself with `CELLZ_SELFTEST_FAIL=1`, which adds one deliberate failing assertion, and asserts the child exits 1 and printed its FAIL line. (The deliberate FAIL appears only in that child run, never in yours.)

`golden.js` is different in kind: it is a regression fingerprint, not a spec check. It replays seeds 1, 7, 42 (and two "poked" runs) for 300 simulated seconds, hashes the state, and compares with `golden.json`. A refactor must reproduce the hashes; `--capture` rewrites them and is for deliberate behaviour changes only. The seed API it relies on: `setSeed(n)` then `init()`.
