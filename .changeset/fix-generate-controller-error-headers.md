---
"@asyncapi/cli": patch
---

fix(api): defer ZIP archive streaming in `POST /v1/generate` until generation succeeds so error responses return JSON headers instead of `application/zip`
