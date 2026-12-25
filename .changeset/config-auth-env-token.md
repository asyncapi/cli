---
"@asyncapi/cli": patch
---

fix: resolve `$VAR` / `${VAR}` auth tokens from the environment at runtime and preserve `=` characters in `--header` values for `config auth add`
