/**
 * Regression checks for external clipboard HTML fixtures.
 * Usage: npm run verify:clipboard-paste
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const fixtureDir = join(process.cwd(), "lib/clipboard-html-fixtures");

function installDom(window: Window) {
  const globals = globalThis as typeof globalThis & {
    window?: Window;
    document?: Document;
    DOMParser?: typeof DOMParser;
    HTMLElement?: typeof HTMLElement;
    Node?: typeof Node;
  };

  globals.window = window;
  globals.document = window.document;
  globals.DOMParser = window.DOMParser;
  globals.HTMLElement = window.HTMLElement;
  globals.Node = window.Node;
  globals.NodeFilter = window.NodeFilter;
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const window = new Window();
  installDom(window);

  const {
    INLINE_PASTE_CODE_CLASS,
    choosePasteLineParts,
    htmlToPasteLineParts,
    pastedClipboardHtmlHasTextColor,
    pastedHtmlHasExternalRichContent,
    pasteLinePartsIncludeCode,
    plainTextToPasteLineParts,
    shouldPreferHtmlPasteParts,
  } = await import("../app/components/detail-paste");

  const files = readdirSync(fixtureDir).filter((name) => name.endsWith(".html"));

  const indentStructureFixture =
    /nested-list|indented-paragraph|blockquote-margin-indent|mso-list-levels|class-margin|nbsp-indented|markdown-nested-ol-ul|font-size/i;

  for (const file of files) {
    const html = readFileSync(join(fixtureDir, file), "utf8");
    assert(
      pastedHtmlHasExternalRichContent(html) ||
        pastedClipboardHtmlHasTextColor(html) ||
        indentStructureFixture.test(file),
      `${file}: expected external rich content detection`,
    );

    const parts = htmlToPasteLineParts(html);
    assert(parts.length > 0, `${file}: expected paste line parts`);

    if (file.includes("chatgpt") || file.includes("claude") || file.includes("gemini")) {
      assert(
        pasteLinePartsIncludeCode(parts),
        `${file}: expected code line parts`,
      );
    }

    const hasSyntaxColor = parts.some((part) => /style="color:/i.test(part.html));
    if (file.includes("chatgpt") || file.includes("claude")) {
      assert(hasSyntaxColor, `${file}: expected syntax color spans`);
    }

    const partPlainText = (lineHtml: string) => {
      const div = window.document.createElement("div");
      div.innerHTML = lineHtml;
      return (div.textContent ?? "").replace(/\s+/g, " ").trim();
    };

    const chromeLeak = parts.some((part) =>
      /^php$/i.test(partPlainText(part.html)),
    );
    if (file.includes("chatgpt") || file.includes("claude")) {
      assert(!chromeLeak, `${file}: language chrome should not become a line`);
    }

    if (file.includes("inline") || file.includes("gemini")) {
      const inlineCode = parts.some((part) =>
        part.html.includes(INLINE_PASTE_CODE_CLASS),
      );
      assert(inlineCode, `${file}: expected inline code spans`);
    }

    if (file.includes("pages-stylesheet-colors")) {
      assert(parts.length === 3, `${file}: expected 3 paragraph lines`);

      const skLine = parts.find((part) => part.html.includes("SK:"));
      assert(
        skLine && /style="color:/i.test(skLine.html),
        `${file}: SK paragraph should retain blue text color from stylesheet`,
      );

      const headingLine = parts.find((part) =>
        part.html.includes("Abstrakce"),
      );
      assert(
        headingLine && /style="color:/i.test(headingLine.html),
        `${file}: heading should retain gray text color from stylesheet`,
      );
    }

    if (file.includes("word-stylesheet-class-colors")) {
      assert(
        parts.some(
          (part) =>
            part.html.includes("Critical path") && /style="color:/i.test(part.html),
        ),
        `${file}: accent span should retain red from stylesheet`,
      );
    }

    if (file.includes("word-mso-ansi-font-color")) {
      assert(parts.length === 3, `${file}: expected 3 paragraph lines`);
      assert(
        parts.every((part) => /style="color:/i.test(part.html)),
        `${file}: every line should retain Office text color`,
      );
    }

    if (file.includes("html-only-colored-span")) {
      assert(parts.length === 1, `${file}: expected 1 line`);
      assert(
        /style="color:/i.test(parts[0]!.html),
        `${file}: should retain inline span color`,
      );
    }

    if (file.includes("google-docs-multi-paragraph-colors")) {
      assert(parts.length === 5, `${file}: expected 5 paragraph lines`);
      assert(
        parts.filter((part) => /style="color:/i.test(part.html)).length >= 3,
        `${file}: expected colored spans on multiple lines`,
      );
      const skLine = parts.find((part) => part.html.includes("SK:"));
      assert(
        skLine && /style="color:[^"]*4a86e8/i.test(skLine.html),
        `${file}: SK line should stay blue`,
      );
    }

    if (file.includes("google-docs-colored")) {
      assert(parts.length === 3, `${file}: expected 3 paragraph lines`);

      const skLine = parts.find((part) => part.html.includes("SK:"));
      assert(
        skLine && /style="color:/i.test(skLine.html),
        `${file}: SK paragraph should retain blue text color`,
      );

      const headingLine = parts.find((part) =>
        part.html.includes("Abstrakce"),
      );
      assert(
        headingLine && /style="color:/i.test(headingLine.html),
        `${file}: heading should retain gray text color`,
      );

      assert(
        !parts.some((part) => partPlainText(part.html) === ""),
        `${file}: should not emit blank lines from Docs wrappers`,
      );
    }

    if (file.includes("web-inherited-container-colors")) {
      const expectColor = (text: string, rgb: string) => {
        const line = parts.find((part) => partPlainText(part.html).includes(text));
        assert(
          Boolean(line) && line!.html.replace(/\s/g, "").includes(rgb),
          `${file}: "${text}" should inherit ${rgb}`,
        );
      };
      expectColor("Blue paragraph", "rgb(37,99,235)");
      expectColor("Green section", "rgb(22,163,74)");
      expectColor("Purple quote", "rgb(147,51,234)");
      expectColor("Orange cell", "rgb(234,88,12)");

      const mixed = parts.find((part) => partPlainText(part.html).includes("black reset"));
      assert(
        Boolean(mixed) && !/<span[^>]*>black reset/i.test(mixed!.html),
        `${file}: explicit black should stop inherited color`,
      );
    }

    if (file.includes("strong-with-color")) {
      assert(parts.length === 1, `${file}: expected 1 line`);
      assert(/<strong\b/i.test(parts[0]!.html), `${file}: should keep bold`);
      assert(/color:/i.test(parts[0]!.html), `${file}: should keep color`);
    }

    if (file.includes("colored-text-fragment")) {
      assert(parts.length === 1, `${file}: inline fragment should stay 1 line`);
      assert(/style="color:/i.test(parts[0]!.html), `${file}: should keep color`);
    }

    if (file.includes("docs-flat-nested-list")) {
      assert(parts.length === 3, `${file}: expected 3 list lines`);
      assert(
        parts.every((part) => part.lineType === "bullet"),
        `${file}: expected bullet line types`,
      );
      assert(
        parts[0]!.listIndent === undefined,
        `${file}: first item should be indent level 0`,
      );
      assert(parts[1]!.listIndent === 1, `${file}: second item should be indent 1`);
      assert(parts[2]!.listIndent === 2, `${file}: third item should be indent 2`);
    }

    if (file.includes("google-docs-indented-paragraph")) {
      assert(parts.length === 2, `${file}: expected 2 lines`);
      assert(
        parts[0]!.textIndent !== undefined && parts[0]!.textIndent >= 1,
        `${file}: first paragraph should have textIndent`,
      );
      assert(
        parts[1]!.textIndent === undefined,
        `${file}: second paragraph should have no textIndent`,
      );
    }

    if (file.includes("blockquote-margin-indent")) {
      const quote = parts.find((part) => part.html.includes("Indented quote"));
      assert(
        Boolean(quote) && quote!.textIndent !== undefined && quote!.textIndent >= 1,
        `${file}: blockquote should map margin to textIndent`,
      );
    }

    if (file.includes("word-mso-list-levels")) {
      const describe = parts.map(
        (part) => `${part.lineType ?? "text"}:${part.listIndent ?? 0}:${part.textIndent ?? 0}`,
      );
      assert(parts.length === 5, `${file}: expected 5 lines, got ${describe}`);
      assert(
        parts[1]!.lineType === "bullet" && parts[1]!.listIndent === undefined,
        `${file}: level1 bullet (${describe})`,
      );
      assert(
        parts[2]!.lineType === "bullet" && parts[2]!.listIndent === 1,
        `${file}: level2 bullet → listIndent 1 (${describe})`,
      );
      assert(
        parts[3]!.lineType === "numbered",
        `${file}: "1." marker → numbered (${describe})`,
      );
      assert(
        !/·|>o</.test(parts[1]!.html + parts[2]!.html) &&
          !parts[3]!.html.includes("1."),
        `${file}: list glyphs removed`,
      );
      assert(
        (parts[4]!.textIndent ?? 0) === 2,
        `${file}: margin-left .5in paragraph → textIndent 2 (${describe})`,
      );
    }

    if (file.includes("markdown-nested-ol-ul")) {
      const plain = [
        "Preserve Text Formatting and Indentation When Pasting",
        "In the web application, ensure that text formatting and indentation are preserved when users copy content from external sources and paste it into the task detail editing window.",
        "Requirements:",
        "",
        "1. Preserve indentation",
        "   * When users copy text from external sources, such as documents, websites, or AI-generated responses, retain the original indentation.",
        "   * Text that is indented or positioned further to the right in the original source should maintain the same indentation when pasted into the task detail editor.",
        "2. Preserve text structure",
        "   * Maintain the original paragraph structure, line breaks, spacing and indentation levels.",
        "   * Preserve nested lists and hierarchical text structures where possible.",
        "3. Paste behaviour",
        "   * Ensure that the editor correctly processes clipboard formatting rather than stripping indentation or converting all pasted content into plain text.",
        "   * Support both formatted text (HTML) and plain-text clipboard content where applicable.",
        "",
        "Expected behaviour:",
      ].join("\n");
      const chosen = choosePasteLineParts(html, plain);
      const shape = chosen
        .filter((part) => part.lineType === "numbered" || part.lineType === "bullet")
        .map((part) => `${part.lineType}:${part.listIndent ?? 0}`);
      assert(
        shape.join(",") ===
          "numbered:0,bullet:1,bullet:1,numbered:0,bullet:1,bullet:1,numbered:0,bullet:1,bullet:1",
        `${file}: numbered items with nested bullets (got ${shape})`,
      );
      assert(
        !chosen.some((part) => /<(strong|b)\b/i.test(part.html)),
        `${file}: no bold added to list lines`,
      );
    }

    if (file.includes("wikipedia-chrome-font-size-line-height")) {
      assert(parts.length === 3, `${file}: expected 3 lines, got ${parts.length}`);
      assert(
        /font-size:\s*16px/.test(parts[0]!.html) && parts[0]!.lineHeight === "1.63",
        `${file}: body 16px / 26px → 1.63 (${parts[0]!.lineHeight})`,
      );
      assert(
        /href="https:\/\/de\.wikipedia\.org/.test(parts[0]!.html),
        `${file}: links kept`,
      );
      assert(
        parts[1]!.lineType === "h2" &&
          /font-size:\s*24px/.test(parts[1]!.html) &&
          parts[1]!.lineHeight === "1.38",
        `${file}: h2 1.5em of 16px → 24px, line-height 1.375`,
      );
      assert(/font-size:\s*13px/.test(parts[0]!.html), `${file}: reference sup 12.8px → 13px`);
      const chosenWiki = choosePasteLineParts(
        html,
        "Parthenon (altgriechisch παρθενών) bezeichnet den griechischen Tempel der Pallas Athena[1].\nVorparthenon\nBereits vor dem Bau des Parthenon stand an dieser Stelle ein Tempel.\n",
      );
      assert(
        /<b\b[^>]*>(?:<span[^>]*>)*Parthenon/.test(chosenWiki[0]!.html),
        `${file}: bold lead word "Parthenon" kept (${chosenWiki[0]!.html.slice(0, 120)})`,
      );
    }

    if (file.includes("safari-span-font-size-line-height")) {
      assert(
        /font-size:\s*18px/.test(parts[0]!.html) && parts[0]!.lineHeight === "1.5",
        `${file}: 18px / 27px span → 1.5`,
      );
      assert(
        /font-size:\s*18px/.test(parts[1]!.html) &&
          /font-size:\s*11px/.test(parts[1]!.html) &&
          parts[1]!.lineHeight === "1.5",
        `${file}: 13.5pt → 18px, mixed 11px run, 150% line-height`,
      );
      assert(/font-size:\s*24px/.test(parts[2]!.html), `${file}: <font size=5> → 24px`);
    }

    if (file.includes("apple-pages-class-font-size")) {
      assert(/font-size:\s*20px/.test(parts[0]!.html), `${file}: class font shorthand 20px`);
      assert(
        /font-size:\s*13px/.test(parts[1]!.html) && parts[1]!.lineHeight === "1.5",
        `${file}: class font 13px/19.5px → 1.5`,
      );
    }

    if (file.includes("apple-notes-class-margin")) {
      const indents = parts.map((part) => part.textIndent ?? 0);
      assert(
        indents.join(",") === "0,2,3,0",
        `${file}: class margins → textIndent 0,2,3,0 (got ${indents})`,
      );
    }

    if (file.includes("nbsp-indented-lines")) {
      const indents = parts.map((part) => part.textIndent ?? 0);
      assert(
        indents.join(",") === "0,2,1,0",
        `${file}: leading nbsp → textIndent 0,2,1,0 (got ${indents})`,
      );
      assert(
        !parts[1]!.html.includes("&nbsp;") && parts[1]!.html.startsWith("Indented"),
        `${file}: leading nbsp stripped (${parts[1]!.html})`,
      );
      assert(/<(b|strong)\b/i.test(parts[2]!.html), `${file}: bold kept`);
    }

    console.log(`OK  ${file} (${parts.length} parts)`);
  }

  const plainNestedBullets = plainTextToPasteLineParts(
    "Top\n  - nested one\n    - nested two\n",
  );
  assert(plainNestedBullets.length === 3, "plain nested bullets: 3 lines");
  assert(
    plainNestedBullets[1]!.lineType === "bullet" && plainNestedBullets[1]!.listIndent === 1,
    "plain nested bullets: second line listIndent 1",
  );
  assert(
    plainNestedBullets[2]!.lineType === "bullet" && plainNestedBullets[2]!.listIndent === 2,
    "plain nested bullets: third line listIndent 2",
  );

  const plainIndentedParagraph = plainTextToPasteLineParts("Normal\n    Indented body\n");
  assert(
    plainIndentedParagraph[1]!.textIndent === 2,
    "plain indented paragraph: 4 leading spaces → textIndent 2",
  );
  assert(
    plainIndentedParagraph[1]!.html.includes("Indented body"),
    "plain indented paragraph: content without leading spaces",
  );

  const plainNestedNumbered = plainTextToPasteLineParts("1. one\n  2. two\n");
  assert(
    plainNestedNumbered[1]!.lineType === "numbered" &&
      plainNestedNumbered[1]!.listIndent === 1,
    "plain nested numbered: listIndent 1",
  );

  const plainIndentedCode = plainTextToPasteLineParts(
    "function demo() {\n  $items = [\n    'alpha' => 1,\n  ];\n}\n",
  );
  assert(
    plainIndentedCode.every((part) => part.lineType === "code"),
    `plain indented code: all lines stay code (${plainIndentedCode.map((p) => p.lineType)})`,
  );
  assert(
    plainIndentedCode[2]!.html.startsWith("    ") &&
      plainIndentedCode[2]!.textIndent === undefined,
    "plain indented code: continuation keeps its leading spaces",
  );

  const docsIndentWithBlankPlain = choosePasteLineParts(
    '<b id="docs-internal-guid-1"><p dir="ltr">Intro</p><p dir="ltr" style="margin-left:36pt">Indented</p></b>',
    "Intro\n\nIndented\n",
  );
  assert(
    docsIndentWithBlankPlain.some((part) => (part.textIndent ?? 0) > 0),
    "choosePasteLineParts: HTML indent wins over longer plain text",
  );

  const plainOnlyIndent = choosePasteLineParts(
    "<div>Top</div><div>Child</div>",
    "Top\n    Child\n",
  );
  assert(
    plainOnlyIndent[1]!.textIndent === 2 && plainOnlyIndent[0]!.textIndent === undefined,
    "choosePasteLineParts: plain-text indent merged onto matching HTML line",
  );

  const coloredHtml =
    '<p><span style="color:#e06666">Red segment</span></p>';
  const manyPlainLines = "Alpha\nBeta\nGamma\nDelta\n";
  assert(
    shouldPreferHtmlPasteParts(coloredHtml),
    "shouldPreferHtmlPasteParts: colored HTML should prefer HTML parts",
  );
  const mergedParts = choosePasteLineParts(coloredHtml, manyPlainLines);
  assert(
    mergedParts.some((part) => /style="color:/i.test(part.html)),
    "choosePasteLineParts: should keep HTML color when plain has more lines",
  );

  const htmlOnlyParts = choosePasteLineParts(
    readFileSync(join(fixtureDir, "html-only-colored-span.html"), "utf8"),
    null,
  );
  assert(
    htmlOnlyParts.some((part) => /style="color:/i.test(part.html)),
    "choosePasteLineParts: html-only colored clipboard should retain color",
  );

  console.log(`\nVerified ${files.length} clipboard HTML fixtures.`);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});