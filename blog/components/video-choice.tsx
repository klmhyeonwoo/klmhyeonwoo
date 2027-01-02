"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { clipLimit, videoByteLimit, videoGif } from "./video-gif";
import "./video-choice.css";

function normalize(file: File) {
  const ext = /\.(mp4|webm|mov)$/i.exec(file.name)?.[1].toLowerCase();
  const mime = ext === "mov" ? "video/quicktime" : ext && `video/${ext}`;
  if (!mime || (file.type && file.type !== "application/octet-stream" && file.type !== mime)) return null;
  return file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}

export function chooseVideo(file: File, signal: AbortSignal): Promise<File | null> {
  if (signal.aborted || typeof document === "undefined") return Promise.resolve(null);
  const original = normalize(file);
  const url = URL.createObjectURL(original ?? file);
  const dialog = document.createElement("dialog");
  dialog.className = "video-choice";
  dialog.setAttribute("aria-label", "동영상 추가");
  document.body.append(dialog);
  const root = createRoot(dialog);
  const job = new AbortController();
  return new Promise(resolve => {
    const cancel = () => finish(null);
    function finish(result: File | null) {
      if (job.signal.aborted) return;
      job.abort();
      signal.removeEventListener("abort", cancel);
      const video = dialog.querySelector("video");
      video?.pause();
      video?.removeAttribute("src");
      video?.load();
      if (dialog.open) dialog.close();
      dialog.remove();
      URL.revokeObjectURL(url);
      queueMicrotask(() => root.unmount());
      resolve(result);
    }
    signal.addEventListener("abort", cancel);
    dialog.onclose = cancel;
    dialog.oncancel = cancel;
    // Native modality makes the editor inert. Also wrap Tab at the browser chrome boundary.
    dialog.onkeydown = event => {
      if (event.key !== "Tab") return;
      const buttons = dialog.querySelectorAll<HTMLButtonElement>("button:enabled");
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.target === (event.shiftKey ? first : last) || event.target === dialog) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    root.render(<Picker {...{ dialog, file, original, url, finish }} signal={job.signal} />);
  });
}

type Props = {
  dialog: HTMLDialogElement; file: File; original: File | null; url: string;
  signal: AbortSignal; finish: (result: File | null) => void;
};

