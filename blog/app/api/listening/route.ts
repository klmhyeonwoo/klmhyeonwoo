import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/auth";
import { saveListening } from "@/lib/github";
import { parseListening } from "@/lib/listening";

export async function PUT(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: "로그인이 필요해요." }, { status: 401 });
  const settings = parseListening(await request.json().catch(() => null));
  if (!settings) return Response.json({ error: "곡 정보와 주소를 확인해 주세요." }, { status: 400 });
  if (process.env.NODE_ENV === "development" && !process.env.GITHUB_TOKEN) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile("content/listening.json", JSON.stringify(settings, null, 2) + "\n");
    return Response.json({ ok: true, local: true });
  }
  if (!process.env.GITHUB_OWNER || !process.env.GITHUB_REPO || !process.env.GITHUB_TOKEN) {
    return Response.json({ error: "GitHub 연결 전에는 미리 듣기만 가능해요." }, { status: 503 });
  }
  try {
    await saveListening(settings);
    revalidatePath("/listening");
    revalidatePath("/");
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "저장하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
