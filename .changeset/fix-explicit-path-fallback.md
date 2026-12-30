---
'@asyncapi/cli': patch
---

fix: prevent `load()` from falling back to auto-detected `./asyncapi.{json,yml,yaml}` when an explicit file path, URL, or context name fails to load.
