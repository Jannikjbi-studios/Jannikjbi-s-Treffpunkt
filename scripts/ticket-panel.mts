/**
 * Postet das Support-Panel (Ticket, Bewerbung, Antrag) in einen Kanal – oder bearbeitet es, wenn es schon da ist.
 *   npx tsx scripts/ticket-panel.mts <Kanal-ID>
 * Auf dem Server:  docker compose run --rm --no-deps treffpunkt-worker npx tsx scripts/ticket-panel.mts <Kanal-ID>
 * Voraussetzung: Discord-Knöpfe eingerichtet (Admin → Discord → „Knopf ‚Übernehmen‘ einrichten“).
 */
import { PANEL_MARK, ticketPanel } from "../src/lib/discord/ticket-panel";

const token = process.env.DISCORD_BOT_TOKEN;
const channel = process.argv[2] || process.env.TICKET_PANEL_CHANNEL_ID;
const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://portal.jannikjbi.de").replace(/\/$/, "");
if (!token || !channel) {
  console.error("DISCORD_BOT_TOKEN und Kanal-ID nötig: npx tsx scripts/ticket-panel.mts <Kanal-ID>");
  process.exit(1);
}
const H = { Authorization: `Bot ${token}`, "Content-Type": "application/json" };
const api = "https://discord.com/api/v10";

const me = (await (await fetch(`${api}/users/@me`, { headers: H })).json()) as { id: string };
const msgs = (await (await fetch(`${api}/channels/${channel}/messages?limit=50`, { headers: H })).json()) as { id: string; author: { id: string }; components?: unknown[] }[];
if (!Array.isArray(msgs)) throw new Error(`Kanal nicht lesbar: ${JSON.stringify(msgs).slice(0, 200)}`);
const alt = msgs.find((m) => m.author.id === me.id && JSON.stringify(m.components ?? []).includes(PANEL_MARK));
const body = JSON.stringify(ticketPanel(appUrl));
const res = await fetch(alt ? `${api}/channels/${channel}/messages/${alt.id}` : `${api}/channels/${channel}/messages`, { method: alt ? "PATCH" : "POST", headers: H, body });
const out = (await res.json()) as { id?: string; message?: string };
if (!res.ok) throw new Error(`Discord: ${res.status} ${JSON.stringify(out).slice(0, 300)}`);
console.log(`${alt ? "~ bearbeitet" : "+ gepostet"}: Panel ${out.id} in Kanal ${channel}`);
