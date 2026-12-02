"use client";

import { useMemo, useState, useTransition } from "react";
import { saveFaqAction } from "@/app/actions/admin";
import { MAX_FAQ, faqId, matchFaq, type FaqEntry } from "@/lib/support/faq";

const empty = (): Omit<FaqEntry, "id"> => ({ question: "", answer: "", keywords: "", link: null, linkLabel: null });

/** Admin → Selbsthilfe: FAQ-Einträge, die beim Ticket-Schreiben vorgeschlagen werden. */
export function FaqManager({ initial }: { initial: FaqEntry[] }) {
  const [list, setList] = useState<FaqEntry[]>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [probe, setProbe] = useState("");
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(list) !== saved;
  const hits = useMemo(() => (probe.trim() ? matchFaq(list, probe, 3) : []), [list, probe]);

  const update = (i: number, patch: Partial<FaqEntry>) => setList((l) => l.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const add = () => setList((l) => [...l, { id: faqId(`neu-${l.length + 1}`, new Set(l.map((e) => e.id))), ...empty() }]);
  const save = () =>
    start(async () => {
      setMsg(null);
      const r = await saveFaqAction(list);
      if (r.ok) {
        setSaved(JSON.stringify(list));
        setMsg({ ok: true, text: `Gespeichert (${r.data.count} Einträge).` });
      } else setMsg({ ok: false, text: r.error });
    });

  return (
    <div className="space-y-6 pb-24">
      <section className="nv-card p-5 sm:p-6 space-y-3">
        <h3 className="font-semibold">Ausprobieren</h3>
        <p className="text-sm text-muted">Tipp einen Ticket-Text ein, wie ihn jemand schreiben würde – darunter siehst du, was das Portal vorschlagen würde.</p>
        <input className="nv-input" placeholder="z. B. Ich kann meine Bewerbung nicht abschicken" value={probe} onChange={(e) => setProbe(e.target.value)} />
        {probe.trim() && (
          <ul className="text-sm space-y-1">
            {hits.length ? hits.map((h) => <li key={h.id}>✓ {h.question || "(ohne Frage)"}</li>) : <li className="text-muted">Kein Vorschlag – ggf. Suchwörter ergänzen.</li>}
          </ul>
        )}
      </section>

      <ol className="space-y-4">
        {list.map((e, i) => (
          <li key={e.id} className="nv-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="nv-mono">Eintrag {i + 1}</p>
              <div className="flex gap-1">
                <button type="button" className="nv-btn nv-btn-quiet nv-btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Nach oben">
                  ↑
                </button>
                <button type="button" className="nv-btn nv-btn-quiet nv-btn-sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Nach unten">
                  ↓
                </button>
                <button type="button" className="nv-btn nv-btn-quiet nv-btn-sm" onClick={() => setList((l) => l.filter((_, j) => j !== i))}>
                  Entfernen
                </button>
              </div>
            </div>
            <label className="block">
              <span className="nv-field-label">Frage</span>
              <input className="nv-input" maxLength={160} value={e.question} onChange={(ev) => update(i, { question: ev.target.value })} />
            </label>
            <label className="block">
              <span className="nv-field-label">Antwort</span>
              <textarea className="nv-input min-h-24" maxLength={1500} value={e.answer} onChange={(ev) => update(i, { answer: ev.target.value })} />
            </label>
            <label className="block">
              <span className="nv-field-label">Suchwörter (optional)</span>
              <input className="nv-input" maxLength={300} placeholder="z. B. rolle verifizieren user" value={e.keywords} onChange={(ev) => update(i, { keywords: ev.target.value })} />
              <span className="nv-help">Wörter, die Leute dafür schreiben würden. Frage und Suchwörter zählen beim Vorschlagen am meisten.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="nv-field-label">Link (optional)</span>
                <input className="nv-input" maxLength={300} placeholder="/dashboard oder https://…" value={e.link ?? ""} onChange={(ev) => update(i, { link: ev.target.value || null })} />
              </label>
              <label className="block">
                <span className="nv-field-label">Linktext</span>
                <input className="nv-input" maxLength={60} placeholder="z. B. Zum Dashboard" value={e.linkLabel ?? ""} onChange={(ev) => update(i, { linkLabel: ev.target.value || null })} />
              </label>
            </div>
          </li>
        ))}
      </ol>
      {list.length === 0 && <p className="nv-card p-5 text-sm text-muted">Noch keine Einträge – ohne FAQ zeigt das Ticket-Formular keine Vorschläge.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="nv-btn nv-btn-ghost" onClick={add} disabled={list.length >= MAX_FAQ}>
          + Eintrag
        </button>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          {msg && <p className={msg.ok ? "text-sm text-[var(--tone-success)]" : "nv-error text-sm"}>{msg.text}</p>}
          {dirty && !msg && <p className="text-sm text-muted">Ungespeicherte Änderungen</p>}
          <button type="button" className="nv-btn nv-btn-primary" onClick={save} disabled={pending || !dirty}>
            {pending ? "Speichert …" : "Speichern"}
          </button>
        </div>
      </div>
    </div>
  );
}
