"use client";

import { useEffect, useState, type MouseEvent } from "react";
import type { TableOfContentsItem } from "@/lib/table-of-contents";

type Section = TableOfContentsItem & { children: Section[] };

function outline(items: TableOfContentsItem[]) {
  const roots: Section[] = [];
  const parents: Section[] = [];
  for (const item of items) {
    while (parents.length && parents.at(-1)!.level >= item.level) parents.pop();
    const section: Section = { ...item, children: [] };
    (parents.at(-1)?.children ?? roots).push(section);
    parents.push(section);
  }
  return roots;
}

export function ArticleTableOfContents({ items }: { items: TableOfContentsItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");

  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((heading): heading is HTMLElement => heading !== null);
    if (headings.length === 0) return;

    let frame = 0;
    const updateActiveHeading = () => {
      frame = 0;
      const offset = (parseFloat(getComputedStyle(headings[0]).scrollMarginTop) || 32) + 2;
      // Closed details have no layout box; their zero top isn't a scroll position.
      const visible = headings.filter((heading) => heading.getClientRects().length > 0);
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const target = atEnd && visible.find((heading) => `#${encodeURIComponent(heading.id)}` === window.location.hash && heading.getBoundingClientRect().top >= 0);
      const current = target || visible.filter((heading) => heading.getBoundingClientRect().top <= offset).at(-1) || visible[0];
      if (current) setActiveId(current.id);
    };
    const requestUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateActiveHeading);
    };

    updateActiveHeading();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
    };
  }, [items]);

  function navigate(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const heading = document.getElementById(id);
    if (!heading) return;
    event.preventDefault();
    for (let parent = heading.closest("details"); parent; parent = parent.parentElement?.closest("details") ?? null) {
      parent.open = true;
    }
    const hash = event.currentTarget.hash;
    if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    heading.scrollIntoView({ block: "start" });
    setActiveId(id);
  }

  function renderSections(sections: Section[]) {
    return <ol>
      {sections.map(({ id, level, title, children }) => <li className={`level-${level}`} key={id}>
        <a aria-current={activeId === id ? "location" : undefined} href={`#${encodeURIComponent(id)}`} onClick={(event) => navigate(event, id)}>{title}</a>
        {children.length > 0 && renderSections(children)}
      </li>)}
    </ol>;
  }

  return <nav aria-label="본문 목차" className="article-toc">
    <p>목차</p>
    {renderSections(outline(items))}
  </nav>;
}
