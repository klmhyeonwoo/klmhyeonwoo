"use client";

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { ArrowDown, ArrowUp, CodeXml, Copy, Heading1, Heading2, Image, Plus, Video } from "lucide-react";

// Preserve a list item's nested contents, rather than copying the entire list.
function duplicate(editor: Editor) {
  const { $from, $to } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (depth > 1 && !["listItem", "taskItem"].includes(node.type.name) && $from.node(depth - 1).type.name !== "detailsContent") continue;
    if ($to.pos > $from.end(depth)) return false;
    const pos = $from.before(depth);
    if (!editor.commands.duplicateBlock({ pos, size: node.nodeSize })) return false;
    editor.commands.setTextSelection($from.pos + node.nodeSize);
    editor.commands.scrollIntoView();
    return true;
  }
  return false;
}

export function openInsert(editor: Editor, after?: number) {
  const { $from } = editor.state.selection;
  const pos = after ?? ($from.depth ? $from.after(1) : $from.pos);
  if (after !== undefined || $from.depth !== 1 || $from.parent.type.name !== "paragraph" || $from.parent.content.size) {
    if (!editor.chain().focus().insertContentAt(pos, { type: "paragraph" }).setTextSelection(pos + 1).run()) return;
  } else editor.commands.focus();
  editor.storage.slashCommand?.openAtCaret();
}

export const WritingKeys = Extension.create({
  name: "writingKeys",
  addKeyboardShortcuts() {
    return {
      "Mod-d": () => !this.editor.view.composing && duplicate(this.editor),
      "Mod-/": () => {
        if (this.editor.view.composing || this.editor.isActive("codeBlock")) return false;
        openInsert(this.editor);
        return true;
      },
    };
  },
});

const quick = [
  ["제목 1", Heading1, { type: "heading", attrs: { level: 1 } }],
  ["제목 2", Heading2, { type: "heading", attrs: { level: 2 } }],
  ["이미지", Image, { type: "image", attrs: { src: "" } }],
  ["동영상 또는 GIF", Video, { type: "video", attrs: { src: "" } }],
  ["코드", CodeXml, { type: "codeBlock" }],
] as const;

export function QuickBlocks({ editor }: { editor: Editor }) {
  const empty = useEditorState({ editor, selector: ({ editor }) => editor.state.doc.childCount === 1 && editor.state.doc.firstChild?.type.name === "paragraph" && !editor.state.doc.firstChild.content.size });
  return <div className="writing-quick" data-empty={empty} data-slash-ui role="group" aria-label="빠른 블록 도구" onMouseDown={event => event.preventDefault()}>
    <button type="button" aria-label="블록 추가" title="블록 추가 (⌘/ 또는 Ctrl+/)" onClick={() => openInsert(editor)}><Plus size={17}/><span>블록 추가</span></button>
    {empty ? quick.map(([label, Icon, node]) => <button key={label} type="button" title={label} aria-label={label} onClick={() => {
      if (!editor.isEmpty) return;
      editor.chain().focus().insertContentAt({ from: 0, to: editor.state.doc.content.size }, node).run();
    }}><Icon size={16}/><span>{label}</span></button>) : <>
      <button type="button" aria-label="현재 블록 복제" onClick={() => { duplicate(editor); editor.commands.focus(); }}><Copy size={16}/>복제</button>
      <button type="button" aria-label="현재 블록 위로 이동" onClick={() => editor.chain().focus().moveBlockUp().run()}><ArrowUp size={16}/></button>
      <button type="button" aria-label="현재 블록 아래로 이동" onClick={() => editor.chain().focus().moveBlockDown().run()}><ArrowDown size={16}/></button>
    </>}
  </div>;
}
