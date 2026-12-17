---
"@asyncapi/cli": patch
"@asyncapi/bundler": patch
---

Fix `POST /v1/bundle` inline document handling, optional `base` validation, and `400` client error mapping, and remove `process.chdir()` mutations while supporting Windows path separators and `Object.create(null)` objects in `@asyncapi/bundler`.
