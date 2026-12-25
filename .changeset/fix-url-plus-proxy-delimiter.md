---
"@asyncapi/cli": patch
---

fix: preserve `+` in URL paths and query strings by passing proxy URLs explicitly to `Specification.fromURL()` instead of splitting on `+`
