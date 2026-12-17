import { fileTypeFromBuffer } from 'file-type';
import { isAbsolute, relative, resolve, sep } from 'node:path';

/**
 * Extensions we are willing to persist and serve as images.
 * SVG is deliberately excluded: an SVG can embed a <script> element, and our
 * profile photos are served publicly through express.static, which would
 * enable stored XSS in every visitor's browser.
 */
const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic', 'heif', 'bmp']);

/** MIME types considered safe to serve back to browsers (no SVG, no TIFF/ICO). */
export const SAFE_SERVABLE_IMAGE_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'image/bmp'
]);

export type DetectedImage = {
    extension: string;
    mimeType: string;
};

/**
 * Validates a raw buffer via magic bytes (not the client-declared MIME type)
 * and returns a safe file extension to persist the file under.
 *
 * Throws an Error with a caller-friendly message when the buffer is not one of
 * the allowed raster image formats.
 */
export async function detectAllowedImage(buffer: Buffer): Promise<DetectedImage> {
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected) {
        throw new Error('The uploaded file does not contain a valid image.');
    }
    if (!ALLOWED_IMAGE_EXTENSIONS.has(detected.ext.toLowerCase())) {
        // SVG, TIFF, ICO, etc. are rejected even though some start with image/.
        throw new Error('Only PNG, JPEG, WEBP, GIF, HEIC or BMP image files are accepted.');
    }
    return { extension: detected.ext.toLowerCase(), mimeType: detected.mime };
}

/**
 * Resolves `filename` against `baseDir` and guarantees the result stays inside
 * `baseDir` (blocks `..`, absolute paths, and any path-separator tricks).
 *
 * Returns the resolved absolute path, or null when the path escapes.
 */
export function resolveInsideDirectory(baseDir: string, filename: string): string | null {
    if (typeof filename !== 'string' || filename.length === 0) return null;
    // Reject NUL bytes and backslashes up front; Windows path tricks.
    if (filename.includes('\0') || filename.includes('\\')) return null;

    const base = resolve(baseDir);
    const candidate = resolve(base, filename);
    const rel = relative(base, candidate);

    if (rel === '') return base;
    if (rel.startsWith('..') || isAbsolute(rel) || rel.includes(`..${sep}`)) return null;

    return candidate;
}
