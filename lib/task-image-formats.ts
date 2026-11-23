/** Raster / web image extensions stored under `/api/task-images/`. */
export const TASK_IMAGE_FILE_EXTENSIONS =
  "jpe?g|png|gif|webp|svg|bmp|avif|heic|heif" as const;

export const TASK_IMAGE_FILENAME_PATTERN = new RegExp(
  `^[a-z0-9-]+\\.(${TASK_IMAGE_FILE_EXTENSIONS})$`,
  "i",
);

export const TASK_IMAGE_URL_PATH_PATTERN = new RegExp(
  `/api/task-images/[a-z0-9]+/[a-z0-9-]+\\.(${TASK_IMAGE_FILE_EXTENSIONS})`,
  "gi",
);

export const TASK_IMAGE_NAME_PATTERN = new RegExp(
  `\\.(${TASK_IMAGE_FILE_EXTENSIONS})$`,
  "i",
);

export const TASK_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/x-ms-bmp": "bmp",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heif",
};

export const TASK_IMAGE_EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
};

/** Upload without canvas re-encode (keeps animation, vectors, or fragile codecs). */
export const TASK_IMAGE_RAW_UPLOAD_MIME_TYPES = new Set([
  "image/gif",
  "image/svg+xml",
  "image/bmp",
  "image/x-ms-bmp",
  "image/avif",
  "image/heic",
  "image/heif",
]);

export function taskImageMimeFromFileName(name: string): string | null {
  const lower = name.toLowerCase();
  for (const [extension, mime] of Object.entries(TASK_IMAGE_EXT_TO_MIME)) {
    if (lower.endsWith(`.${extension}`)) {
      return mime;
    }
  }
  return null;
}

export function taskImageExtensionForMime(mimeType: string): string {
  return TASK_IMAGE_MIME_TO_EXT[mimeType.toLowerCase()] ?? "png";
}

export function isTaskImageMimeType(mimeType: string) {
  return mimeType.toLowerCase().startsWith("image/");
}

export function isSupportedTaskImageFile(file: Pick<File, "name" | "type">) {
  if (file.type && isTaskImageMimeType(file.type)) {
    return Boolean(TASK_IMAGE_MIME_TO_EXT[file.type.toLowerCase()]);
  }
  return TASK_IMAGE_NAME_PATTERN.test(file.name);
}

export function shouldUploadTaskImageWithoutProcessing(
  file: Pick<File, "name" | "type">,
) {
  const mime =
    (file.type && isTaskImageMimeType(file.type)
      ? file.type
      : taskImageMimeFromFileName(file.name))?.toLowerCase() ?? "";
  return TASK_IMAGE_RAW_UPLOAD_MIME_TYPES.has(mime);
}