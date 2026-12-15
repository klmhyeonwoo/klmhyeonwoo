import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { legacyFonts, prepareDeploymentAssets } from "./prepare-deployment-assets.mjs";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "blog-deployment-assets-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const publicDirectory = join(root, "public");
  await mkdir(join(publicDirectory, "uploads"), { recursive: true });
  await mkdir(join(publicDirectory, "fonts"), { recursive: true });
  for (const relative of ["uploads/example.gif", ...legacyFonts, "fonts/current.woff2", "favicon.svg"]) {
    await writeFile(join(publicDirectory, relative), "original");
  }
  return { root, publicDirectory };
}

test("local builds preserve every original file", async (t) => {
  const { publicDirectory } = await fixture(t);
  assert.deepEqual(await prepareDeploymentAssets({ publicDirectory, isVercel: false }), { skipped: true, files: 0, bytes: 0 });
  for (const relative of ["uploads/example.gif", ...legacyFonts, "fonts/current.woff2", "favicon.svg"]) {
    assert.equal(await readFile(join(publicDirectory, relative), "utf8"), "original");
  }
});

test("Vercel omits only uploaded media and the five unused font files", async (t) => {
  const { publicDirectory } = await fixture(t);
  assert.deepEqual(await prepareDeploymentAssets({ publicDirectory, isVercel: true }), { skipped: false, files: 6, bytes: 48 });
  for (const relative of ["uploads/example.gif", ...legacyFonts]) {
    await assert.rejects(readFile(join(publicDirectory, relative)), { code: "ENOENT" });
  }
  for (const relative of ["fonts/current.woff2", "favicon.svg"]) {
    assert.equal(await readFile(join(publicDirectory, relative), "utf8"), "original");
  }
});

test("repeated Vercel builds tolerate already omitted files", async (t) => {
  const { publicDirectory } = await fixture(t);
  await prepareDeploymentAssets({ publicDirectory, isVercel: true });
  assert.deepEqual(await prepareDeploymentAssets({ publicDirectory, isVercel: true }), { skipped: false, files: 0, bytes: 0 });
});

test("a symlink never removes files outside the public directory", async (t) => {
  const { root, publicDirectory } = await fixture(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  await writeFile(join(outside, "keep.gif"), "original");
  await rm(join(publicDirectory, "uploads"), { recursive: true });
  await symlink(outside, join(publicDirectory, "uploads"));
  await prepareDeploymentAssets({ publicDirectory, isVercel: true });
  assert.equal(await readFile(join(outside, "keep.gif"), "utf8"), "original");
});
