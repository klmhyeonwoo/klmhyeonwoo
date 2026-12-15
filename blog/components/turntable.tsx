"use client";

import { memo, useEffect, useId, useRef } from "react";
import s from "./turntable.module.css";

// Draw in deck coordinates (800 × 600). The cabinet, platter and arm sit at
// different heights, but share one projection so the needle stays on the LP.
const projection = "matrix(.96 -.16 .24 .77 24 162)";
const chrome = ["#20232b", "#90959c", "#fff", "#ced2d7", "#626770", "#262932", "#91969c"];
const gunmetal = ["#090a0e", "#42444a", "#16171c", "#08090d", "#292a30"];
const grooves = Array.from({ length: 83 }, (_, i) => 103 + i * 1.88);
const tracks = [118, 149, 186, 221, 249];

function Finish({ id, colors, diagonal = false }: { id: string; colors: string[]; diagonal?: boolean }) {
  return <linearGradient id={id} x2="100%" y2={diagonal ? "70%" : "0%"}>
    {colors.map((color, i) => <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />)}
  </linearGradient>;
}

type Props = { playing: boolean; cover: string | null; number: string; progress(): number };

export const Turntable = memo(function Turntable({ playing, cover, number, progress }: Props) {
  const prefix = useId().replace(/[^a-z0-9_-]/gi, "");
  const id = (key: string) => `${prefix}-${key}`;
  const paint = (key: string) => `url(#${id(key)})`;
  const ref = (key: string) => `#${id(key)}`;
  const arm = useRef<SVGGElement>(null);
  useEffect(() => {
    if (!playing) return;
    const follow = () => arm.current?.style.setProperty("--angle", `${24 + progress() * 19}deg`);
    follow();
    const timer = window.setInterval(follow, 1000);
    return () => window.clearInterval(timer);
  }, [playing, progress]);

  return <svg className={s.scene} viewBox="0 0 960 740" aria-hidden="true" data-playing={playing}>
    <defs>
      <Finish id={id("chrome")} colors={chrome} />
      <Finish id={id("black")} colors={gunmetal} />
      <Finish id={id("face")} colors={["#c6c5c2", "#f7f6f2", "#e5e4e0", "#bcbcbc", "#dfdedb"]} diagonal />
      <Finish id={id("edge")} colors={["#595858", "#9a9997", "#5d5e60", "#474749", "#8a8b8c", "#545558"]} />
      <Finish id={id("front")} colors={["#858584", "#cdcecd", "#adaead", "#878789", "#bcbdbc"]} />
      <Finish id={id("label")} colors={["#ff9b50", "#ff562a", "#d4310f"]} diagonal />
      <linearGradient id={id("sheen")} x1="0" x2="1" y1="0" y2=".5">
        <stop stopColor="#141519"/><stop offset=".3" stopColor="#07080b"/><stop offset=".73" stopColor="#232429"/><stop offset="1" stopColor="#08090d"/>
      </linearGradient>
      <pattern id={id("brush")} width="33" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 1h33M0 3h33" stroke="#fff" strokeOpacity=".25" strokeWidth=".7"/>
        <path d="M0 2h33" stroke="#53504c" strokeOpacity=".12" strokeWidth=".5"/>
      </pattern>
      <filter id={id("blur")} x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="17"/></filter>
      <filter id={id("soft")} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
      <rect id={id("case")} width="800" height="600" rx="21"/>
      <clipPath id={id("art")}><circle r="73"/></clipPath>
      <clipPath id={id("vinyl")}><circle r="258"/></clipPath>
      <g id={id("glint")}>
        <path d="M0 0L-176 -265H128Z" fill="#9eacc0" opacity=".055"/>
        <path d="M0 0L-126 -265H64Z" fill="#dbe4f4" opacity=".11"/>
        <path d="M0 0L-64 -265H26Z" fill="#fff" opacity=".15"/>
        <path d="M0 0L-45 -265H-29Z" fill="#fff" opacity=".16"/>
      </g>
      <g id={id("bolt")}><circle r="7" fill="#fafafa" cy="1"/><circle r="6.5" fill="#5c5e61"/><circle r="5.4" fill={paint("chrome")}/><path d="M-3 0h6M0 -3v6" stroke="#25252a" strokeWidth="2"/></g>
      <path id={id("tube")} d="M0 -81V140C0 194 23 203 10 239C1 265 -25 272 -40 309" fill="none"/>
      <g id={id("pickup")}>
        <use href={ref("tube")} stroke="#23252c" strokeWidth="18"/>
        <use href={ref("tube")} stroke="#81868d" strokeWidth="15"/>
        <use href={ref("tube")} x="-3" stroke="#e9ecee" strokeWidth="7"/>
        <use href={ref("tube")} x="-4" stroke="#fff" strokeWidth="2.4"/>
        <rect x="-30" y="-91" width="60" height="55" rx="7" fill={paint("black")} stroke="#17171a" strokeWidth="2"/>
        <rect x="-31" y="-82" width="62" height="31" rx="3" fill={paint("chrome")}/>
        {Array.from({length: 13}, (_, i) => <path key={i} d={`M${i * 4 - 24} -47v7`} stroke="#ddd" strokeWidth={i % 3 ? 1 : 2}/>)}
        <rect x="-14" y="39" width="28" height="37" rx="4" fill={paint("chrome")} stroke="#3a3b3f"/>
        <g transform="translate(-38 301) rotate(26)">
          <path d="M0 20h46l13 -9" stroke="#16171a" strokeWidth="6" fill="none"/>
          <path d="M0 18h46l13 -9" stroke="#d9dadd" strokeWidth="2" fill="none"/>
          <rect x="-15" y="30" width="30" height="27" rx="4" fill="#151519"/>
          <rect x="-13" y="44" width="26" height="16" rx="3" fill={paint("label")}/>
          <rect x="-13" y="-12" width="26" height="26" rx="3" fill={paint("chrome")}/>
          <path d="M-10 6h20l9 14v24h-38V20Z" fill={paint("black")} stroke="#08080b" strokeWidth="2"/>
          <path d="M-17 41V21l8 -13H9" stroke="#a9abb1" strokeWidth="2" fill="none"/>
          <use href={ref("bolt")} x="-9" y="27"/><use href={ref("bolt")} x="9" y="27"/>
        </g>
      </g>
    </defs>
    {/* Rubber feet and the two stepped faces of the die-cast plinth. */}
    <g transform="translate(4 85)" opacity=".32" filter={paint("blur")}><use href={ref("case")} transform={projection}/></g>
    {[[209,650],[875,540],[85,261]].map(([x,y]) => <g key={x} transform={`translate(${x} ${y})`}>
      <rect x="-43" width="86" height="39" rx="12" fill={paint("black")}/>
      <rect x="-44" y="9" width="88" height="8" fill={paint("chrome")}/>
    </g>)}
    <path d="M25 177V234Q26 244 30 253L163 681Q168 695 186 692L920 570Q937 567 937 548V485Z" fill={paint("black")}/>
    <path d="M24 180V220L165 662Q169 674 185 671L919 549Q936 545 936 533V485Z" fill={paint("edge")}/>
    <path d="M166 607V656Q167 674 186 671L919 549Q936 545 936 533V486Z" fill={paint("front")}/>
    <path d="M169 655Q170 671 187 668L918 546Q934 543 934 532" stroke="#ffffff80" strokeWidth="2" fill="none"/>
    <g transform={projection}>
      <use href={ref("case")} fill={paint("face")} stroke="#9a9b9c" strokeWidth="3"/>
      <use href={ref("case")} fill={paint("brush")} stroke="#fff" strokeWidth="2"/>
      {[[21,21],[779,21],[21,579],[779,579]].map(([x,y]) => <use key={`${x}:${y}`} href={ref("bolt")} x={x} y={y}/>)}
      <g transform="translate(313 292)">
        <circle cy="11" r="279" fill="#121215" opacity=".48" filter={paint("soft")}/>
        <circle r="278" fill={paint("black")} stroke="#18191c" strokeWidth="4"/>
        <circle r="274" fill="none" stroke="#d4d5d7" strokeWidth="5" strokeDasharray="4 5"/>
        <circle cy="-9" r="275" fill={paint("black")} stroke="#626267" strokeWidth="2"/>
        <circle cy="-9" r="271" fill="none" stroke="#e5e5e8" strokeWidth="5" strokeDasharray="5 4"/>
      </g>
      <g transform="translate(308 269)">
        <circle r="274" fill="#17171c" stroke={paint("chrome")} strokeWidth="8"/>
        <circle r="264" fill={paint("sheen")} stroke="#05060a" strokeWidth="6"/>
        <g clipPath={paint("vinyl")}>
          <g filter={paint("soft")}><use href={ref("glint")} transform="rotate(-42)"/><use href={ref("glint")} transform="rotate(138)" opacity=".78"/></g>
          <use href={ref("glint")} transform="rotate(64)" opacity=".31"/><use href={ref("glint")} transform="rotate(244)" opacity=".25"/>
        </g>
        <g fill="none">
          {grooves.map((r,i) => <circle key={i} r={r} stroke={i % 3 ? "#f5f5ff" : "#060609"} opacity={i % 3 ? .16 : .7} strokeWidth={i % 6 ? .65 : 1.6}/>)}
          {tracks.map(r => <circle key={r} r={r} stroke="#000" strokeWidth="3.4" opacity=".58"/>)}
          <circle r="260" stroke="#9a9ca2"/><circle r="97" stroke="#53565a" strokeWidth="2"/>
        </g>
        <g className={s.spin}>
          <circle r="86" fill={paint("label")} stroke="#111116" strokeWidth="4"/>
          <circle r="78" stroke="#ffe7ad" fill="none"/>
          <g textAnchor="middle" fill="#291517" fontFamily="Arial, sans-serif" fontWeight="bold">
            <text y="-26" fontSize="34" letterSpacing="-2">wavy</text>
            <text y="32" fontSize="10" letterSpacing="2">STEREO</text><text y="53" fontSize="14">A · {number}</text>
          </g>
          {cover && <image href={cover} clipPath={paint("art")} x="-99" y="-99" width="198" height="198" preserveAspectRatio="xMidYMid slice"/>}
          <circle r="251" stroke="#fdfdff" strokeDasharray="71 415 92 1000" strokeWidth="2" opacity=".35" fill="none"/>
          <circle r="111" stroke="#fff" strokeDasharray="60 223 12 410" opacity=".3" fill="none"/>
        </g>
        <circle cy="2" r="15" fill="#05050a88"/><circle r="11" fill={paint("chrome")}/><ellipse cy="-5" rx="10" ry="8" fill={paint("face")}/>
      </g>
      {/* Start switch, speed selector, power lamp and pitch scale. */}
      <g transform="translate(82 515)" fill="#24252a" fontFamily="Arial,sans-serif" fontSize="10" fontWeight="bold">
        <circle r="39" fill={paint("black")}/><circle cy="-5" r="34" fill={paint("chrome")}/><circle cy="-8" r="31" fill={paint("face")} stroke="#fff" strokeWidth="2"/>
        <path d="M-6 -18V3L11 -8Z"/><text y="54" textAnchor="middle">START / STOP</text>
        <circle cx="-32" cy="-53" r="7" fill="#3e3733"/><circle cx="-32" cy="-53" r="5" className={s.led}/>
        <g transform="translate(-8 17) scale(.89)">
        <rect x="59" y="13" width="80" height="26" rx="5" fill="#23242a"/>
        <rect x="61" y="11" width="36" height="24" rx="3" fill={paint("front")}/><rect x="101" y="11" width="36" height="24" rx="3" fill={paint("front")}/>
        <path d="M68 18h21" stroke="#ff5927" strokeWidth="4"/><text x="67" y="54">33 ⅓</text><text x="113" y="54">45</text>
        </g>
      </g>
      <g transform="translate(753 386)">
        <rect x="-25" y="-126" width="50" height="252" rx="7" fill="#9a9a9b" stroke="#f6f6f5" strokeWidth="2"/>
        <rect x="-5" y="-113" width="10" height="226" rx="5" fill="#161619"/>
        {Array.from({length: 41}, (_,i) => <path key={i} d={`M-34 ${i*5.3-106}h${i%5 ? 5 : 12}`} stroke="#393941" strokeWidth="1.6"/>)}
        <rect x="-26" y="-12" width="52" height="35" rx="6" fill={paint("black")}/><path d="M-26 3h52" stroke="#f6f6f6" strokeWidth="3"/>
      </g>
      <text x="692" y="548" textAnchor="end" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="38" letterSpacing="-2.5" fill="#24252a">wavy studio</text>
      <text x="692" y="567" textAnchor="end" fontFamily="monospace" fontSize="11" letterSpacing="1" fill="#424349">DIRECT DRIVE  /  WS–01</text>
      <g transform="translate(687 134)">
        <circle r="81" cy="8" fill="#111" opacity=".36" filter={paint("soft")}/>
        <circle r="79" fill={paint("black")} stroke={paint("chrome")} strokeWidth="6"/>
        <circle r="66" fill="none" stroke="#bbb" strokeWidth="5" strokeDasharray="1 6"/>
        <circle r="56" fill={paint("chrome")} stroke="#101014" strokeWidth="5"/><circle r="48" fill="#25252b"/>
        <rect x="-28" y="186" width="56" height="23" rx="8" fill={paint("black")}/>
        <g ref={arm} className={s.arm}>
          <use href={ref("pickup")} className={s.shadow} filter={paint("soft")} opacity=".55"/>
          <use href={ref("pickup")} className={s.needle}/>
        </g>
        <circle r="35" fill={paint("chrome")} stroke="#0c0c10" strokeWidth="3"/><circle r="27" fill={paint("black")}/>
        <circle r="18" fill={paint("face")} stroke="#63676d" strokeWidth="3"/><use href={ref("bolt")}/>
      </g>
    </g>
  </svg>;
});
