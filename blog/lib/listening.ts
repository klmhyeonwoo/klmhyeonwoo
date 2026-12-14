export const periods = { daily: "오늘", weekly: "이번 주", monthly: "이번 달" };
export type Cycle = keyof typeof periods;
export type Track = { title: string; artist: string; url: string; sample?: boolean };
export type ListeningSettings = { cycle: Cycle; tracks: Track[] };
export const maxTracks = 50;

export type Source = { type: "video" | "playlist"; id: string } | { type: "audio" };

// Never forward an arbitrary URL into the iframe or fetch audio on the server.
export function sourceFor(value: string): Source | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.replace(/^www\./, "");
  const [, path, id] = url.pathname.split("/");
  const list = url.searchParams.get("list");
  if (host === "youtu.be" || ["youtube.com", "music.youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
    if (path === "playlist" || path === "embed" && id === "videoseries") {
      return list && /^[a-zA-Z0-9_-]{2,128}$/.test(list) ? { type: "playlist", id: list } : null;
    }
    const video = host === "youtu.be" ? path : path === "watch" ? url.searchParams.get("v") :
      ["embed", "shorts", "live"].includes(path) ? id : null;
    return video && /^[\w-]{11}$/.test(video) ? { type: "video", id: video } : null;
  }
  return /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i.test(url.pathname) ? { type: "audio" } : null;
}

export function parseListening(value: unknown): ListeningSettings | null {
  if (!value || typeof value !== "object") return null;
  const { cycle, tracks } = value as Partial<ListeningSettings>;
  if (!cycle || typeof cycle !== "string" || !Object.hasOwn(periods, cycle) ||
    !Array.isArray(tracks) || !tracks.length || tracks.length > maxTracks) return null;
  const clean: Track[] = [];
  for (const track of tracks) {
    if (typeof track?.title !== "string" || !track.title.trim() || track.title.length > 120 ||
      typeof track.artist !== "string" || track.artist.length > 100 ||
      typeof track.url !== "string" || track.url.length > 2048 || !sourceFor(track.url.trim())) return null;
    clean.push({ title: track.title.trim(), artist: track.artist.trim(), url: track.url.trim(),
      ...(track.sample === true ? { sample: true } : {}) });
  }
  return { cycle, tracks: clean };
}

export const dayMs = 86_400_000;
export function kstDay(time: number) {
  return Math.floor((time + 9 * 3_600_000) / dayMs);
}

export function pickIndex({ cycle, tracks }: ListeningSettings, day: number) {
  const date = new Date(day * dayMs);
  // Unix day zero was a Thursday. The preceding Monday starts week zero.
  const slot = cycle === "monthly" ? (date.getUTCFullYear() - 1970) * 12 + date.getUTCMonth()
    : cycle === "weekly" ? Math.floor((day + 3) / 7) : day;
  return ((slot % tracks.length) + tracks.length) % tracks.length;
}
