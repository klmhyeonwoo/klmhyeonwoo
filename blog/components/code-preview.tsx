"use client";

import { Play, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import "./code-preview.css";

// No origin, cookies, navigation of the parent, network dependencies or form submissions.
const shell = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">
<style>body{font:16px/1.55 system-ui;color:#242424;margin:18px}button,input{font:inherit}button{cursor:pointer}</style>
<script>window.reportExampleError=function(error){const message=document.createElement('pre');message.style='color:#a23129;white-space:pre-wrap;overflow-wrap:anywhere';message.textContent=error.message || String(error);(document.body||document.documentElement).append(message)};onerror=function(message){reportExampleError(message)};onunhandledrejection=function(e){reportExampleError(e.reason)}</script>`;
let runtime: Promise<string> | undefined;
async function documentFor(source: string, html: boolean) {
  if (html) return shell + source;
  runtime ??= fetch("/code-preview.js").then((response) => {
    if (!response.ok) throw new Error();
    return response.text();
  }).catch((error) => { runtime = undefined; throw error; });
  const script = (await runtime).replace(/<\/script/gi, "<\\/script");
  return `${shell}</head><body><div id="root"></div><script>${script}\n;runExample(${JSON.stringify(source).replace(/</g, "\\u003c")})</script></body></html>`;
}

export function CodePreview({ language, source }: { language: string; source?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [doc, setDoc] = useState("");
  const [failure, setFailure] = useState(false);
  const html = language === "html";
  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = setTimeout(async () => {
      const text = source ?? root.current?.previousElementSibling?.querySelector("code")?.textContent ?? "";
      try {
        const next = await documentFor(text, html);
        if (current) { setDoc(next); setFailure(false); }
      } catch { if (current) setFailure(true); }
    }, source === undefined ? 0 : 350);
    return () => { current = false; clearTimeout(timer); };
  }, [open, source, html, revision]);
  return <div className="example-preview" ref={root} contentEditable={false}>
    <div className="example-actions">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setDoc(""); }}>
        {open ? <X size={14} /> : <Play size={13} />} {open ? "닫기" : `${html ? "HTML" : "React"} 미리보기`}
      </button>
      {open && <button type="button" onClick={() => { setDoc(""); setRevision(revision + 1); }}><RotateCcw size={13} /> 다시 실행</button>}
    </div>
    {open && (failure ? <span role="alert">미리보기를 불러오지 못했습니다. 다시 실행해 주세요.</span> : doc ? <iframe title={`${html ? "HTML" : "React"} 실행 결과`} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={doc} /> : <span>준비 중…</span>)}
  </div>;
}
