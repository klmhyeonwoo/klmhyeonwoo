"use client";

import { useCallback, useLayoutEffect, useEffect, useRef, useState, type ReactNode, type ReactElement } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { openInsert } from "./writing-blocks";
import { Plus, FileText, Video, Heading4, GripVertical, Copy, Trash2, ArrowUp, ArrowDown, ArrowLeft, ArrowRightLeft, GalleryHorizontalEnd, Workflow, Check } from "lucide-react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { toBlockTarget, type BlockTarget } from "@slash-editor/core";
import { linkFormatEvent } from "./slash-link-blocks";
import { Type, Heading1, Heading2, Heading3, List, ListOrdered, ListChecks, Quote, Code, Image, Table, Columns, ChevronRight, MessageSquare, Minus, Link, SquareDashed, type LucideIcon } from "lucide-react";
import { useSlashMenu, useBlockDrag, useBlockMenu, useBlockTypes, useBubbleToolbar, useLinkEditor, useEmoji, useMention, useActiveItemScroll, type VirtualAnchor } from "@slash-editor/react";

const labels: Record<string, string> = { paragraph: "텍스트", "heading-1": "제목 1", "heading-2": "제목 2", "heading-3": "제목 3", "heading-4": "제목 4", "bullet-list": "기호 목록", "ordered-list": "번호 목록", "task-list": "할 일", blockquote: "인용", quote: "인용", callout: "콜아웃", "code-block": "코드", image: "이미지", table: "표", columns: "열 나누기", toggle: "토글", "horizontal-rule": "구분선", bold: "굵게", italic: "기울임", strike: "취소선", underline: "밑줄", code: "코드", link: "링크", duplicate: "복제", delete: "삭제", copy: "복사", "paste-below": "아래에 붙여넣기", "move-up": "위로 이동", "move-down": "아래로 이동" };
const extraLabels: Record<string, string> = { "toggle-heading-1": "토글 제목 1", "toggle-heading-2": "토글 제목 2", "toggle-heading-3": "토글 제목 3", mermaid: "다이어그램", file: "파일", video: "동영상 또는 GIF", embed: "임베드", emoji: "이모지" };
export const slashLabel = (id: string, fallback: string) => labels[id] ?? extraLabels[id] ?? fallback;

const icons: Record<string, LucideIcon> = { workflow: Workflow, text: Type, "heading-1": Heading1, "heading-2": Heading2, "heading-3": Heading3, "heading-4": Heading4, video: Video, file: FileText, list: List, "list-ordered": ListOrdered, "list-checks": ListChecks, quote: Quote, code: Code, image: Image, table: Table, columns: Columns, "chevron-right": ChevronRight, "message-square": MessageSquare, minus: Minus, link: Link };
const groupLabels: Record<string, string> = { "Basic blocks": "기본 블록", Media: "미디어", "Advanced blocks": "고급 블록", Structure: "구조", Inline: "인라인" };

function HandleTip({ children, label, disabled }: { children: ReactElement; label: string; disabled: boolean }) {
  return <Tooltip.Root><Tooltip.Trigger render={children} delay={350} disabled={disabled}/><Tooltip.Portal><Tooltip.Positioner side="top" sideOffset={8} className="slash-handle-tooltip-positioner"><Tooltip.Popup className="slash-handle-tooltip">{label}<Tooltip.Arrow className="slash-handle-tooltip-arrow"><svg width="12" height="6" viewBox="0 0 12 6" aria-hidden="true"><path d="M0 0h12L6 6Z"/></svg></Tooltip.Arrow></Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>;
}

