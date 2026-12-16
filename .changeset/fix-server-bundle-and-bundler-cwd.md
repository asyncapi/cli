---
"@asyncapi/cli": patch
"@asyncapi/bundler": patch
---

Fix `POST /v1/bundle` inline document handling and optional `base` validation, and restore `process.cwd()` on errors and Windows separator paths in `@asyncapi/bundler`.
