import { shareCard } from './_share/card';

export const alt = 'wavy studio | 현우의 개발과 일상 기록';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return shareCard({ home: true, title: 'wavy studio', label: 'wavystudio.xyz', detail: '' });
}
