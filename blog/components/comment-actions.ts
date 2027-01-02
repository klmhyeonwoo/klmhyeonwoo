'use server';

import { cookies, headers } from 'next/headers';
import { createHash, randomBytes } from 'node:crypto';
import matter from 'gray-matter';
import { isAdmin } from '@/lib/auth';
import { getPost } from '@/lib/posts';
import { addReaderComment, readerComments, removeReaderComment } from './comment-store';

const cookie = 'wavy_reader';
const cooldown = new Map<string, number>();
const unavailable = '댓글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
function isPublic(id: string) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(id)) return false;
  const source = getPost(id);
  return !!source && matter(source).data.private !== true;
}
async function browserKey() {
  const key = (await cookies()).get(cookie)?.value;
  return key && /^[0-9a-f]{64}$/.test(key) ? key : '';
}
async function sameOrigin() {
  const h = await headers();
  const host = h.get('host');
  const origin = h.get('origin');
  return !!host && (origin === `https://${host}` || (process.env.NODE_ENV === 'development' && origin === `http://${host}`));
}
export async function getComments(postId: string) {
  if (!isPublic(postId)) return { error: '공개 글에서만 댓글을 볼 수 있어요.' };
  try { return await readerComments(postId, await browserKey(), await isAdmin()); }
  catch { return { error: unavailable }; }
}
export async function writeComment(postId: string, text: string, website: string) {
  if (!await sameOrigin() || !isPublic(postId) || website !== '') return { error: '댓글을 등록할 수 없어요.' };
  if (typeof text !== 'string' || text.length > 1000 || !text.replace(/[\s\u200b-\u200f\ufeff]/gu, '')) return { error: '댓글은 1자 이상 1,000자 이내로 입력해 주세요.' };
  // Short-lived abuse guard only. Addresses are never attached to comments.
  const h = await headers();
  const now = Date.now();
  const address = h.get('x-vercel-forwarded-for') ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const bucket = createHash('sha256').update(address).digest('hex');
  for (const [k, until] of cooldown) if (until <= now) cooldown.delete(k);
  if (cooldown.has(bucket) || cooldown.size >= 5000) return { error: '30초 후 다시 등록해 주세요.' };
  cooldown.set(bucket, now + 30000);
  try {
    const key = await browserKey() || randomBytes(32).toString('hex');
    const result = await addReaderComment(postId, text.trim(), key);
    if (result.comment) (await cookies()).set(cookie, key, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 31536000 });
    return result;
  } catch { return { error: '저장 여부를 확인하지 못했어요. 새로고침 후 확인해 주세요.' }; }
}
export async function deleteComment(postId: string, id: string) {
  if (!await sameOrigin() || !isPublic(postId) || typeof id !== 'string' || !/^\d{1,16}$/.test(id)) return { error: '삭제할 수 없는 댓글이에요.' };
  const key = await browserKey();
  const admin = await isAdmin();
  if (!key && !admin) return { error: '삭제 권한이 없어요.' };
  try {
    if (await removeReaderComment(postId, id, key, admin)) return { ok: true };
    return { error: '이미 삭제됐거나 삭제 권한이 없어요.' };
  } catch { return { error: '댓글을 삭제하지 못했어요. 다시 시도해 주세요.' }; }
}
