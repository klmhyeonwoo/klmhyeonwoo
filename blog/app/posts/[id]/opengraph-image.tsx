import { shareCard } from '@/app/_share/card';
import { getPosts } from '@/lib/posts';

export const alt = 'wavy studio 게시글';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = false;

export function generateStaticParams() {
  return getPosts().map(({ id }) => ({ id }));
}

export default async function PostOpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = getPosts().find(item => item.id === id && !item.isPrivate);
  return shareCard({
    title: post?.title ?? 'wavy studio',
    label: post?.category ?? 'wavystudio.xyz',
    detail: post?.date.replace(/-/g, '.') ?? '',
  });
}
