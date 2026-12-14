import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Popover } from "@base-ui/react/popover";
import { ImageOff, ImagePlus, Link2, Trash2, X } from "lucide-react";

export function WritingField({ label, placeholder, value, onValueChange, title = false }: {
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (next: string) => void;
  title?: boolean;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = field.current;
    if (!element || CSS.supports("field-sizing", "content")) return;
    // Older WebKit needs to remeasure on width and webfont changes as well as typing.
    const resize = () => {
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    };
    resize();
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === element.clientWidth) return;
      width = element.clientWidth;
      resize();
    });
    observer.observe(element);
    document.fonts.addEventListener("loadingdone", resize);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", resize);
    };
  }, [value]);

  return <textarea ref={field} className={title ? "writing-title" : "writing-intro"} rows={1}
    aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onValueChange(event.target.value)} />;
}

export function WritingPopup({ label, children, align = "start" }: {
  label: string;
  children: ReactNode;
  align?: "start" | "end";
}) {
  return <Popover.Portal>
    <Popover.Positioner className="writing-positioner" align={align} sideOffset={6} collisionPadding={12}>
      <Popover.Popup className="writing-popup" aria-label={label}>{children}</Popover.Popup>
    </Popover.Positioner>
  </Popover.Portal>;
}

function isImageUrl(url: string) {
  try {
    const parsed = new URL(url, "https://localhost/");
    return /^https?:$/.test(parsed.protocol) && (/^(https?:\/\/|\.?\.?\/)/i.test(url) || /\.\w+$/.test(parsed.pathname));
  } catch {
    return false;
  }
}

function CoverPreview({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !isImageUrl(url)) return <div className="writing-cover-error" role="status">
    <ImageOff size={18} aria-hidden />이미지를 불러올 수 없어요. 주소를 확인해 주세요.
  </div>;
  // A private editing preview must not send arbitrary draft URLs through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="대표 이미지 미리보기" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

export function WritingCover({ value, onValueChange }: { value: string; onValueChange: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const url = draft.trim();
  const invalid = !!url && !isImageUrl(url);
  return <div className="writing-cover" data-filled={!!value}>
    {value && <CoverPreview key={value} url={value} />}
    <div className="writing-cover-tools">
      <Popover.Root open={open} onOpenChange={(next) => { if (next) setDraft(value); setOpen(next); }}>
        <Popover.Trigger className="writing-action"><ImagePlus size={15} aria-hidden />대표 이미지 {value ? "변경" : "추가"}</Popover.Trigger>
        <WritingPopup label="대표 이미지 URL" align={value ? "end" : "start"}>
          <form className="writing-cover-form" onSubmit={(event) => {
            event.preventDefault();
            if (!url || invalid) return;
            onValueChange(url);
            setOpen(false);
          }}>
            <label className="writing-input"><Link2 size={16} aria-hidden />
              <input aria-label="대표 이미지 URL" placeholder="이미지 URL을 붙여 넣으세요" value={draft}
                inputMode="url" autoComplete="off" spellCheck={false} maxLength={2000} aria-invalid={invalid}
                onFocus={(event) => event.target.select()} onChange={(event) => setDraft(event.target.value)} />
            </label>
            {invalid && <small role="alert">이미지 주소를 확인해 주세요.</small>}
            <div className="writing-buttons">
              <Popover.Close className="writing-action" type="button">취소</Popover.Close>
              <button className="writing-primary" type="submit" disabled={!url || invalid}>적용</button>
            </div>
          </form>
        </WritingPopup>
      </Popover.Root>
      {value && <button className="writing-action" type="button" aria-label="대표 이미지 제거" onClick={() => onValueChange("")}><X size={15} aria-hidden /></button>}
    </div>
  </div>;
}

export function DeleteAction({ name, description, disabled, onDelete }: {
  name: string;
  description: string;
  disabled: boolean;
  onDelete: () => void;
}) {
  return <AlertDialog.Root>
    <AlertDialog.Trigger className="writing-delete" aria-label={`${name} 삭제`} title="삭제" disabled={disabled}>
      <Trash2 size={15} aria-hidden />
    </AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Backdrop className="writing-backdrop" />
      <AlertDialog.Popup className="writing-confirm">
        <AlertDialog.Title>“{name}” 삭제</AlertDialog.Title>
        <AlertDialog.Description>{description}</AlertDialog.Description>
        <div className="writing-buttons">
          <AlertDialog.Close className="writing-action">취소</AlertDialog.Close>
          <AlertDialog.Close className="writing-danger" onClick={onDelete}>삭제</AlertDialog.Close>
        </div>
      </AlertDialog.Popup>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}
