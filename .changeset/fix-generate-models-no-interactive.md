---
"@asyncapi/cli": patch
---

fix(generate): negate `flags['no-interactive']` in `generate models` so `--no-interactive` disables interactive mode instead of enabling it, and avoid writing a literal `./stdout` directory when no output directory is specified