function Floating({ anchor, children, className = "", gutter = false }: { anchor: VirtualAnchor; children: ReactNode; className?: string; gutter?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: -9999, top: -9999 });
  useLayoutEffect(() => {
    const sync = () => {
      const rect = anchor.getBoundingClientRect();
      const width = ref.current?.offsetWidth ?? 260;
      const height = ref.current?.offsetHeight ?? 0;
      const compact = className === "compact-grip";
      const actions = className === "block-popover";
      const beside = actions && rect.left >= width + 78;
      const above = rect.top - height - 6;
      const below = rect.bottom + 6;
      const fitAbove = below + height > window.innerHeight - 6 && above >= 6;
      const top = gutter || compact ? rect.top + (rect.height - height) / 2 : className === "slash-drop" ? rect.top
        : beside ? Math.max(6, Math.min(rect.top - 6, window.innerHeight - height - 6))
        : Math.max(6, Math.min(fitAbove ? above : below, window.innerHeight - height - 6));
      const left = compact ? Math.min(rect.right + 2, window.innerWidth - width - 3)
        : gutter ? rect.left - width : beside ? rect.left - width - 70
        : actions && rect.left < 64 ? window.innerWidth - width - 12 : rect.left;
      setPosition({ left: Math.max(3, Math.min(left, window.innerWidth - width - 3)), top });
    };
    sync();
    const observer = new ResizeObserver(sync);
    if (ref.current) observer.observe(ref.current);
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => { observer.disconnect(); window.removeEventListener("scroll", sync, true); window.removeEventListener("resize", sync); };
  }, [anchor, gutter, className]);
  return createPortal(<div ref={ref} data-slash-ui className={`slash-floating ${className}`} style={{ position: "fixed", ...position }}>{children}</div>, document.body);
}

