---
"@asyncapi/bundler": patch
---

Rewrite preserved AsyncAPI v3 reference slots (`operations.*.channel`, `operations.*.messages`, `operations.*.reply.channel`, `operations.*.reply.messages`, and `channels.*.servers`) to local bundled JSON pointers and hoist unreferenced external targets so bundled documents remain self-contained and valid.
