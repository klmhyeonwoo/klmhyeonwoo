'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, UserRound } from 'lucide-react';
import { deleteComment, getComments, writeComment } from './comment-actions';
import './reader-comments.css';

type Comment = { id: string; body: string; createdAt: string; canDelete: boolean };
const date = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function CommentSection({ postId }: { postId: string }) {
  const root = useRef<HTMLElement>(null);
  const [rows, setRows] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [archiveError, setArchiveError] = useState(false);
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const data = await getComments(postId);
      if ('error' in data) { setError(data.error); return; }
      setRows(data.comments);
      setArchiveError(data.archiveUnavailable);
    } catch { setError('댓글을 불러오지 못했어요.'); }
  }, [postId]);
  useEffect(() => {
    const node = root.current;
    if (!node || !('IntersectionObserver' in window)) { void load(); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      void load();
    }, { rootMargin: '700px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !rows || !text.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const trap = new FormData(event.currentTarget).get('website');
      const result = await writeComment(postId, text, String(trap ?? ''));
      if (!result.comment) { setError(result.error); return; }
      setRows([result.comment, ...rows]); setText(''); setNotice('댓글을 등록했어요.');
    } catch { setError('등록 여부를 확인하지 못했어요. 새로고침 후 확인해 주세요.'); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (busy || !rows || !window.confirm('이 댓글을 삭제할까요?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await deleteComment(postId, id);
      if (result.error) { setError(result.error); return; }
      setRows(rows.filter(row => row.id !== id)); setNotice('댓글을 삭제했어요.');
    } catch { setError('댓글을 삭제하지 못했어요.'); }
    finally { setBusy(false); }
  }
  return <section id="comments" ref={root} className="comments reader-comments" aria-label="댓글">
    <h2>댓글{rows && <span>{rows.length}</span>}</h2>
    <form onSubmit={submit}>
      <label htmlFor="reader-comment"><UserRound size={16} aria-hidden="true" />익명</label>
      <input name="website" tabIndex={-1} autoComplete="off" hidden aria-hidden="true" />
      <textarea id="reader-comment" rows={3} maxLength={1000} required readOnly={busy} value={text}
        placeholder="로그인 없이 댓글을 남겨 보세요." aria-label="익명 댓글" aria-describedby="reader-note"
        onChange={e => { setText(e.target.value); setNotice(''); }} />
      <div className="reader-controls">
        <span>{text.length.toLocaleString('ko-KR')} / 1,000</span>
        <button type="submit" disabled={!rows || !text.trim() || busy}>등록<ArrowUp size={15} aria-hidden="true" /></button>
      </div>
    </form>
    <p id="reader-note">댓글은 GitHub에 공개 저장돼요. 개인정보는 적지 마세요.</p>
    <span role="status" className="sr-only">{notice}</span>
    {error && <p role="alert">{error}{!rows && <button type="button" onClick={load}>다시 시도</button>}</p>}
    {archiveError && <p>이전 댓글을 불러오지 못했어요.</p>}
    {!rows && !error && <p>댓글을 불러오는 중…</p>}
    {!!rows?.length && <ol>{rows.map(row => <li key={row.id}>
      <div><span><UserRound size={15} aria-hidden="true" /></span><strong>익명</strong>
        <time dateTime={row.createdAt}>{date.format(new Date(row.createdAt))}</time>
        {row.canDelete && <button type="button" disabled={busy} onClick={() => remove(row.id)}>삭제</button>}
      </div>
      <p>{row.body}</p>
    </li>)}</ol>}
  </section>;
}
