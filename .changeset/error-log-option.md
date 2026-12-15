---
"@getvision/server": minor
---

Add `vision.errorLog` to control what the global error hook writes to the console: `'summary'` (default), `'full'`, `'off'`, or a formatter `(ctx: ErrorLogContext) => string | null`. The default `'summary'` no longer writes the request payload that Elysia embeds in a `ValidationError` message — only each issue's path and message — and the trace error event follows the same rule. Set `errorLog: 'full'` to restore the 1.1.x output. `ErrorLogContext` and `ErrorLogFormatter` are exported.