function Picker({ dialog, file, original, url, signal, finish }: Props) {
  const id = useId();
  const player = useRef<HTMLVideoElement>(null);
  const blocked = !file.size ? "빈 파일이에요" : !original ? "MP4, WebM, MOV만 가능해요"
    : file.size > videoByteLimit ? "4.3MB를 초과했어요" : "";
  const [gif, setGif] = useState(!!blocked);
  const [total, setTotal] = useState(0);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(clipLimit);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ percent: number; retry: boolean } | null>(null);
  const lastStart = Math.max(0, Math.round(total * 10) - 2) / 10;
  const available = Math.min(clipLimit, Math.round((total - start) * 10) / 10);
  const duration = Math.min(length, available);
  const canConvert = total >= 0.2;

  useLayoutEffect(() => {
    if (signal.aborted) return;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("input:checked:enabled")?.focus();
    const timer = setTimeout(() => setTotal(t => t || -1), 12000);
    return () => clearTimeout(timer);
  }, [dialog, signal]);

  function readDuration(video: HTMLVideoElement) {
    if (video.videoWidth && video.videoHeight && Number.isFinite(video.duration)) {
      setTotal(Math.floor(video.duration * 10) / 10 || -1);
    }
  }
  function move(time: number) {
    const next = Math.max(0, Math.min(lastStart, Math.floor(time * 10) / 10));
    setStart(next);
    setError("");
    if (player.current) {
      player.current.pause();
      player.current.currentTime = next;
    }
  }
  async function confirm() {
    if (progress || signal.aborted) return;
    if (!gif) return finish(blocked ? null : original);
    if (!canConvert || !player.current) return;
    setError("");
    setProgress({ percent: 0, retry: false });
    dialog.querySelector<HTMLButtonElement>("footer button")?.focus();
    try {
      const result = await videoGif(player.current, file.name, start, duration, signal,
        (percent, retry) => setProgress({ percent, retry }));
      if (result) return finish(result);
      setError("GIF가 4.3MB를 넘어요. 구간을 더 짧게 선택해 주세요.");
    } catch {
      if (!signal.aborted) setError(`GIF로 변환하지 못했어요. ${blocked ? "다른 영상으로 시도해 주세요." : "다른 구간을 선택하거나 원본을 사용해 주세요."}`);
    } finally {
      if (!signal.aborted) setProgress(null);
    }
  }

  return <div className="vc-body">
    <header>
      <h2>동영상 추가</h2>
      <button type="button" aria-label="닫기" onClick={() => finish(null)}>×</button>
    </header>
    <video ref={player} src={url} aria-label="동영상 미리보기" controls={!progress} muted playsInline
      preload="auto" disablePictureInPicture onError={() => setTotal(-1)}
      onLoadedMetadata={e => {
        const video = e.currentTarget;
        // Some MediaRecorder WebMs have no duration until the first seek.
        if (video.duration === Infinity) video.currentTime = 1e10;
        else readDuration(video);
      }}
      onDurationChange={e => {
        const video = e.currentTarget;
        if (Number.isFinite(video.duration) && video.currentTime > video.duration) video.currentTime = 0;
        readDuration(video);
      }} />
    <div className="vc-file">
      <span title={file.name}>{file.name}</span>
      <span>{(file.size / 1e6).toFixed(2)} MB{total > 0 && ` · ${total}초`}</span>
    </div>
    <div role="radiogroup" aria-label="추가 형식" className="vc-options">
      <label>
        <input type="radio" name={id} checked={!gif} disabled={!!blocked || !!progress}
          onChange={() => { setGif(false); setError(""); }} />
        <strong>원본 동영상</strong><small>{blocked || "화질과 소리 유지"}</small>
      </label>
      <label>
        <input type="radio" name={id} checked={gif} disabled={!canConvert || !!progress}
          onChange={() => { setGif(true); setError(""); }} />
        <strong>움직이는 GIF</strong><small>소리 없이 반복 재생</small>
      </label>
    </div>
    {total === 0 ? <p role="status">영상을 확인하고 있어요.</p> : !canConvert ?
      <p role="alert">{total > 0 ? "0.2초보다 짧은 영상은 GIF로 만들 수 없어요." : "이 브라우저에서 영상을 읽지 못해 GIF로 만들 수 없어요."} {blocked ? "다른 영상을 선택해 주세요." : "원본은 그대로 추가할 수 있어요."}</p>
      : gif && !progress && <div className="vc-clip">
        <label>시작 <output>{start.toFixed(1)}초</output>
          <input type="range" min={0} max={lastStart} step={0.1} value={start}
            aria-label="시작 시간" aria-valuetext={`${start}초`} onChange={e => move(e.currentTarget.valueAsNumber)} />
        </label>
        <button type="button" onClick={() => move(player.current?.currentTime ?? 0)}>현재 위치로</button>
        <label>길이 <output>{duration.toFixed(1)}초</output>
          <input type="range" min={0.2} max={available} step={0.1} value={duration}
            aria-label="길이" aria-valuetext={`${duration}초`} onChange={e => { setLength(e.currentTarget.valueAsNumber); setError(""); }} />
        </label>
        <small>이 기기에서 변환해요. 최대 {clipLimit}초 · 480px · 10fps · 4.3MB</small>
      </div>}
    {progress && <div>
      <p role="status">{progress.retry ? "용량을 줄여 다시 변환하고 있어요" : "GIF로 변환하고 있어요"} · {progress.percent}%</p>
      <progress aria-label="GIF 변환 진행률" value={progress.percent} max={100} />
    </div>}
    {error && <p role="alert">{error}</p>}
    <footer>
      <button type="button" onClick={() => finish(null)}>{progress ? "변환 취소" : "취소"}</button>
      <button type="button" disabled={!!progress || (gif ? !canConvert : !!blocked)} onClick={confirm}>
        {gif ? "GIF로 변환" : "원본 추가"}
      </button>
    </footer>
  </div>;
}
