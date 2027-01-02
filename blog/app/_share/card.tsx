import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

const directory = join(process.cwd(), 'app', '_share');
const font = readFileSync(join(directory, 'Pretendard-ExtraBold.woff'));
const backdrop = 'data:image/jpeg;base64,' + readFileSync(join(directory, 'sheep.jpg')).toString('base64');
const green = '#baf999';

function plain(text: string) {
  return text.normalize('NFC').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu, ' ').replace(/\s+/g, ' ').trim();
}

// Measure mixed Latin and Hangul in ems. Keep words intact and avoid a
// lonely last word by minimizing the squared slack across the whole title.
function width(s: string) {
  return Array.from(s).reduce((total, c) => total + (
    c === ' ' ? .23 : /[ijltI1.,:;!'|`]/.test(c) ? .31 : /[mwMW@%]/.test(c) ? .91 :
    /[A-Z]/.test(c) ? .71 : /[a-z0-9]/.test(c) ? .58 : /[\x21-\x7e]/.test(c) ? .53 : .91
  ), 0);
}

export function layoutTitle(raw: string) {
  const title = plain(raw) || 'wavy studio';
  const words = title.split(' ');
  let choice: { size: number; lines: string[]; score: number } | undefined;
  for (let size = 88; size >= 42; size -= 2) {
    const limit = 612 / size;
    const lineCount = Math.min(4, Math.floor(310 / (size * 1.18)));
    if (width(title) > limit * lineCount + 1 || words.some(w => width(w) > limit)) continue;
    type Fit = { cost: number; lines: string[] };
    const best: Fit[] = [{ cost: 0, lines: [] }];
    for (let end = 1; end <= words.length; end++) {
      best[end] = { cost: Infinity, lines: [] };
      for (let start = end - 1; start >= 0; start--) {
        const line = words.slice(start, end).join(' ');
        const slack = limit - width(line);
        if (slack < 0) break;
        if (best[start].lines.length >= lineCount) continue;
        const cost = best[start].cost + slack ** 2 + (start && /^[,.:;!?)}\]]/.test(line) ? 100 : 0);
        if (cost < best[end].cost) best[end] = { cost, lines: [...best[start].lines, line] };
      }
    }
    const fit = best[words.length];
    if (!Number.isFinite(fit.cost)) continue;
    const widths = fit.lines.map(width);
    const balance = Math.min(...widths) / Math.max(...widths);
    const score = size + 15 * balance - fit.lines.length * 5
      - (fit.lines.length > 1 && /^\(.*\)$/.test(fit.lines.at(-1)!) ? 12 : 0);
    if (!choice || choice.score < score) choice = { size, lines: fit.lines, score };
  }
  if (choice) return { size: choice.size, lines: choice.lines };
  // Handle unusually long unbroken tokens or titles without clipping a glyph.
  const lines = [''];
  for (const c of Array.from(title)) {
    if (width(lines[lines.length - 1] + c) > 14) {
      if (lines.length === 4) { lines[3] = lines[3].slice(0, -1) + '…'; break; }
      lines.push('');
    }
    if (c !== ' ' || lines[lines.length - 1]) lines[lines.length - 1] += c;
  }
  return { size: 42, lines };
}

type Card = { title: string; label: string; detail: string; home?: boolean };
export function shareCard({ title, label, detail, home }: Card) {
  const heading = home ? { size: 108, lines: ['wavy studio'] } : layoutTitle(title);
  return new ImageResponse(
    <div style={{ display: 'flex', position: 'relative', width: 1200, height: 630, background: '#101e1a', color: '#fbfcf4', fontFamily: 'Pretendard', fontWeight: 800 }}>
      <img alt="" src={backdrop} width={1200} height={630} style={{ position: 'absolute', top: 0, left: 0 }} />
      <div style={{ position: 'absolute', top: 60, left: 68, display: 'flex', alignItems: 'center' }}>
        <svg width={home ? 80 : 54} height={home ? 48 : 34} viewBox="0 0 60 36">
          <path d="M5 20 C11 20 11 8 17 8 C23 8 23 28 29 28 C35 28 35 8 41 8 C47 8 47 20 55 20" fill="none" stroke={green} strokeWidth="8" strokeLinecap="round"/>
        </svg>
        {!home && <div style={{ display: 'flex', marginLeft: 13, fontSize: 34, letterSpacing: '-1.6px' }}>wavy studio</div>}
      </div>
      <div style={{ position: 'absolute', left: 65, top: 147, height: 336, width: 650, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start' }}>
        {heading.lines.map((line, i) => <div key={i} style={{ display: 'flex', flexShrink: 0, fontSize: heading.size, lineHeight: 1.18, letterSpacing: -heading.size * (home ? .054 : .032), whiteSpace: 'nowrap' }}>{line}{home && <span style={{ color: green }}>.</span>}</div>)}
        {home && <div style={{ display: 'flex', color: '#d8e9da', marginLeft: 5, marginTop: 12, fontSize: 37, letterSpacing: '-1.3px' }}>현우의 개발과 일상 기록</div>}
      </div>
      <div style={{ position: 'absolute', left: 70, bottom: 61, display: 'flex', alignItems: 'center', fontSize: 26, letterSpacing: '-.6px' }}>
        <div style={{ display: 'flex', color: green }}>{plain(label)}</div>
        {detail && <div style={{ display: 'flex', background: '#739184', width: 4, height: 4, borderRadius: 2, marginLeft: 17, marginRight: 17 }} />}
        {detail && <div style={{ display: 'flex', color: '#c2d1c9', fontSize: 24 }}>{plain(detail)}</div>}
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: 'Pretendard', data: font, weight: 800, style: 'normal' }] },
  );
}