export function SlashEditorTools({ editor }: { editor: Editor }) {
  const slash = useSlashMenu(editor);
  const drag = useBlockDrag(editor);
  const menu = useBlockMenu(editor);
  const [manual, setManual] = useState<BlockTarget | null>(null);
  const active = useCompactTarget(editor);
  const target = manual ?? menu.target;
  const closeMenu = useCallback(() => { setManual(null); menu.close(); }, [menu.close]);
  const anchor = target ? { getBoundingClientRect: () => target.getClientRect() ?? new DOMRect() } : null;
  const bubble = useBubbleToolbar(editor);
  const link = useLinkEditor(editor);
  const emoji = useEmoji(editor);
  const mention = useMention(editor);
  const emojiListRef = useActiveItemScroll(emoji.activeItem?.name);
  const mentionListRef = useActiveItemScroll(mention.activeItem?.id);
  const listRef = useRef<HTMLDivElement>(null);
  const hoveredIndex = useRef<number | null>(null);

  // Our rows have individual wrappers, not the grouped DOM expected by
  // useActiveItemScroll. Only keyboard navigation should move this scroller.
  useLayoutEffect(() => {
    const list = listRef.current;
    const scroller = list?.parentElement;
    const fromPointer = hoveredIndex.current === slash.activeIndex;
    hoveredIndex.current = null;
    if (!list || !scroller || fromPointer) return;
    if (slash.activeIndex <= 0) {
      scroller.scrollTop = 0;
      return;
    }
    const row = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row) return;
    const bounds = scroller.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    const top = bounds.top + scroller.clientTop + 6;
    const bottom = bounds.top + scroller.clientTop + scroller.clientHeight - 6;
    if (item.top < top) scroller.scrollTop += item.top - top;
    else if (item.bottom > bottom) scroller.scrollTop += item.bottom - bottom;
  }, [slash.open, slash.activeIndex, slash.query]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if ((event.target as HTMLElement)?.closest?.("[data-slash-ui]")) return;
      closeMenu(); link.close(); slash.close(); emoji.close(); mention.close();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { closeMenu(); link.close(); slash.close(); emoji.close(); mention.close(); } };
    editor.on("update", closeMenu);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { editor.off("update", closeMenu); document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [editor, closeMenu, link.close, slash.close, emoji.close, mention.close]);

  return <>
    {emoji.open && emoji.anchor && <Floating anchor={emoji.anchor} className="slash-menu"><div ref={emojiListRef} role="listbox" aria-label="이모지 선택">{!emoji.items.length && <p>일치하는 이모지가 없습니다.</p>}{emoji.items.map((item, index) => <button type="button" key={item.name} role="option" data-value={item.name} aria-selected={index === emoji.activeIndex} onMouseDown={e => e.preventDefault()} onMouseEnter={() => emoji.setActiveIndex(index)} onClick={() => emoji.select(index)}><span>{item.emoji || "◻"}</span><span>{item.shortcodes[0] || item.name}</span></button>)}</div></Floating>}
    {mention.open && mention.anchor && <Floating anchor={mention.anchor} className="slash-menu"><div ref={mentionListRef} role="listbox" aria-label="게시글 멘션">{!mention.items.length && <p>{mention.loading ? "검색 중…" : "일치하는 게시글이 없습니다."}</p>}{mention.items.map((item, index) => <button type="button" key={item.id} role="option" data-value={item.id} aria-selected={index === mention.activeIndex} onMouseDown={e => e.preventDefault()} onMouseEnter={() => mention.setActiveIndex(index)} onClick={() => mention.select(index)}>{item.label}</button>)}</div></Floating>}
    {slash.open && slash.anchor && <Floating anchor={slash.anchor} className="slash-menu"><div role="listbox" aria-label="블록 선택" ref={listRef}>
      {!slash.items.length && <p>일치하는 블록이 없습니다.</p>}
      {slash.items.map((item, index) => {
        const Icon = icons[item.icon ?? ""] ?? SquareDashed;
        return <div key={item.id} role="presentation">
          {(index === 0 || slash.items[index - 1].group !== item.group) && <div className="slash-group-label">{groupLabels[item.group] ?? item.group}</div>}
          <button type="button" role="option" title={item.description} aria-selected={slash.activeIndex === index} data-value={item.id} onMouseDown={event => event.preventDefault()} onMouseMove={() => {
            if (index === slash.activeIndex) return;
            hoveredIndex.current = index;
            slash.setActiveIndex(index);
          }} onClick={() => slash.select(index)}><Icon aria-hidden="true" size={16}/><span>{slashLabel(item.id, item.title)}</span>{item.shortcut && <kbd>{item.shortcut}</kbd>}</button>
        </div>;
      })}
    </div></Floating>}
    {(anchor ?? drag.hoverAnchor) && editor.isEditable && <Floating anchor={(anchor ?? drag.hoverAnchor)!} gutter className="slash-gutter">
      <Tooltip.Provider>
        <HandleTip label="아래에 블록 추가" disabled={!!drag.dragging || !!target}>
          <button type="button" aria-label="아래에 블록 추가" onMouseDown={e => e.preventDefault()} onClick={() => {
            const block = target ?? drag.hovered;
            if (block) { closeMenu(); openInsert(editor, block.pos + block.size); }
          }}><Plus size={17} aria-hidden="true"/></button>
        </HandleTip>
        <HandleTip label="드래그하여 이동, 클릭하여 메뉴 열기" disabled={!!drag.dragging || !!target}>
          <button type="button" aria-label="블록 이동 및 메뉴" aria-haspopup="dialog" aria-expanded={!!target} className="slash-grip"
            onPointerDown={e => { if (target) closeMenu(); else menu.handleProps.onPointerDown(e); }}
            onClick={e => { if (e.detail === 0) setManual(target ? null : drag.hovered); }}>
            <GripVertical size={17} aria-hidden="true"/>
          </button>
        </HandleTip>
      </Tooltip.Provider>
    </Floating>}
    {editor.isEditable && (active || manual) && !slash.open && !bubble.open && !link.open && !emoji.open && !mention.open &&
      <Floating className="compact-grip" anchor={{ getBoundingClientRect: () => (manual ?? active)?.getClientRect() ?? new DOMRect() }}>
        <button type="button" aria-label="현재 블록 메뉴" aria-haspopup="dialog" aria-expanded={!!target} onMouseDown={e => e.preventDefault()}
          onClick={() => target ? closeMenu() : setManual(active)}><GripVertical size={18}/></button>
      </Floating>}
    {drag.dropAnchor && <Floating anchor={drag.dropAnchor} className="slash-drop"><div style={{ width: drag.dropAnchor.getBoundingClientRect().width }} /></Floating>}
    {target && anchor && <Floating anchor={anchor} className="block-popover">
      <BlockActions editor={editor} target={target} close={closeMenu}/>
    </Floating>}
    {bubble.open && bubble.anchor && !link.open && <Floating anchor={bubble.anchor} className="slash-bubble"><div role="toolbar" aria-label="텍스트 서식">{bubble.items.map(item => <button type="button" key={item.id} aria-pressed={item.isActive(editor)} onMouseDown={e => e.preventDefault()} onClick={() => item.run(editor)}>{slashLabel(item.id, item.label)}</button>)}{([["left", "왼쪽"], ["center", "가운데"], ["right", "오른쪽"]] as const).map(([textAlign, label]) => <button type="button" key={textAlign} aria-label={`${label} 정렬`} aria-pressed={editor.isActive("paragraph", { textAlign }) || editor.isActive("heading", { textAlign })} onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().updateAttributes("paragraph", { textAlign }).updateAttributes("heading", { textAlign }).run()}>{label}</button>)}</div></Floating>}
    {link.open && link.anchor && <Floating anchor={link.anchor} className="slash-link-form"><form onSubmit={e => { e.preventDefault(); if (/^(https?:\/\/|\/|#|mailto:)/i.test(link.href.trim())) { link.confirm(); editor.view.dom.dispatchEvent(new Event(linkFormatEvent)); } }}><label>링크 주소<input autoFocus type="text" value={link.href} onChange={e => link.setHref(e.target.value)} placeholder="https://" /></label><button type="submit">적용</button><button type="button" onClick={link.remove}>링크 해제</button><button type="button" onClick={link.close}>닫기</button></form></Floating>}
  </>;
}
// Touch screens have no hover. Anchor a single handle to the focused block.
function useCompactTarget(editor: Editor) {
  const [active, setActive] = useState<BlockTarget | null>(null);
  useEffect(() => {
    const compact = matchMedia("(max-width: 979px), (pointer: coarse)");
    const sync = () => {
      if (!compact.matches || !editor.isFocused || editor.isDestroyed) { setActive(null); return; }
      const { $from, from } = editor.state.selection;
      let pos = $from.depth ? $from.before(1) : from;
      for (let d = $from.depth; d > 1; d--) {
        if (["listItem", "taskItem"].includes($from.node(d).type.name) || $from.node(d - 1).type.name === "detailsContent") {
          pos = $from.before(d); break;
        }
      }
      setActive(toBlockTarget(editor.view, pos));
    };
    sync();
    compact.addEventListener("change", sync);
    editor.on("focus", sync).on("blur", sync).on("selectionUpdate", sync).on("update", sync);
    return () => {
      compact.removeEventListener("change", sync);
      editor.off("focus", sync).off("blur", sync).off("selectionUpdate", sync).off("update", sync);
    };
  }, [editor]);
  return active;
}

const blockIds: Record<string, string> = {
  bulletList: "bullet-list", orderedList: "ordered-list", taskList: "task-list", taskItem: "task-list",
  codeBlock: "code-block", horizontalRule: "horizontal-rule", imageCarousel: "image-carousel",
};

function BlockActions({ editor, target, close }: { editor: Editor; target: BlockTarget; close: () => void }) {
  const types = useBlockTypes(editor);
  const [converting, setConverting] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    el.scrollTop = 0;
    el.querySelector<HTMLButtonElement>("[data-start]")?.focus({ preventScroll: true });
  }, [converting]);
  const { pos, size } = target;
  const { doc } = editor.state;
  if (pos + size > doc.content.size) return null;
  const node = doc.nodeAt(pos);
  if (!node || node.nodeSize !== size || node.type.name !== target.type) return null;
  const slot = doc.resolve(pos);
  const before = slot.nodeBefore, after = doc.resolve(pos + size).nodeAfter;
  const kind = node.type.name === "listItem" ? slot.parent.type.name : node.type.name;
  const id = kind === "heading" ? `heading-${node.attrs.level}` : kind === "details" ? (node.attrs.level ? `toggle-heading-${node.attrs.level}` : "toggle") : blockIds[kind] ?? kind;
  const current = types.items.find(t => t.id === id);
  const CurrentIcon = icons[current?.icon ?? id] ?? (kind === "imageCarousel" ? GalleryHorizontalEnd : SquareDashed);
  const label = slashLabel(id, kind === "imageCarousel" ? "이미지 캐러셀" : "블록");
  const key = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘D" : "Ctrl+D";
  const done = (fn: () => void) => { close(); fn(); editor.commands.focus(); };
  const move = (to: number) => done(() => editor.commands.moveBlock({ from: pos, size, to }));
  const canInsert = slot.parent.canReplaceWith(slot.index() + 1, slot.index() + 1, editor.schema.nodes.paragraph);
  const inColumn = node.type.name === "columns" && editor.isActive("column") && editor.state.selection.from > pos && editor.state.selection.to < pos + size;
  return <div className="block-actions" role="dialog" aria-label="블록 메뉴" ref={root} onKeyDown={e => {
    if (e.key === "Escape" || (e.key === "ArrowLeft" && converting)) {
      e.stopPropagation(); e.preventDefault();
      if (converting) setConverting(false); else { close(); editor.commands.focus(); }
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    }
  }} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node) && !(e.relatedTarget as Element).closest?.("[data-slash-ui]")) close(); }}>
    {converting ? <>
      <button type="button" className="block-back" data-start onClick={() => setConverting(false)}><ArrowLeft/>블록 전환</button>
      <div className="block-types">{types.items.filter(type => type.when?.(editor) ?? true).map(type => {
        const Icon = icons[type.icon ?? ""] ?? Type;
        return <button type="button" key={type.id} aria-pressed={id === type.id} onClick={() => done(() => { if (id !== type.id) types.convert(type, pos); })}>
          <Icon/>{slashLabel(type.id, type.title)}{id === type.id && <Check className="block-tail"/>}
        </button>;
      })}</div>
    </> : <>
      <div className="block-summary">
        <span><CurrentIcon/></span><strong>{label}</strong>
        <button type="button" aria-label="위로 이동" title="위로 이동" disabled={!before} onClick={() => before && move(pos - before.nodeSize)}><ArrowUp/></button>
        <button type="button" aria-label="아래로 이동" title="아래로 이동" disabled={!after} onClick={() => after && move(pos + size + after.nodeSize)}><ArrowDown/></button>
      </div>
      {current && <button type="button" data-start onClick={() => setConverting(true)} onKeyDown={e => { if (e.key === "ArrowRight") setConverting(true); }}><ArrowRightLeft/>블록 전환<ChevronRight className="block-tail"/></button>}
      {canInsert && <button type="button" data-start={!current || undefined} onClick={() => { close(); openInsert(editor, pos + size); }}><Plus/>아래에 블록 추가</button>}
      {canInsert && <button type="button" onClick={() => done(() => editor.chain().insertContentAt(pos + size, { type: "imageCarousel", content: [{ type: "image", attrs: { src: "" } }] }).run())}><GalleryHorizontalEnd/>이미지 캐러셀 추가</button>}
      {inColumn && <div className="block-alignment"><span>세로 정렬</span>{([['top','위'],['center','가운데'],['bottom','아래']] as const).map(([verticalAlign, text]) => <button type="button" key={verticalAlign} aria-pressed={editor.isActive("column", { verticalAlign })} onClick={() => done(() => editor.commands.updateAttributes("column", { verticalAlign }))}>{text}</button>)}</div>}
      <hr/>
      <button type="button" data-start={!current && !canInsert || undefined} onClick={() => done(() => editor.commands.duplicateBlock({ pos, size }))}><Copy/>복제<kbd className="block-tail" aria-hidden="true">{key}</kbd></button>
      <button type="button" className="block-delete" onClick={() => done(() => editor.commands.deleteBlock({ pos, size }))}><Trash2/>삭제</button>
    </>}
  </div>;
}
