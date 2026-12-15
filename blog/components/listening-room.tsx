"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Disc3, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { maxTracks, parseListening, periods, sourceFor, type Cycle, type ListeningSettings, type Track } from "@/lib/listening";
import { useAdminSession } from "./admin-session";
import { useToast } from "./toast-provider";
import { published, usePick } from "./listening-card";
import { ListeningPlayer, useListeningPlayback } from "./listening-player";
import s from "./listening.module.css";

const schedule = { daily: "매일", weekly: "매주 월요일", monthly: "매월 1일" };

function Playlist({ settings }: { settings: ListeningSettings }) {
  const pick = usePick(settings);
  const playback = useListeningPlayback();
  const { tracks, cycle } = settings;
  const active = playback.tracks === tracks ? playback.index : pick;
  useEffect(() => { if (active !== null) playback.ensureQueue(tracks, active); }, [active, playback.ensureQueue, tracks]);
  return <div className={s.console}>
    {active !== null ? <ListeningPlayer key={active} track={tracks[active]} index={active} /> : <div aria-hidden="true" />}
    <section className={s.queue} aria-label="선곡 목록">
      <div className={s.line}><h2>선곡 목록 <small>{tracks.length}</small></h2>
        <small>{schedule[cycle]} 0시 추천 변경 (KST)</small></div>
      <div className={s.trackList}>
        {tracks.map((track, index) => {
          const source = sourceFor(track.url)!;
          const selected = active === index;
          const playing = selected && playback.status === "playing";
          return <button type="button" key={index} aria-pressed={selected} className={s.row}
            onClick={() => {
              if (selected) return playing ? playback.pause() : playback.play();
              playback.selectTrack(tracks, index, true);
            }}>
            {playing ? <span className={s.meter} aria-label="재생 중"><i/><i/><i/><i/></span> : <span className={s.trackNo}>{String(index + 1).padStart(2, "0")}</span>}
            <span className={s.album} aria-hidden="true">
              <Disc3 size={24}/>
              {source.type === "video" && <img loading="lazy" src={`https://i.ytimg.com/vi/${source.id}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />}
            </span>
            <span className={s.details}><strong>{track.title}</strong><small>{track.artist || "아티스트 미상"}{track.sample && " · 샘플"}
              {pick === index && <span className={s.badge}>{periods[cycle]}의 추천</span>}</small></span>
          </button>;
        })}
      </div>
    </section>
  </div>;
}

type DraftTrack = Track & {
  rowId: number;
  lookup?: string;
  autoTitle?: boolean;
  autoArtist?: boolean;
  note?: string;
};

type SongInfo = Pick<Track, "title" | "artist">;

async function youtubeInfo(id: string, signal: AbortSignal): Promise<SongInfo> {
  const endpoint = new URL("https://www.youtube.com/oembed");
  endpoint.searchParams.set("url", `https://www.youtube.com/watch?v=${id}`);
  endpoint.searchParams.set("format", "json");
  const response = await fetch(endpoint, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("YouTube metadata unavailable");
  const data = await response.json();
  if (typeof data.title !== "string" || !data.title.trim()) throw new Error("Missing title");
  const channel = typeof data.author_name === "string" ? data.author_name.trim() : "";
  const artist = channel.replace(/\s+-\s+(?:Topic|주제)$/i, "");
  return { title: data.title.trim().slice(0, 120), artist: artist.slice(0, 100) };
}

function Lookup({ rowId, id, done }: {
  rowId: number; id: string; done(rowId: number, id: string, info: SongInfo | null): void;
}) {
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(async () => {
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      const info = await youtubeInfo(id, controller.signal).catch(() => null);
      window.clearTimeout(timeout);
      if (active) done(rowId, id, info);
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [rowId, id, done]);
  return null;
}

function Editor({ initial, preview, close, saved }: {
  initial: ListeningSettings; preview: (value: ListeningSettings) => void; close: () => void; saved: (value: ListeningSettings) => void;
}) {
  const [cycle, setCycle] = useState(initial.cycle);
  const nextId = useRef(initial.tracks.length);
  const [tracks, setTracks] = useState<DraftTrack[]>(() => initial.tracks.map((track, rowId) => ({ ...track, rowId })));
  const loading = tracks.some(track => track.lookup);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const resolved = useCallback((rowId: number, id: string, info: SongInfo | null) => {
    setTracks(rows => rows.map(row => {
      if (row.rowId !== rowId || row.lookup !== id) return row;
      if (!info) return { ...row, lookup: undefined, note: "곡 정보를 불러오지 못했어요. 직접 입력해 주세요." };
      const autoTitle = !row.title.trim() && row.autoTitle !== false;
      const autoArtist = !row.artist.trim() && row.autoArtist !== false && !!info.artist;
      return { ...row, lookup: undefined,
        ...(autoTitle && { title: info.title, autoTitle: true }),
        ...(autoArtist && { artist: info.artist, autoArtist: true }),
        note: autoArtist ? "아티스트는 채널명 기준이에요. 필요하면 수정해 주세요." : "",
      };
    }));
  }, []);
  function change(rowId: number, field: keyof SongInfo | "url", value: string) {
    setTracks(rows => rows.map(row => {
      if (row.rowId !== rowId) return row;
      if (field === "title") return { ...row, title: value, autoTitle: false };
      if (field === "artist") return { ...row, artist: value, autoArtist: false, note: "" };
      const source = sourceFor(value.trim());
      const previous = sourceFor(row.url.trim());
      if (source?.type === "video" && previous?.type === "video" && source.id === previous.id) {
        return { ...row, url: value };
      }
      const title = row.autoTitle || (row.sample && row.autoTitle !== false) ? "" : row.title;
      const artist = row.autoArtist || (row.sample && row.autoArtist !== false) ? "" : row.artist;
      const lookup = source?.type === "video" && (!title.trim() || !artist.trim()) ? source.id : undefined;
      return { rowId, title, artist, url: value, lookup };
    }));
  }
  function move(i: number, j: number) {
    const next = [...tracks];
    [next[i], next[j]] = [next[j], next[i]];
    setTracks(next);
  }
  async function apply(save: boolean) {
    const settings = parseListening({ cycle, tracks });
    if (!settings) return toast({ message: "제목과 지원하는 HTTPS 주소를 입력해 주세요.", tone: "error" });
    if (!save) return preview(settings);
    setBusy(true);
    try {
      const response = await fetch("/api/listening", { method: "PUT", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      saved(settings);
      toast({ message: result.local ? "이 컴퓨터의 선곡 목록에 저장했어요." : "저장했어요. 배포가 끝나면 모두에게 보여요.", tone: "success" });
    } catch (error) {
      toast({ message: error instanceof Error ? error.message : "저장하지 못했어요.", tone: "error" });
    } finally { setBusy(false); }
  }
  return <fieldset className={s.editor} disabled={busy}>
    <div className={s.cycle} role="group" aria-label="추천 주기">
      <strong>추천 주기</strong>
      {(Object.keys(schedule) as Cycle[]).map(key => <button type="button" key={key} aria-pressed={cycle === key} onClick={() => setCycle(key)}>{schedule[key]}</button>)}
    </div>
    <p>공개 YouTube 영상이나 재생목록(/playlist?list=…), 또는 공유 권한이 있는 HTTPS 오디오 주소(.mp3, .m4a, .wav 등)를 입력하세요. 영상 링크를 넣으면 빈 제목과 아티스트를 채워요. 주소는 공개됩니다.</p>
    {tracks.map((track, i) => <div className={s.editRow} key={track.rowId}>
      {track.lookup && <Lookup rowId={track.rowId} id={track.lookup} done={resolved} />}
      <div className={s.actions}><strong>{i + 1}{track.sample && " · 샘플"}</strong>
        <button type="button" aria-label={`${i + 1}번 위로`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp size={16} /></button>
        <button type="button" aria-label={`${i + 1}번 아래로`} disabled={i === tracks.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16} /></button>
        <button type="button" aria-label={`${i + 1}번 삭제`} disabled={tracks.length === 1} onClick={() => setTracks(tracks.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
      </div>
      <input aria-label={`${i + 1}번 주소`} type="url" placeholder="YouTube 링크 또는 오디오 주소" maxLength={2048} value={track.url} onChange={e => change(track.rowId, "url", e.target.value)} />
      <input aria-label={`${i + 1}번 제목`} placeholder="제목" maxLength={120} value={track.title} onChange={e => change(track.rowId, "title", e.target.value)} />
      <input aria-label={`${i + 1}번 아티스트`} placeholder="아티스트 (선택)" maxLength={100} value={track.artist} onChange={e => change(track.rowId, "artist", e.target.value)} />
      {(track.lookup || track.note) && <small role="status">{track.lookup ? "곡 정보를 불러오는 중…" : track.note}</small>}
    </div>)}
    <div className={s.actions}>
      <button type="button" disabled={tracks.length >= maxTracks} onClick={() => setTracks([...tracks, { rowId: nextId.current++, title: "", artist: "", url: "" }])}><Plus size={14} />곡 추가</button>
      <button type="button" onClick={close}>취소</button>
      <button type="button" disabled={loading} onClick={() => apply(false)}>미리 듣기</button>
      <button type="button" className={s.primary} disabled={loading} onClick={() => apply(true)}>{busy ? "저장 중…" : "저장"}</button>
    </div>
  </fieldset>;
}

export function ListeningRoom() {
  const { authenticated } = useAdminSession();
  const [saved, setSaved] = useState(published);
  const [draft, setDraft] = useState<ListeningSettings | null>(null);
  const [editing, setEditing] = useState(false);
  const settings = authenticated ? draft ?? saved : published;
  function close() { setEditing(false); setDraft(null); }
  return <main className={s.room}>
    <div className={s.line}><div><h1>음감회</h1></div>
      {authenticated && !editing && <button type="button" onClick={() => setEditing(true)}><SlidersHorizontal size={15} />선곡 편집</button>}
    </div>
    {authenticated && editing ? <Editor initial={settings ?? { cycle: "daily", tracks: [] }} close={close}
      preview={value => { setDraft(value); setEditing(false); }} saved={value => { setSaved(value); close(); }} /> : <>
      {authenticated && draft && <div className={s.line}><p>미리 듣기 · 아직 저장하지 않았어요.</p><button type="button" onClick={close}>원래대로</button></div>}
      {settings ? <Playlist settings={settings} /> : <p>다음 음감회를 준비 중이에요.</p>}
    </>}
  </main>;
}
