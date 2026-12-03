import type { NextConfig } from "next";
import traceExcludes from "./trace-excludes.json";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://discord.com" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    // Bilder liegen schon klein vor (Logo 128 px) – keine Vercel-Bildoptimierung, spart Kontingent
    unoptimized: true,
    remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }],
  },
  serverExternalPackages: ["sharp", "discord.js", "@discordjs/rest", "pg"],
  // Kleinere Server-Funktionen (Vercel speichert jede Funktion pro Deploy):
  // Prisma läuft mit engineType "client" (runtime/client.js + .prisma/client/
  // query_compiler_bg.wasm, ~2 MB) über den Treiber `pg` – Engines für andere
  // Datenbanken und die alte native Engine werden nicht gebraucht.
  // Liste in trace-excludes.json – scripts/trim-traces.mjs wendet sie nach dem Build auch auf
  // Middleware/Instrumentation an (die Next nicht filtert, Vercel aber in jede Funktion packt).
  outputFileTracingExcludes: { "*": traceExcludes },
  // Banner der Einzelaufrufe: Schriften und Logo liest die Route zur Laufzeit
  outputFileTracingIncludes: { "/api/banner/[slug]": ["./assets/fonts/*.woff", "./public/logo.png"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Anträge wie Stellen unter /antraege/<slug> – auch die Partner-Anfragen: Treffpunkt-Partner (/antraege/partner,
  // Stelle „partner-anfrage“) und Stream-Partner (/antraege/stream-partner, Twitch). URL bleibt.
  async rewrites() {
    return [
      { source: "/antraege/partner", destination: "/positionen/partner-anfrage" },
      { source: "/antraege/:slug", destination: "/positionen/:slug" },
    ];
  },
  // Alte Einstellungsseite → Admin-Bereich (Lesezeichen, Links in Hilfetexten)
  async redirects() {
    return [
      { source: "/team/einstellungen", destination: "/team/admin", permanent: false },
      // früherer Kurz-Link des Werbe-Antrags
      { source: "/antrag", destination: "/antraege", permanent: false },
      // „Werbe-Antrag“ heißt jetzt „Sponsoring-Anfrage“
      { source: "/antraege/werbung", destination: "/antraege/sponsoring", permanent: false },
      // Partner-Anfragen liegen unter „Anträge“ – alte Kurz-Links (jannikjbi.de, Bot-Posts, Twitch-Panel) dauerhaft (308)
      { source: "/partner", destination: "/antraege/partner", permanent: true },
      { source: "/stream-partner", destination: "/antraege/stream-partner", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
