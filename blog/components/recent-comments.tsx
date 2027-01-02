import { readerComments } from "./comment-store";
import type { PostMeta } from "@/lib/posts";
import { PrefetchLink } from "@/components/prefetch-link";

export function RecentCommentsFallback() {
  return (
    <aside className="recent-comments recent-comments-loading" aria-busy="true" aria-labelledby="recent-comments-title">
      <header><h2 id="recent-comments-title">최신 댓글</h2></header>
      <div className="recent-comments-placeholder" aria-hidden="true"><span /><span /></div>
      <span className="sr-only">최신 댓글을 불러오는 중입니다.</span>
    </aside>
  );
}

export async function RecentComments({ posts }: { posts: PostMeta[] }) {
  const result = await readerComments(null).catch(() => null);
  const titles = new Map(posts.map(post => [post.id, post.title]));
  const comments = result?.comments.filter(c => titles.has(c.postId)).slice(0, 4) ?? [];
  return <aside className="recent-comments" aria-labelledby="recent-comments-title">
    <header><h2 id="recent-comments-title">최신 댓글</h2></header>
    {comments.length === 0 ? <p className="recent-comments-empty">{result ? '아직 댓글이 없습니다.' : '댓글을 불러오지 못했어요.'}</p> :
      <ul>{comments.map(c => <li key={c.id}><PrefetchLink href={`/posts/${c.postId}#comments`}>
        <div className="recent-comment-author"><span>익</span><strong>익명</strong></div>
        <p className="recent-comment-body">{c.body.slice(0, 150)}</p><small>{titles.get(c.postId)}</small>
      </PrefetchLink></li>)}</ul>}
  </aside>;
}
