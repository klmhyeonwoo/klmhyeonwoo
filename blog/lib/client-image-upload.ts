"use client";

const heicTypes = ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence", "image/x-heic", "image/x-heif"];
export const imageFileAccept = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/bmp", ...heicTypes, "image/gif", ".heic", ".heif"].join(",");

const maxEdge = 2_560;
const webpQuality = 0.86;
const targetMB = 4.75;
const maxSourceBytes = 20 * 1024 * 1024;
const maxUploadBytes = 5 * 1024 * 1024;

export type ImageUploadProgress = {
  stage: "converting" | "uploading";
  progress?: number;
};

/** A single status sentence keeps every editor upload surface consistent. */
export function imageUploadLabel(fileName: string, progress?: ImageUploadProgress) {
  if (!progress) return `${fileName} · 업로드 준비 중…`;
  if (progress.stage === "uploading") return `${fileName} · 업로드 중…`;
  return `${fileName} · WebP 변환 중…${typeof progress.progress === "number" ? ` ${Math.round(progress.progress)}%` : ""}`;
}

/** Shared copy for the in-place image upload card. */
export function imageUploadStatus(progress?: ImageUploadProgress) {
  if (progress?.stage === "uploading") {
    return { title: "사진을 올리고 있어요", detail: "잠시만 기다려 주세요", progress: undefined };
  }
  const percentage = typeof progress?.progress === "number" ? Math.round(progress.progress) : 0;
  return {
    title: "사진을 준비하고 있어요",
    detail: `WebP로 최적화 중${percentage ? ` · ${percentage}%` : ""}`,
    progress: percentage,
  };
}

async function loadImage(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("이미지를 읽지 못했습니다. 원본 파일을 확인해 주세요."));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Only download libheif if the browser can't decode the HEIC bytes. */
async function decodeImage(file: File) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // Most browsers can create bitmaps from pixels, but not from HEIC bytes.
    }
  }
  if (!isHeic(file)) return loadImage(file);

  let heicTo: typeof import("heic-to/csp").heicTo;
  try {
    ({ heicTo } = await import("heic-to/csp"));
  } catch (cause) {
    throw new Error("HEIC/HEIF 변환기를 불러오지 못했습니다. 네트워크 연결을 확인하고 다시 시도해 주세요.", { cause });
  }
  try {
    if (typeof createImageBitmap === "function") {
      try {
        return await heicTo({ blob: file, type: "bitmap" });
      } catch (error) {
        // heic-to reports libheif failures as strings. Only retry when the
        // browser itself failed to turn the decoded pixels into a bitmap.
        if (!(error instanceof Error)) throw error;
      }
    }
    // Older browsers may lack createImageBitmap or its ImageData overload.
    const png = await heicTo({ blob: file, type: "image/png" });
    if (!png.size || png.type !== "image/png") throw new Error("Invalid PNG output");
    return await loadImage(png);
  } catch (cause) {
    throw new Error("HEIC/HEIF 이미지를 읽지 못했습니다. 원본을 확인하거나 JPEG 또는 PNG로 저장한 뒤 다시 시도해 주세요.", { cause });
  }
}

// Browsers may silently encode PNG when asked for a format they don't support.
async function isWebp(blob: Blob | null) {
  if (!blob || blob.type !== "image/webp" || blob.size < 12) return false;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  return String.fromCharCode(...header.subarray(0, 4)) === "RIFF" && String.fromCharCode(...header.subarray(8)) === "WEBP";
}

async function encodeWebp(context: CanvasRenderingContext2D, tryNative: boolean) {
  const { canvas } = context;
  const qualities = [webpQuality, 0.75, 0.6];
  if (tryNative) {
    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality)).catch(() => null);
      if (!blob || !(await isWebp(blob))) break;
      if (blob.size <= maxUploadBytes) return blob;
    }
  }

  // Import only the encoder; its own relative WASM URLs are bundled by Next.
  try {
    const { default: encode } = await import("@jsquash/webp/encode.js");
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (const quality of qualities) {
      const bytes = await encode(pixels, { quality: Math.round(quality * 100) });
      const blob = new Blob([bytes], { type: "image/webp" });
      if (!(await isWebp(blob))) throw new Error("Invalid WebP output");
      if (blob.size <= maxUploadBytes) return blob;
    }
  } catch (cause) {
    throw new Error("WebP 변환에 실패했습니다. 페이지를 새로 고친 뒤 다시 시도해 주세요.", { cause });
  }
  throw new Error("변환한 이미지가 5MB를 초과합니다. 더 작은 이미지를 선택해 주세요.");
}

