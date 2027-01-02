"use client";

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/react";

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
