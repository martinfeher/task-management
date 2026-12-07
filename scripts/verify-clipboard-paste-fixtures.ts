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
    shouldPreferHtmlPasteParts,
  } = await import("../app/components/detail-paste");

  const files = readdirSync(fixtureDir).filter((name) => name.endsWith(".html"));

  for (const file of files) {
    const html = readFileSync(join(fixtureDir, file), "utf8");
    assert(
      pastedHtmlHasExternalRichContent(html) ||
        pastedClipboardHtmlHasTextColor(html),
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

    console.log(`OK  ${file} (${parts.length} parts)`);
  }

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