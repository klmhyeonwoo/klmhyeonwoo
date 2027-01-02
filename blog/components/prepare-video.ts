import { mediaUrl } from "@/lib/editor-media";
import { uploadImage } from "@/lib/client-image-upload";
import { chooseVideo } from "./video-choice";

export const isVideoFile = (file: File) => file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name);

/** Keep a local clip private until the author explicitly chooses a format. */
export async function attachVideo(file: File, signal: AbortSignal, onUploading: () => void) {
  const selected = await chooseVideo(file, signal);
  if (!selected || signal.aborted) return null;
  onUploading();
  const image = selected.type === "image/gif";
  let src: string;
  if (image) {
    src = mediaUrl((await uploadImage(selected)).url);
  } else {
    const form = new FormData();
    form.append("file", selected);
    const response = await fetch("/api/attachments", { method: "POST", body: form, signal });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(response.status === 413 ? "동영상이 너무 큽니다. 짧은 구간을 GIF로 변환해 보세요." : data?.error || "동영상을 올리지 못했습니다.");
    src = mediaUrl(data?.url);
  }
  if (!src) throw new Error("첨부 파일의 주소를 받지 못했습니다.");
  if (signal.aborted) return null;
  return { type: image ? "image" : "video", attrs: { src, alt: selected.name, name: selected.name, mime: selected.type, size: selected.size, status: "ready" } };
}
