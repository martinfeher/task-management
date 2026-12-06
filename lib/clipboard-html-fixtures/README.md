# External clipboard HTML fixtures

Representative `text/html` fragments from AI chat UIs and documentation pages.
Used by `npm run verify:clipboard-paste` to regression-test paste structure and color retention.

## Patterns

| Source | Wrapper | Syntax colors | Inline code |
|--------|---------|---------------|-------------|
| ChatGPT-style | Outer `div` → toolbar `div` (language label) + `pre` > `code` > colored `span`s | `span style="color: rgb(...)"` on tokens | Rare in message body |
| Claude-style | Similar nested `div`s with `pre`/`code` | Inline `color` on `span` | `code` with gray background in paragraphs |
| Gemini-style | `pre` with `code` and spans | Mixed `span` + `font color` | `code` pills in lists |
| Article / docs | `pre` + language chip row | Highlight.js-style spans | `code` with `background-color` in `p` |
| Google Docs | `<b>` wrapper + `<p>` / `<span style="color:…">` | Inline `color` on span or paragraph | Black default often unwrapped |

## Notes

- Clipboard HTML almost never includes page stylesheets; **class-only** tokens without inline `color` will not paste with hues.
- Code **block** chrome (`php`, `Copy`) should not become editor lines.
- Full fenced blocks map to `lineType: "code"`; single-line `code` maps to `span.detail-paste-inline-code`.