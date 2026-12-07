/**
 * Regression checks for code-line save/load and TaskDoc conversion.
 * Usage: npm run verify:code-line-persistence
 */
import { Window } from "happy-dom";

const SAMPLE_DETAILS = [
  '<div class="detail-line" data-line-type="code">const x = 1;</div>',
  '<div class="detail-line" data-line-type="code">console.log(x);</div>',
].join("");

function installDom(window: Window) {
  const globals = globalThis as typeof globalThis & {
    window?: Window;
    document?: Document;
    HTMLElement?: typeof HTMLElement;
    Node?: typeof Node;
  };

  globals.window = window;
  globals.document = window.document;
  globals.HTMLElement = window.HTMLElement;
  globals.HTMLBRElement = window.HTMLBRElement;
  globals.Text = window.Text;
  globals.Node = window.Node;
  globals.NodeFilter = window.NodeFilter;
  globals.Range = window.Range;
  globals.getSelection = () => window.getSelection();

  if (typeof globalThis.requestAnimationFrame !== "function") {
    globalThis.requestAnimationFrame = (callback: FrameRequestCallback) =>
      setTimeout(() => callback(Date.now()), 0) as unknown as number;
  }
  if (typeof globalThis.cancelAnimationFrame !== "function") {
    globalThis.cancelAnimationFrame = (id: number) => clearTimeout(id);
  }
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
    buildEditorHtmlFromTask,
    prepareDetailEditorHtmlForPersistence,
    splitEditorContent,
  } = await import("../app/components/detail-lines");
  const { docToHtml, htmlToDoc, validateTaskDoc } = await import(
    "../lib/task-document"
  );

  console.log("--- htmlToDoc / docToHtml round-trip ---");
  const doc = htmlToDoc(SAMPLE_DETAILS);
  validateTaskDoc(doc);
  assert(
    doc.content?.filter((node) => node.type === "codeBlock").length === 2,
    "expected two codeBlock nodes",
  );
  const roundTripHtml = docToHtml(doc);
  assert(
    roundTripHtml.includes('data-line-type="code"'),
    "docToHtml should emit code lines",
  );
  const docAgain = htmlToDoc(roundTripHtml);
  validateTaskDoc(docAgain);
  const codeText = (docAgain.content ?? [])
    .filter((node) => node.type === "codeBlock")
    .map((node) =>
      node.type === "codeBlock"
        ? (node.content ?? []).map((t) => t.text).join("")
        : "",
    )
    .join("|");
  assert(
    codeText === "const x = 1;|console.log(x);",
    `code text mismatch after round-trip: ${codeText}`,
  );
  console.log("OK  task-document round-trip");

  console.log("\n--- editor serialize / reload ---");
  const editor = window.document.createElement("div");
  editor.className = "task-details-editor";
  editor.innerHTML = buildEditorHtmlFromTask("Task title", SAMPLE_DETAILS);
  editor
    .querySelectorAll(':scope > .detail-line[data-line-type="code"]')
    .forEach((line) => {
      if (line instanceof window.HTMLElement) {
        line.innerHTML =
          '<span style="color: rgb(86, 156, 214);">const</span> x = 1;';
      }
    });

  const clone = editor.cloneNode(true) as HTMLElement;
  prepareDetailEditorHtmlForPersistence(clone);
  const editorHtml = clone.innerHTML;
  assert(
    editorHtml.includes('data-line-type="code"'),
    "persisted HTML should keep data-line-type=code",
  );

  const { title, details } = splitEditorContent(editorHtml);
  assert(title === "Task title", `title mismatch: ${title}`);
  assert(
    details.includes('data-line-type="code"'),
    "split body should include code lines",
  );
  const detailsTextProbe = window.document.createElement("div");
  detailsTextProbe.innerHTML = details;
  assert(
    (detailsTextProbe.textContent ?? "").includes("x = 1"),
    `code body text should survive persistence prep; got: ${details.slice(0, 300)}`,
  );

  const reloaded = buildEditorHtmlFromTask(title, details);
  const reloadedRoot = window.document.createElement("div");
  reloadedRoot.innerHTML = reloaded;
  const codeLines = reloadedRoot.querySelectorAll(
    ':scope > .detail-line[data-line-type="code"]',
  );
  assert(codeLines.length >= 2, `expected >= 2 code lines after reload, got ${codeLines.length}`);

  console.log("OK  editor serialize / reload");
  console.log("\nVerified code-line persistence.");
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});