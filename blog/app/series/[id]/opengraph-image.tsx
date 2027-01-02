import { shareCard } from '@/app/_share/card';
import { getPosts } from '@/lib/posts';
import { getSeries } from '@/lib/series';
import { canonicalPostId } from '@/lib/seo';

export const alt = 'wavy studio 아티클 시리즈';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = false;

export function generateStaticParams() {
  return getSeries().map(({ id }) => ({ id }));
}

export default async function SeriesOpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const series = getSeries().find(item => item.id === id);
  const count = getPosts().filter(item => item.seriesId === id && canonicalPostId(item.id) === item.id).length;
  return shareCard({ title: series?.name ?? '아티클 시리즈', label: '아티클 시리즈', detail: `글 ${count}편` });
}