/** Resize before encoding, avoiding both a full-size canvas and a lossy JPEG round trip. */
async function convertOnCanvas(file: File, reportProgress: (progress: number) => void) {
  const canvas = document.createElement("canvas");
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지 변환용 캔버스를 만들지 못했습니다.");
    const image = await decodeImage(file);
    try {
      const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      if ("close" in image) image.close();
    }
    reportProgress(60);
    return await encodeWebp(context, isHeic(file));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function extension(file: File) {
  return file.name.split(".").pop()?.toLowerCase() ?? "";
}

function fileName(file: File, nextExtension: string) {
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return `${base}.${nextExtension}`;
}

function isHeic(file: File) {
  return heicTypes.includes(file.type.split(";", 1)[0].trim().toLowerCase()) || ["heic", "heif"].includes(extension(file));
}

function isGif(file: File) {
  return file.type === "image/gif" || extension(file) === "gif";
}

function canConvert(file: File) {
  return isHeic(file) || ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/avif", "image/bmp"].includes(file.type.toLowerCase()) || ["jpg", "jpeg", "png", "webp", "avif", "bmp"].includes(extension(file));
}

export function isUploadableImage(file: File) {
  return isGif(file) || canConvert(file);
}

/**
 * Converts only still raster images in the author's browser. GIFs deliberately
 * stay untouched so their animation survives, and no image bytes reach a
 * Vercel function until after the WebP conversion finishes.
 */
export async function prepareImageForUpload(file: File, onProgress?: (progress: ImageUploadProgress) => void) {
  if (!isUploadableImage(file)) throw new Error("JPEG, PNG, WebP, AVIF, BMP, HEIC/HEIF 또는 GIF 파일만 올릴 수 있습니다.");
  if (file.size > maxSourceBytes) throw new Error("변환 전 이미지 크기는 20MB 이하여야 합니다.");
  if (isGif(file)) {
    if (file.size > maxUploadBytes) throw new Error("GIF 이미지는 5MB 이하여야 합니다.");
    return file;
  }

  let lastProgress = -1;
  const reportProgress = (progress: number) => {
    // Image encoders can report dozens of ticks. Limiting UI updates to 5% steps
    // keeps the surrounding editor responsive while still communicating progress.
    const nextProgress = Math.min(100, Math.max(0, Math.round(progress / 5) * 5));
    if (nextProgress <= lastProgress) return;
    lastProgress = nextProgress;
    onProgress?.({ stage: "converting", progress: nextProgress });
  };
  reportProgress(0);
  // Keep the worker path for other formats. If its WebP encoder fails, retry
  // from the original pixels with libwebp rather than relabeling a PNG as WebP.
  let converted: Blob | null = null;
  if (!isHeic(file)) {
    try {
      const { default: imageCompression } = await import("browser-image-compression");
      converted = await imageCompression(file, {
        fileType: "image/webp",
        initialQuality: webpQuality,
        maxSizeMB: targetMB,
        maxWidthOrHeight: maxEdge,
        onProgress: (progress) => reportProgress(progress * 0.9),
        useWebWorker: true,
      });
    } catch {
      // The browser may lack worker or WebP encoding support.
    }
  }
  if (!converted || converted.size > maxUploadBytes || !(await isWebp(converted))) {
    converted = await convertOnCanvas(file, reportProgress);
  }
  reportProgress(100);
  return new File([converted], fileName(file, "webp"), { type: converted.type, lastModified: file.lastModified });
}

export async function uploadImage(file: File, onProgress?: (progress: ImageUploadProgress) => void) {
  const prepared = await prepareImageForUpload(file, onProgress);
  onProgress?.({ stage: "uploading" });
  const form = new FormData();
  form.append("file", prepared);
  const response = await fetch("/api/upload", { method: "POST", body: form });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error ?? "이미지 업로드에 실패했습니다.");
  }
  const payload = await response.json().catch(() => null) as { url?: string } | null;
  if (!payload?.url) throw new Error("이미지 업로드에 실패했습니다.");
  return { url: payload.url, file: prepared };
}
