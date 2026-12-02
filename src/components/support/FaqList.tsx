import { db } from "@/lib/db";
import { loadFaq } from "@/lib/support/faq-store";
import { FaqAnswer } from "@/components/support/SelfHelp";

/** „Häufige Fragen“ auf der Ticket-Seite – die FAQ aus Admin → Selbsthilfe. Ohne Einträge: nichts. */
export async function FaqList() {
  const entries = await loadFaq(db).catch(() => []);
  if (!entries.length) return null;
  return (
    <section aria-labelledby="faq" className="nv-card p-5 sm:p-6 space-y-3">
      <h2 id="faq" className="font-semibold">Häufige Fragen</h2>
      <p className="text-sm text-muted">Vielleicht ist deine Frage hier schon beantwortet – dann sparst du dir das Warten aufs Ticket.</p>
      <ul className="space-y-2">
        {entries.map((e) => (
          <li key={e.id}>
            <details className="rounded-xl border border-line px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium">{e.question}</summary>
              <div className="mt-2">
                <FaqAnswer entry={e} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
