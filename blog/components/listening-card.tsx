"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useSyncExternalStore } from "react";
import data from "@/content/listening.json";
import { kstDay, parseListening, periods, pickIndex, type ListeningSettings } from "@/lib/listening";
import s from "./listening.module.css";

export const published = parseListening(data);
function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 15_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function usePick(settings: ListeningSettings) {
  const day = useSyncExternalStore(subscribe, () => kstDay(Date.now()), () => null);
  return day === null ? null : pickIndex(settings, day);
}

function Recommendation({ settings }: { settings: ListeningSettings }) {
  const index = usePick(settings);
  const track = index === null ? null : settings.tracks[index];
  return <Link href="/listening" className={s.card}>
    <span className={s.mini} aria-hidden="true"><span className={s.disc} /></span>
    <span className={s.details}>
      <span className={s.kicker}>{periods[settings.cycle]}의 음감회 {track?.sample && "· 샘플"}</span>
      <strong>{track?.title ?? "음악 들으러 가기"}</strong>
      <small>{track?.artist || "wavy studio"}</small>
    </span>
    <ArrowUpRight size={17} aria-hidden="true" />
  </Link>;
}

export function ListeningCard() {
  return published && <Recommendation settings={published} />;
}
