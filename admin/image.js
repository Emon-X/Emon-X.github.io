/**
 * image.js — Client-side image decoding, proportional resizing, and WebP/JPEG
 * compression for repository asset uploads.
 */

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety ceiling

/** Convert a Blob to a raw base64 string (without a data: URL prefix). */
async function blobToBase64(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** Wrap HTMLCanvasElement.toBlob in a Promise. */
function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), type, quality);
  });
}

/**
 * Decode an image File into a drawable source with width, height, and cleanup.
 * Uses createImageBitmap when supported and falls back to HTMLImageElement.
 */
async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          if (typeof bitmap.close === 'function') bitmap.close();
        },
      };
    } catch {
      // Fall through to Image + Object URL fallback.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const element = new Image();
      element.decoding = 'async';
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Could not decode the selected image file.'));
      element.src = objectUrl;
    });

    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

/**
 * Resize and compress a raster image file to WebP (with JPEG fallback).
 * Smaller images are never upscaled.
 *
 * @param {File|Blob} file
 * @param {Object} [options]
 * @param {number} [options.maxDimension=1600]
 * @param {number} [options.quality=0.82]
 * @returns {Promise<{
 *   blob: Blob,
 *   base64: string,
 *   dataUrl: string,
 *   ext: 'webp' | 'jpg',
 *   mimeType: 'image/webp' | 'image/jpeg',
 *   width: number,
 *   height: number,
 *   bytes: number
 * }>}
 */
export async function compressImage(file, { maxDimension = 1600, quality = 0.82 } = {}) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPEG, WebP, or GIF).');
  }

  const fileName = typeof file.name === 'string' ? file.name : '';
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(fileName)) {
    throw new Error('SVG files cannot be compressed here. Please select a PNG, JPEG, or WebP image.');
  }

  if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
    throw new Error('The selected image exceeds 25 MB. Please choose a smaller image.');
  }

  const safeMax = Number.isFinite(maxDimension) && maxDimension > 0 ? Math.round(maxDimension) : 1600;
  const safeQuality = Number.isFinite(quality) ? Math.min(1, Math.max(0.1, quality)) : 0.82;

  const decoded = await decodeImageSource(file);
  try {
    const srcWidth = decoded.width;
    const srcHeight = decoded.height;
    if (!srcWidth || !srcHeight) {
      throw new Error('Could not read dimensions from the selected image.');
    }

    const longestSide = Math.max(srcWidth, srcHeight);
    const scale = longestSide > safeMax ? safeMax / longestSide : 1;
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);

    let blob = await canvasToBlob(canvas, 'image/webp', safeQuality);
    let mimeType = 'image/webp';

    if (!blob || blob.type !== 'image/webp') {
      // JPEG does not support alpha; composite against the theme's dark surface behind existing pixels.
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#1e2228';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      blob = await canvasToBlob(canvas, 'image/jpeg', safeQuality);
      mimeType = 'image/jpeg';
    }

    if (!blob) {
      throw new Error('Image compression failed in this browser.');
    }

    const base64 = await blobToBase64(blob);
    const dataUrl = `data:${mimeType};base64,${base64}`;
    const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';

    return {
      blob,
      base64,
      dataUrl,
      ext,
      mimeType,
      width,
      height,
      bytes: blob.size,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Convert an arbitrary filename or label into a clean URL/path-safe slug.
 * Strips the file extension, lowercases, collapses non-alphanumeric characters
 * to single hyphens, trims leading/trailing hyphens, and falls back to "image".
 *
 * @param {string} name
 * @returns {string}
 */
export function slugifyFilename(name) {
  const raw = String(name || '').trim();
  const withoutExt = raw.replace(/\.[^./\\]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'image';
}
