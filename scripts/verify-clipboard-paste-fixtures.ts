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
    htmlToPasteLineParts,
    pastedClipboardHtmlHasTextColor,
    pastedHtmlHasExternalRichContent,
    pasteLinePartsIncludeCode,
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

    console.log(`OK  ${file} (${parts.length} parts)`);
  }

  console.log(`\nVerified ${files.length} clipboard HTML fixtures.`);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});