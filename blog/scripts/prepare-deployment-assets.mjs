import { lstat, readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Preserve the GitHub originals, but omit these unused legacy fonts from builds.
export const legacyFonts = ["bold", "medium", "light", "hairline", "semibold"]
  .map((weight) => `fonts/arita-buri-${weight}.ttf`);

async function sizeOf(target) {
  let info;
  try { info = await lstat(target); }
  catch (error) { if (error.code === "ENOENT") return { files: 0, bytes: 0 }; throw error; }
  // Never follow a symlink outside the build checkout.
  if (info.isSymbolicLink()) return { files: 1, bytes: 0 };
  if (!info.isDirectory()) return { files: 1, bytes: info.size };
  const children = await Promise.all((await readdir(target)).map((name) => sizeOf(join(target, name))));
  return children.reduce((total, item) => ({ files: total.files + item.files, bytes: total.bytes + item.bytes }), { files: 0, bytes: 0 });
}

/** Vercel builds use an ephemeral checkout. Local dev/builds stay untouched. */
export async function prepareDeploymentAssets({
  publicDirectory = fileURLToPath(new URL("../public/", import.meta.url)),
  isVercel = process.env.VERCEL === "1",
} = {}) {
  if (!isVercel) return { skipped: true, files: 0, bytes: 0 };
  let files = 0;
  let bytes = 0;
  // Media are already served from absolute raw.githubusercontent.com URLs.
  // Upload APIs write to GitHub's content branch, not the function filesystem.
  for (const relative of ["uploads", ...legacyFonts]) {
    const target = join(publicDirectory, relative);
    const size = await sizeOf(target);
    await rm(target, { recursive: true, force: true });
    files += size.files;
    bytes += size.bytes;
  }
  return { skipped: false, files, bytes };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = await prepareDeploymentAssets();
  console.log(result.skipped
    ? "[deployment-assets] Local build: keeping original assets."
    : `[deployment-assets] Omitted ${result.files} GitHub-hosted/unused files (${(result.bytes / 1_000_000).toFixed(2)} MB) from this Vercel checkout.`);
}
