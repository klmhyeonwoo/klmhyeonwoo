import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { transformSync } from "esbuild";
import { JSDOM } from "jsdom";
import { compileMDX } from "next-mdx-remote/rsc";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import remarkGfm from "remark-gfm";

function load(file) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { code } = transformSync(source, { loader: "tsx", format: "cjs", jsx: "automatic" });
  const mod = { exports: {} };
  new Function("module", "require", code)(mod, createRequire(import.meta.url));
  return mod.exports;
}
const { rehypeHeadingIds } = load("../lib/table-of-contents.ts");
const { ArticleTableOfContents } = load("../components/article-table-of-contents.tsx");

async function article(source) {
  const items = [];
  const { content } = await compileMDX({ source, options: {
    parseFrontmatter: true, mdxOptions: { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeHeadingIds(items)] },
  } });
  const html = renderToStaticMarkup(content);
  const headings = JSDOM.fragment(html).querySelectorAll("h1, h2, h3");
  assert.deepEqual(items, Array.from(headings, h => ({ id: h.id, level: Number(h.localName[1]), title: h.textContent })));
  return { items, html };
}

test("body only: nested, aligned and setext headings stay aligned across code fences", async () => {
  const { items } = await article(`---\ntitle: 문서 제목\n---\n<div data-text-align="center">\n\n# **첫** [제목](./link)\n\n</div>\n\n~~~md\n## 제외\n~~~\n\n> ## 인용\n\n\`\`\`\n# 제외\n\`\`\`\n\n### \`a_b\` &amp; &#123;값&#125;\n\n정리\n---\n\n#### 제외`);
  assert.deepEqual(items.map(i => [i.level, i.title]), [[1, "첫 제목"], [2, "인용"], [3, "a_b & {값}"], [2, "정리"]]);
});

test("legacy H2/H3 fragments take priority over new H1s, including entities and suffix collisions", async () => {
  const { items } = await article("# 한글\n## 한글\n### 한글\n## 한글-2\n# 한글\n## A &amp; B\n# !!!\n# ???");
  assert.deepEqual(items.map(i => i.id), ["한글-3", "한글", "한글-2", "한글-2-2", "한글-4", "a-amp-b", "section", "section-2"]);
});

test("nested links open folded headings and scroll to the exact Korean ID, even on repeat clicks", async t => {
  const { items, html } = await article("# 시작\n## 중간\n<details>\n\n### 중간\n\n</details>\n\n# 끝");
  const { window } = new JSDOM(`<div id="toc"></div>${html}`, { url: "https://example.org/post" });
  const { document } = window;
  Object.assign(globalThis, { window, document, getComputedStyle: window.getComputedStyle, IS_REACT_ACT_ENVIRONMENT: true });
  let frame;
  window.requestAnimationFrame = callback => { frame = callback; return 1; };
  window.cancelAnimationFrame = () => {};
  const target = document.querySelector("h3");
  const details = document.querySelector("details");
  target.getClientRects = () => details.open ? [{}] : [];
  target.getBoundingClientRect = () => ({ top: details.open ? 240 : 0 });
  const previous = document.querySelector("h2");
  previous.getClientRects = () => [{}];
  previous.getBoundingClientRect = () => ({ top: -50 });
  const root = createRoot(document.getElementById("toc"));
  t.after(() => {
    act(() => root.unmount());
    window.close();
    for (const key of ["window", "document", "getComputedStyle", "IS_REACT_ACT_ENVIRONMENT"]) delete globalThis[key];
  });
  act(() => root.render(createElement(ArticleTableOfContents, { items })));
  assert.equal(document.querySelectorAll("nav > ol > li").length, 2);
  const link = document.querySelector("li.level-1 > ol > li.level-2 > ol > li.level-3 > a");
  assert.equal(document.querySelector("nav [aria-current]").textContent, previous.textContent);
  assert.equal(decodeURIComponent(link.hash), `#${target.id}`);
  const scroll = t.mock.fn();
  target.scrollIntoView = scroll;
  act(() => link.click());
  act(() => link.click());
  act(() => {
    window.dispatchEvent(new window.Event("scroll"));
    frame();
  });
  assert.equal(details.open, true);
  assert.equal(scroll.mock.callCount(), 2);
  assert.equal(window.location.hash, link.hash);
  assert.equal(window.history.length, 2);
  assert.equal(link.getAttribute("aria-current"), "location");
});
