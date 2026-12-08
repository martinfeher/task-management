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

## Indent fixtures (structure, not color)

| Fixture | Source pattern | Expected |
|---------|----------------|----------|
| `docs-flat-nested-list.html` | Google Docs flat sibling `<ul>` with increasing `padding-inline-start` | `lineType: bullet` with `listIndent` 0, 1, 2 |
| `google-docs-indented-paragraph.html` | Docs `<p style="padding-left:36pt">` | `textIndent` on first line |
| `blockquote-margin-indent.html` | `<blockquote style="margin-left:48px">` | `textIndent` on quote line |
| `word-mso-list-levels.html` | Word `<p style="mso-list:l0 level2">` + `mso-list:Ignore` glyph | `bullet`/`numbered` with `listIndent` = level − 1, glyph removed; `margin-left:.5in` paragraph → `textIndent` 2 |
| `apple-notes-class-margin.html` | Apple Notes / TextEdit `p.p2 { margin: 0 0 0 36px }` in `<style>` | Class margins inlined → `textIndent` 0, 2, 3, 0 |
| `markdown-nested-ol-ul.html` | Markdown-rendered `<ol><li>text<ul><li>…` (AI chat / markdown viewers) | `numbered` level 0 + nested `bullet` `listIndent` 1, no stray bold |
| `nbsp-indented-lines.html` | Leading `&nbsp;` runs (VS Code, web) | Leading whitespace stripped → `textIndent` (2 spaces = 1 level) |

Indent levels: one level = 24px (1.5rem). Indents read from `padding-inline-start`, `margin-inline-start`, `padding-left`, `margin-left`, `margin`/`padding` shorthands, or a positive `text-indent`; units px/pt/in/cm/mm/em/rem.
When clipboard HTML has no indent but the plain-text flavor does, and lines match 1:1, the plain-text indent is carried onto the HTML line. If an indented line later becomes a code line, its original leading spaces are restored.

Plain-text indent (no HTML fixture file): `plainTextToPasteLineParts` maps leading spaces to `listIndent` (lists) or `textIndent` (paragraphs); covered in `verify-clipboard-paste-fixtures.ts`.

| Plain source | Pattern |
|--------------|---------|
| Terminal / IDE | Leading spaces on non-code lines → `textIndent` |
| Markdown-style lists | `  - item` / `  1.` → `listIndent` + list line types |
| Slack / Notion export | Often plain text with space-indented bullets |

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

## Font size and line height

| Fixture | Source pattern | Expected |
|---------|----------------|----------|
| `wikipedia-chrome-font-size-line-height.html` | Chrome copy: computed `font-size: 16px; line-height: 26px` on `<p>`, author `font-size: 1.5em; line-height: 1.375` on `<h2>` | Text runs wrapped in `span style="font-size:16px"` / `24px`; `lineHeight` 1.63 / 1.38 |
| `safari-span-font-size-line-height.html` | Safari / WebKit: size and line height on inner `<span>`, `pt` units, `<font size>` | 18px, 13.5pt → 18px, `<font size=5>` → 24px; line height read from the main text span |
| `apple-pages-class-font-size.html` | Pages / TextEdit `p.p2 { font: 13px/19.5px … }` in `<style>` | Class `font` shorthand inlined → 13px, `lineHeight` 1.5 |

- Font size resolves through ancestors (px, pt, em, %, rem, keywords, `font` shorthand, `<font size>`), rounded and clamped to 4–60px (the editor's font size range). Firefox copies carry no styles, so its pastes keep the editor defaults.
- Line height is stored per line as a unitless ratio (px values divided by the font size), clamped to 1–2.5, and snapped to the editor's 0.1 steps when inserted.
- Code blocks and inline code never take a source font size.

