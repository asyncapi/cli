---
'@asyncapi/cli': patch
---

Fix `asyncapi optimize --output=new-file` computing the output path from the last dot in the whole path. Extensionless names (`asyncapi`), dotfiles (`.asyncapi`) and files inside directories containing a dot (`v1.0/asyncapi`) now get `_optimized` appended to the file name stem, with the extension kept verbatim.
