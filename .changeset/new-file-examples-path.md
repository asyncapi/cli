---
'@asyncapi/cli': patch
---

Resolve `assets/examples/examples.json` from the package root so `asyncapi new --example` offers the bundled examples again, instead of looking for them inside the compiled command directory.
