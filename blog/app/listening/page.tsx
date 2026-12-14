import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { ListeningRoom } from "@/components/listening-room";

export const metadata: Metadata = {
  title: "음감회",
  description: "wavy studio에서 함께 듣는 음악과 플레이리스트입니다.",
  alternates: { canonical: "/listening" },
  openGraph: { title: "음감회", description: "wavy studio에서 함께 듣는 음악과 플레이리스트입니다.", url: "/listening" },
};

export default function ListeningPage() {
  return <><SiteHeader /><ListeningRoom /></>;
}
