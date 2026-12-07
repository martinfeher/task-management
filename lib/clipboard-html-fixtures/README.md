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
| Microsoft Word | `<p class="MsoNormal" style="mso-ansi-font-color:…">` | `mso-ansi-font-color` / `mso-style-textfill-fill-color` on `style` | Often no standard `color:` property |
| Apple Pages | `<head><style>span.s2 { color: … }</style>` + `<span class="s2">` | Class rules in embedded `<style>`, inlined on paste | Same pattern as many iWork RTF/HTML exports |
| Web pages | `div`/`section`/`td`/`blockquote` with `color` wrapping text | Inherited container color is baked onto text as `span style="color"` (explicit black stops it) | `web-inherited-container-colors.html` |
| Partial paragraph | `<span style="color">Red</span> normal` | Stays one line, color kept | `colored-text-fragment.html`, `strong-with-color.html` |

## Notes

- Clipboard HTML almost never includes page stylesheets; **class-only** tokens without inline `color` will not paste with hues (Pages/Word class colors are inlined from embedded `<style>` in `detail-paste.ts` before classes are stripped).
- Code **block** chrome (`php`, `Copy`) should not become editor lines.
- Full fenced blocks map to `lineType: "code"`; single-line `code` maps to `span.detail-paste-inline-code`.
- Paste into the **task body** (not the title line) with normal Paste (⌘V). Title and code lines accept plain text only.

## Verify

```bash
npm run verify:clipboard-paste
```

## Debug paste routing (development)

In the browser console:

```js
localStorage.setItem("todolist.debugEditorPaste", "1")
```

Paste again into task details; the console logs `[detail-paste]` events with route and color-detection flags. To inspect raw clipboard HTML:

```js
document.addEventListener("paste", (e) => console.log(e.clipboardData.getData("text/html")), { once: true })
```

Disable debug: `localStorage.removeItem("todolist.debugEditorPaste")`