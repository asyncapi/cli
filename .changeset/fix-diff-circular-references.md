---
"@asyncapi/diff": patch
"@asyncapi/cli": patch
---

Fix `asyncapi diff` crashing when a document contains a recursive schema, and report a changed `Date` value as a single edit.
