// MIME type -> (extensions, magic byte signatures) map.
// Magic bytes are checked against the first N bytes of the file to defeat
// MIME spoofing via renamed extensions.
type Signature = { offset: number; bytes: number[] };

const TYPE_RULES: Record<string, { exts: string[]; signatures: Signature[] }> = {
  "application/pdf": {
    exts: ["pdf"],
    // %PDF-
    signatures: [{ offset: 0, bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }],
  },
  "image/jpeg": {
    exts: ["jpg", "jpeg"],
    // FF D8 FF
    signatures: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  },
  "image/png": {
    exts: ["png"],
    // 89 50 4E 47 0D 0A 1A 0A
    signatures: [
      { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    ],
  },
  "video/mp4": {
    exts: ["mp4", "m4v"],
    // "ftyp" at byte offset 4
    signatures: [{ offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] }],
  },
  "video/webm": {
    exts: ["webm"],
    // EBML header 1A 45 DF A3
    signatures: [{ offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3] }],
  },
};

const getExtension = (name: string): string =>
  name.lastIndexOf(".") >= 0 ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";

const matchesSignature = (buf: Uint8Array, sig: Signature): boolean => {
  if (buf.length < sig.offset + sig.bytes.length) return false;
  for (let i = 0; i < sig.bytes.length; i++) {
    if (buf[sig.offset + i] !== sig.bytes[i]) return false;
  }
  return true;
};

const readHeadBytes = (file: File, byteCount = 16): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const buf = reader.result as ArrayBuffer;
      resolve(new Uint8Array(buf));
    };
    reader.readAsArrayBuffer(file.slice(0, byteCount));
  });

export type FileValidationResult = { ok: true } | { ok: false; error: string };

/**
 * Validate a file against an allowlist of MIME types by:
 *   1. checking the browser-reported MIME is in the allowlist
 *   2. checking the filename extension matches one of the allowlisted MIMEs
 *   3. reading the first bytes and confirming a magic-byte signature match
 *
 * SVG is intentionally rejected even if listed, because SVG files can carry
 * <script> and become stored XSS if later rendered inline.
 */
export async function validateFile(
  file: File,
  acceptedMimeTypes: string[],
  maxSizeMB: number
): Promise<FileValidationResult> {
  if (maxSizeMB > 0 && file.size > maxSizeMB * 1024 * 1024) {
    return { ok: false, error: `File size must be less than ${maxSizeMB}MB` };
  }

  if (acceptedMimeTypes.length === 0) {
    return { ok: true };
  }

  // Reject SVG outright — scriptable content.
  if (file.type === "image/svg+xml" || getExtension(file.name) === "svg") {
    return { ok: false, error: "SVG files are not allowed." };
  }

  if (!acceptedMimeTypes.includes(file.type)) {
    return {
      ok: false,
      error: `File type not allowed. Accepted: ${acceptedMimeTypes.join(", ")}`,
    };
  }

  const ext = getExtension(file.name);
  const rule = TYPE_RULES[file.type];
  if (!rule) {
    // Unknown MIME (e.g. SVG already rejected); be conservative.
    return { ok: false, error: "File type not allowed." };
  }

  if (!rule.exts.includes(ext)) {
    return { ok: false, error: "File extension does not match file type." };
  }

  try {
    const head = await readHeadBytes(file);
    const matched = rule.signatures.some((sig) => matchesSignature(head, sig));
    if (!matched) {
      return { ok: false, error: "File contents do not match declared type." };
    }
  } catch {
    return { ok: false, error: "Failed to read file." };
  }

  return { ok: true };
}
