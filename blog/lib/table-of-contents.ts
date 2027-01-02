export type TableOfContentsItem = {
  id: string;
  level: 1 | 2 | 3;
  title: string;
};

type HeadingNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HeadingNode[];
  position?: { start: { column: number; offset: number }; end: { offset: number } };
};

function headingText(node: HeadingNode): string {
  if (node.type === "text") return node.value ?? "";
  if (node.tagName === "br") return " ";
  return node.children?.map(headingText).join("") ?? "";
}

function headingId(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9가-힣\s-]/g, "").trim().replace(/\s+/g, "-") || "section";
}

// Old links used the original Markdown (including entities), not the rendered text.
function legacyId(node: HeadingNode, source: string) {
  const position = node.position;
  if (!position || position.start.column !== 1) return;
  const raw = source.slice(position.start.offset, position.end.offset);
  const match = /^(#{2,3})\s+(.+?)(?:\s+#+)?\s*$/.exec(raw);
  const title = match?.[2]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[~*_]/g, "")
    .trim();
  return title ? headingId(title) : undefined;
}

// Collect and label the same nodes. A second Markdown scan can drift from MDX
// on fenced code, nested headings, setext headings, or empty lines.
export function rehypeHeadingIds(items: TableOfContentsItem[]) {
  return () => (tree: unknown, file: unknown) => {
    const source = String(file);
    const headings: { node: HeadingNode; item: TableOfContentsItem; legacy?: string }[] = [];
    const visit = (node: HeadingNode) => {
      const tag = node.tagName;
      if (node.type === "element" && (tag === "h1" || tag === "h2" || tag === "h3")) {
        const title = headingText(node).trim();
        if (!title) return;
        const level = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
        headings.push({ node, item: { id: "", level, title }, legacy: legacyId(node, source) });
        return;
      }
      node.children?.forEach(visit);
    };
    visit(tree as HeadingNode);

    // Reserve previous H2/H3 fragments before adding H1s, regardless of order.
    // Track full IDs too: a literal "제목-2" can collide with a duplicate "제목".
    const used = new Set<string>();
    const counts = new Map<string, number>();
    for (const { node, item, legacy } of [...headings].sort((a, b) => Number(!!b.legacy) - Number(!!a.legacy))) {
      const base = legacy ?? headingId(item.title.normalize("NFC"));
      let count = counts.get(base) ?? 0;
      let id: string;
      do {
        count += 1;
        id = count === 1 ? base : `${base}-${count}`;
      } while (used.has(id));
      counts.set(base, count);
      used.add(id);
      node.properties = { ...node.properties, id };
      item.id = id;
    }
    items.push(...headings.map(({ item }) => item));
  };
}
