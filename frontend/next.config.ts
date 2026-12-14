import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const raizRepositorio = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const config: NextConfig = {
  outputFileTracingRoot: raizRepositorio,
  serverExternalPackages: ["firebase-admin"],
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.svg": {
        condition: { query: "?raw" },
        type: "text",
      },
    },
  },
  // Telas usam sufixos próprios; incluir .ts também permite ao Next encontrar instrumentation.ts.
  // APIs Pages Router usam o sufixo .api.ts; páginas visuais usam .page.tsx.
  pageExtensions: ["page.tsx", "page.ts", "api.ts", "ts"],
  // Permite rodar uma segunda cópia (testes) sem brigar com a pasta .next da principal.
  distDir: process.env.DIGIBUSCA_DIST || ".next",
  // Prévias rodam isoladas (origem "null"): as fontes dos modelos prontos precisam de CORS.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      {
        source: "/((?!p/|ver-modelo/|api/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com; frame-src 'self' https://digibusca.firebaseapp.com https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
          },
        ],
      },
      {
        source: "/modelos/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=604800" },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/p/:slug", destination: "/api/publico/previa/:slug" },
        { source: "/ver-modelo/:id", destination: "/api/publico/modelo/:id" },
      ],
    };
  },
};

export default config;
