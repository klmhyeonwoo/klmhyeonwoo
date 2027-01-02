// Leave room for multipart headers below Vercel's request limit.
export const videoByteLimit = 4_300_000;
export const clipLimit = 10;

function seek(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  signal.throwIfAborted();
  if (video.error) throw new Error("Video decode failed");
  if (!video.seeking && video.readyState >= 2 && video.currentTime === time) return;
  return new Promise<void>((resolve, reject) => {
    function clean() {
      clearTimeout(timer);
      video.removeEventListener("seeked", ready);
      video.removeEventListener("error", fail);
      signal.removeEventListener("abort", fail);
    }
    function ready() {
      if (video.seeking) return;
      clean();
      resolve();
    }
    function fail() {
      clean();
      reject(signal.reason ?? new Error("Video seek failed"));
    }
    const timer = setTimeout(fail, 8000);
    video.addEventListener("seeked", ready);
    video.addEventListener("error", fail);
    signal.addEventListener("abort", fail);
    try { video.currentTime = time; } catch { fail(); }
  });
}

// Bound the expensive palette search, not the image. A golden-ratio stride
// samples the whole frame without repeatedly hitting the same columns.
function colorSample(data: Uint8ClampedArray) {
  const pixels = new Uint32Array(data.buffer);
  if (pixels.length <= 2048) return data;
  const sample = new Uint32Array(2048);
  for (let i = 0; i < sample.length; i++) {
    sample[i] = pixels[Math.floor((i * 0.61803398875 % 1) * pixels.length)];
  }
  return new Uint8ClampedArray(sample.buffer);
}

export async function videoGif(
  video: HTMLVideoElement, name: string, start: number, duration: number,
  signal: AbortSignal, progress: (percent: number, retry: boolean) => void,
): Promise<File | null> {
  const { videoWidth: w, videoHeight: h } = video;
  const seconds = Math.min(clipLimit, duration, video.duration - start);
  if (!w || !h || !Number.isFinite(seconds) || start < 0 || seconds < 0.19) throw new Error("Invalid clip");
  video.pause();
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!ctx) throw new Error("Canvas unavailable");

  // Never retain decoded frames or allocate a source-resolution canvas.
  for (const [edge, fps, colors] of [[480, 10, 128], [280, 7, 64]]) {
    const scale = Math.min(1, edge / Math.max(w, h));
    const width = canvas.width = Math.max(1, Math.round(w * scale));
    const height = canvas.height = Math.max(1, Math.round(h * scale));
    const frames = Math.max(2, Math.round(seconds * fps));
    const gif = GIFEncoder();
    const tick = (i: number) => Math.round(i * seconds * 100 / frames);
    for (let i = 0; i < frames; i++) {
      progress(Math.round(i * 100 / frames), edge < 480);
      await seek(video, start + i * seconds / frames, signal);
      signal.throwIfAborted();
      ctx.drawImage(video, 0, 0, width, height);
      const data = ctx.getImageData(0, 0, width, height).data;
      const palette = quantize(colorSample(data), colors, { format: "rgb444" });
      gif.writeFrame(applyPalette(data, palette, "rgb444"), width, height, {
        palette, delay: (tick(i + 1) - tick(i)) * 10, repeat: 0,
      });
      if (gif.bytesView().length >= videoByteLimit) break;
    }
    gif.finish();
    const bytes = gif.bytesView();
    if (bytes.length <= videoByteLimit) {
      return new File([bytes], `${name.replace(/\.[^.]+$/, "") || "video"}.gif`, { type: "image/gif" });
    }
  }
  return null;
}
