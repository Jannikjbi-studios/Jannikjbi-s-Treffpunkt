"use client";

import Link from "next/link";
import { useDeferredValue, useMemo } from "react";
import { matchFaq, type FaqEntry } from "@/lib/support/faq";

/** Antwort einer FAQ (Absätze) mit optionalem Link. */
export function FaqAnswer({ entry }: { entry: FaqEntry }) {
  const external = entry.link?.startsWith("https://");
  return (
    <div className="text-sm text-fg-2 space-y-2">
      <p className="whitespace-pre-line">{entry.answer}</p>
      {entry.link &&
        (external ? (
          <a href={entry.link} className="nv-link" target="_blank" rel="noreferrer">
            {entry.linkLabel || "Mehr dazu"} ↗
          </a>
        ) : (
          <Link href={entry.link} className="nv-link">
            {entry.linkLabel || "Mehr dazu"} →
          </Link>
        ))}
    </div>
  );
}

/**
 * Selbsthilfe vor dem Ticket: passende Einträge aus der FAQ (Admin → Selbsthilfe), während die Person tippt.
 * Schlägt nur vor, was das Team eingetragen hat – nichts Erfundenes.
 */
export function SelfHelpSuggestions({ entries, text }: { entries: FaqEntry[]; text: string }) {
  const deferred = useDeferredValue(text);
  const hits = useMemo(() => (deferred.trim().length >= 4 ? matchFaq(entries, deferred, 3) : []), [entries, deferred]);
  if (!hits.length) return null;
  return (
    <aside className="rounded-2xl border border-line bg-surface-2/40 p-4 space-y-3" aria-live="polite" aria-label="Vielleicht hilft dir das schon">
      <p className="font-medium text-sm">💡 Vielleicht hilft dir das schon</p>
      <ul className="space-y-2">
        {hits.map((e) => (
          <li key={e.id}>
            <details className="rounded-xl border border-line bg-surface px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium">{e.question}</summary>
              <div className="mt-2">
                <FaqAnswer entry={e} />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Passt nicht oder hilft nicht weiter? Dann schick dein Ticket einfach ab – das Team meldet sich.</p>
    </aside>
  );
}
