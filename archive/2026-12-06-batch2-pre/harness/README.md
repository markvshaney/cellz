Measurement tools, not a contract: they assert the numbers `Cellz-DESIGN.md` states, so rename internals freely and fix these in the same change.

Exit-code convention: every suite (`conformance.js`, `pref.js`, `ui.js`) ends with `process.exit(fail ? 1 : 0)`, so a failed assertion exits nonzero and `a && b && c` chains stop. `conformance.js` documents this with a self-test: it re-runs itself with `CELLZ_SELFTEST_FAIL=1`, which adds one deliberate failing assertion, and asserts the child exits 1 and printed its FAIL line. (The deliberate FAIL appears only in that child run, never in yours.)
