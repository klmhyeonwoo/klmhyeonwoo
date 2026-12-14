import { useState, type KeyboardEvent } from "react";
import { Popover } from "@base-ui/react/popover";
import { BookOpen, Check, ChevronDown, Plus, Search, Tag, X } from "lucide-react";
import { DeleteAction, WritingPopup } from "./writing-controls";

export type SelectOption = { id: string; name: string };

type Props = {
  label: string;
  value: string;
  options: SelectOption[];
  placeholder: string;
  allowEmpty?: boolean;
  onValueChange: (value: string) => void;
  onCreate: (name: string) => Promise<SelectOption | null>;
  onDelete: (id: string) => Promise<boolean>;
};

export function NotionSelect({ label, value, options, placeholder, allowEmpty = false, onValueChange, onCreate, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = options.find((item) => item.id === value);
  const name = query.trim();
  const search = name.toLocaleLowerCase();
  const matches = options.filter((item) => item.name.toLocaleLowerCase().includes(search));
  const exact = matches.find((item) => item.name.toLocaleLowerCase() === search);
  const canCreate = !!name && !exact;
  const Icon = allowEmpty ? BookOpen : Tag;

  function choose(id: string) {
    onValueChange(id);
    setOpen(false);
  }

  async function create() {
    if (busy || !canCreate) return;
    setBusy(true);
    try {
      const created = await onCreate(name);
      if (created) choose(created.id);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      if (await onDelete(id) && value === id) {
        onValueChange(allowEmpty ? "" : options.find((item) => item.id !== id)?.id ?? "");
      }
    } finally {
      setBusy(false);
    }
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (busy || event.nativeEvent.isComposing || !event.currentTarget.contains(event.target as Node)) return;
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (exact) choose(exact.id);
      else if (canCreate) void create();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input, .writing-choice"));
    const current = controls.indexOf(event.target as HTMLElement);
    const next = current + (event.key === "ArrowDown" ? 1 : -1);
    controls[(next + controls.length) % controls.length]?.focus();
  }

  return <div className="writing-property" data-series={allowEmpty}>
    <span><Icon size={16} aria-hidden />{label}</span>
    <div className="writing-selection">
      <Popover.Root open={open} onOpenChange={(next) => { if (next) setQuery(""); setOpen(next); }}>
        <Popover.Trigger className="writing-select" aria-label={`${label}: ${selected?.name ?? placeholder}`}>
          {selected ? <span className="writing-chip">{selected.name}</span> : <span>{placeholder}</span>}
          <ChevronDown size={14} aria-hidden />
        </Popover.Trigger>
        <WritingPopup label={label}>
          <div className="writing-picker" data-series={allowEmpty} onKeyDown={navigate} aria-busy={busy}>
            <label className="writing-input"><Search size={15} aria-hidden />
              <input value={query} readOnly={busy} onChange={(event) => setQuery(event.target.value)}
                placeholder="검색 또는 새로 만들기" aria-label={`${label} 검색 또는 생성`} autoComplete="off" />
            </label>
            <div className="writing-options">
              {allowEmpty && !search && <button className="writing-choice" type="button" disabled={busy} aria-pressed={!value} onClick={() => choose("")}>
                선택 안 함{!value && <Check size={15} aria-hidden />}
              </button>}
              {matches.map((item) => <div className="writing-item" key={item.id}>
                <button className="writing-choice" type="button" disabled={busy} aria-pressed={item.id === value} onClick={() => choose(item.id)}>
                  <span className="writing-chip">{item.name}</span>{item.id === value && <Check size={15} aria-hidden />}
                </button>
                <DeleteAction name={item.name} description={`연결된 글은 ${allowEmpty ? "시리즈 없음" : "미분류"}으로 표시됩니다.`}
                  disabled={busy} onDelete={() => void remove(item.id)} />
              </div>)}
              {canCreate && <button type="button" className="writing-choice writing-create" onClick={() => void create()} disabled={busy}>
                <Plus size={16} aria-hidden /><span>{name}</span> 만들기
              </button>}
            </div>
            {busy && <div className="writing-saving" role="status">저장 중…</div>}
          </div>
        </WritingPopup>
      </Popover.Root>
      {selected && allowEmpty && <button className="writing-action" type="button" aria-label="시리즈 선택 해제" disabled={busy} onClick={() => choose("")}><X size={14} aria-hidden /></button>}
    </div>
  </div>;
}
