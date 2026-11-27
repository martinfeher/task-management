export type NotePdfAttachment = {
  url: string;
  displayName: string;
};

export function collectNotePdfAttachments(root: ParentNode): NotePdfAttachment[] {
  const links = root.querySelectorAll<HTMLAnchorElement>("a.detail-file-attachment");
  const seen = new Set<string>();
  const attachments: NotePdfAttachment[] = [];

  for (const link of links) {
    const url = link.getAttribute("href")?.trim();
    if (!url) continue;

    const displayName =
      link.getAttribute("data-detail-file-name")?.trim() ||
      link.textContent?.trim() ||
      "document.pdf";

    if (seen.has(url)) continue;
    seen.add(url);
    attachments.push({ url, displayName });
  }

  return attachments;
}

export async function downloadFileFromUrl(url: string, filename: string) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error("Could not download the file.");
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

export async function downloadNotePdfAttachments(
  attachments: NotePdfAttachment[],
) {
  for (const attachment of attachments) {
    await downloadFileFromUrl(attachment.url, attachment.displayName);
  }
}

const NOTE_PDF_EXPORT_PRINT_STYLES = `
  body {
    margin: 0;
    padding: 24px 32px 48px;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.55;
    color: #3f3f46;
  }
  h1 {
    margin: 0 0 20px;
    font-size: 22px;
    font-weight: 600;
    color: #18181b;
  }
  img {
    max-width: 100%;
    height: auto;
  }
  .detail-line[data-line-type="h1"] { font-size: 22px; font-weight: 600; margin: 0.6em 0 0.35em; }
  .detail-line[data-line-type="h2"] { font-size: 18px; font-weight: 600; margin: 0.5em 0 0.3em; }
  .detail-line[data-line-type="h3"] { font-size: 16px; font-weight: 600; margin: 0.45em 0 0.25em; }
`;

/** Opens the browser print dialog so the user can save the note as a PDF. */
export function exportNoteEditorAsPdf(title: string, editorHtml: string) {
  const printWindow = window.open("", "_blank", "noopener,noreferrer");
  if (!printWindow) {
    throw new Error("Allow pop-ups to export this note as PDF.");
  }

  const safeTitle = title.trim() || "Note";
  printWindow.document.open();
  printWindow.document.write(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(safeTitle)}</title>
    <style>${NOTE_PDF_EXPORT_PRINT_STYLES}</style>
  </head>
  <body>
    <h1>${escapeHtml(safeTitle)}</h1>
    <div class="task-details-editor task-details-editor--print-export">${editorHtml}</div>
  </body>
</html>`);
  printWindow.document.close();

  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}