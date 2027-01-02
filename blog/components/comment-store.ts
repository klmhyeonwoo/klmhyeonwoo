import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { unstable_cache, revalidateTag } from 'next/cache';

const marker = 'wavy-reader-comments-v1';
const title = '[블로그] 익명 댓글';
const tag = 'reader-comments-v1';
const encode = (text: string) => Buffer.from(text, 'utf8').toString('base64url');
const proof = (key: string, salt: string) => createHash('sha256').update(`${salt}:${key}`).digest('hex');

type Thread = { number: number; title: string; body: string; user: { login: string }; pull_request?: unknown };
type Entry = { id: number; body: string; created_at: string; user: { login: string } };
type RecordData = { postId: string; body: string; salt: string; owner: string };
type Saved = RecordData & { id: number; createdAt: string };
type Public = { id: string; postId: string; body: string; createdAt: string; canDelete: boolean };

function config() {
  const { GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_TOKEN: token } = process.env;
  if (!owner || !repo || !token) throw new Error('Comment storage unavailable');
  return { owner, repo, token };
}

async function github<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const { owner, repo, token } = config();
  const url = path === 'graphql' ? 'graphql' : `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${path}`;
  const response = await fetch(`https://api.github.com/${url}`, {
    method, cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  if (!response.ok) throw new Error(`Reader comment storage: ${response.status}`);
  return response.status === 204 ? undefined as T : response.json();
}

async function pages<T>(path: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const batch = await github<T[]>(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    rows.push(...batch);
    if (batch.length < 100) return rows;
  }
}

async function threads() {
  const { owner } = config();
  const issues = await pages<Thread>(`issues?state=all&creator=${encodeURIComponent(owner)}`);
  return issues.filter(i => !i.pull_request && i.user.login === owner && i.title === title && i.body === marker);
}

// Only read records from the dedicated thread written by the blog account.
// The encoded payload is PUBLIC, not encrypted. It cannot render as GitHub
// Markdown, ping other accounts, or issue commands as the blog owner.
function parse(row: Entry): Saved | null {
  if (row.user?.login !== config().owner || !row.body?.startsWith(`${marker}:`)) return null;
  try {
    const v = JSON.parse(Buffer.from(row.body.slice(marker.length + 1), 'base64url').toString('utf8'));
    if (typeof v.postId !== 'string' || typeof v.body !== 'string' || !v.body.trim() || v.body.length > 1000 ||
      !/^[0-9a-f]{32}$/.test(v.salt) || !/^[0-9a-f]{64}$/.test(v.owner)) return null;
    return { postId: v.postId, body: v.body, salt: v.salt, owner: v.owner, id: row.id, createdAt: row.created_at };
  } catch { return null; }
}

async function load() {
  const list = await threads();
  const batches = await Promise.all(list.map(i => pages<Entry>(`issues/${i.number}/comments`)));
  const records = batches.flat().map(parse).filter((c): c is Saved => c !== null);
  return { thread: list[0]?.number, records };
}
const cached = unstable_cache(load, [tag], { tags: [tag], revalidate: 60 });
function invalidate() {
  try { revalidateTag(tag, { expire: 0 }); } catch { console.error('Reader comment cache refresh failed'); }
}

// Legacy Giscus is read-only. Never request account names, avatars or profile links.
type Old = { id: string; body: string; createdAt: string; isMinimized: boolean };
type Discussion = { title: string; comments: { nodes: (Old & { replies: { nodes: Old[] } })[] } };
const legacy = unstable_cache(async (): Promise<Public[]> => {
  const repo = process.env.NEXT_PUBLIC_GISCUS_REPO;
  const categoryId = process.env.NEXT_PUBLIC_GISCUS_CATEGORY_ID;
  if (!repo || !categoryId) return [];
  const [owner, name] = repo.split('/');
  const query = `query ReaderArchive($owner:String!, $name:String!, $categoryId:ID!) {
    repository(owner:$owner,name:$name) { discussions(first:50,categoryId:$categoryId) { nodes {
      title comments(first:50) { nodes { id body createdAt isMinimized replies(first:20) { nodes { id body createdAt isMinimized } } } }
    } } }
  }`;
  const result = await github<{ data?: { repository?: { discussions: { nodes: Discussion[] } } } }>('graphql', 'POST', { query, variables: { owner, name, categoryId } });
  const discussions = result.data?.repository?.discussions?.nodes;
  if (!discussions) throw new Error('Comment archive unavailable');
  return discussions.flatMap(d => {
    const postId = /^\/?posts\/([a-z0-9-]+)\/?$/.exec(d.title)?.[1];
    if (!postId) return [];
    return d.comments.nodes.flatMap(c => [c, ...c.replies.nodes]).filter(c => !c.isMinimized && c.body.trim()).map(c => ({
      id: `old-${c.id}`, postId, body: c.body, createdAt: c.createdAt, canDelete: false,
    }));
  });
}, ['reader-archive-v1'], { revalidate: 600 });

function owns(c: Saved, key: string) { return !!key && proof(key, c.salt) === c.owner; }
function present(c: Saved, key: string, admin: boolean): Public {
  return { id: String(c.id), postId: c.postId, createdAt: c.createdAt, body: c.body, canDelete: admin || owns(c, key) };
}
export async function readerComments(postId: string | null, key = '', admin = false) {
  const [live, archive] = await Promise.all([cached(), legacy().catch(() => null)]);
  const matches = (c: { postId: string }) => postId === null || c.postId === postId;
  const comments = [...live.records.filter(matches).map(c => present(c, key, admin)), ...(archive ?? []).filter(matches)];
  return { comments: comments.sort((a,b) => b.createdAt.localeCompare(a.createdAt)), archiveUnavailable: !archive };
}

export async function addReaderComment(postId: string, body: string, key: string) {
  const { thread, records } = await load();
  const now = Date.now();
  const recent = records.filter(c => now - Date.parse(c.createdAt) < 3600000);
  if (recent.length >= 60 || recent.some(c => owns(c, key) && now - Date.parse(c.createdAt) < 30000)) return { error: '잠시 후 다시 시도해 주세요.' };
  if (recent.some(c => c.postId === postId && c.body === body)) return { error: '같은 내용의 댓글이 이미 있어요.' };
  const number = thread ?? (await github<Thread>('issues', 'POST', { title, body: marker })).number;
  const salt = randomBytes(16).toString('hex');
  const record = { postId, body, salt, owner: proof(key, salt) };
  const row = await github<Entry>(`issues/${number}/comments`, 'POST', { body: `${marker}:${encode(JSON.stringify(record))}` });
  invalidate();
  return { comment: present({ ...record, id: row.id, createdAt: row.created_at }, key, false) };
}

export async function removeReaderComment(postId: string, id: string, key: string, admin: boolean) {
  const { records } = await load();
  const row = records.find(c => c.postId === postId && String(c.id) === id);
  if (!row || !(admin || owns(row, key))) return false;
  await github(`issues/comments/${row.id}`, 'DELETE');
  invalidate();
  return true;
}
