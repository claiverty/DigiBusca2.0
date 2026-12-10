interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  BACKEND_ORIGIN: string;
  RELEASE_VERSION?: string;
}

const FIREBASE_AUTH_ORIGIN = "https://digibusca.firebaseapp.com";

function origemBackend(valor: string): URL {
  const origem = new URL(valor);
  if (origem.protocol !== "https:") {
    throw new Error("BACKEND_ORIGIN precisa usar HTTPS.");
  }
  return origem;
}

async function encaminhar(request: Request, env: Env): Promise<Response> {
  let origem: URL;
  try {
    origem = origemBackend(env.BACKEND_ORIGIN);
  } catch {
    return new Response("A origem do backend ainda não foi configurada.", { status: 503 });
  }

  const entrada = new URL(request.url);
  const destino = new URL(entrada.pathname + entrada.search, origem);
  const inicial = new Request(destino, request);
  const cabecalhos = new Headers(inicial.headers);
  cabecalhos.set("x-forwarded-host", entrada.host);
  cabecalhos.set("x-forwarded-proto", entrada.protocol.slice(0, -1));

  const ip = request.headers.get("cf-connecting-ip");
  if (ip) cabecalhos.set("x-forwarded-for", ip);

  return fetch(new Request(inicial, { headers: cabecalhos }));
}

async function encaminharFirebaseAuth(request: Request): Promise<Response> {
  const entrada = new URL(request.url);
  const destino = new URL(entrada.pathname + entrada.search, FIREBASE_AUTH_ORIGIN);
  const cabecalhos = new Headers(request.headers);
  cabecalhos.delete("cookie");
  cabecalhos.delete("authorization");
  cabecalhos.delete("x-forwarded-host");
  cabecalhos.delete("x-forwarded-proto");
  cabecalhos.delete("x-forwarded-for");
  return fetch(new Request(destino, request, { headers: cabecalhos }), { redirect: "manual" });
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const caminho = new URL(request.url).pathname;
    if (caminho === "/_digibusca/version" && request.method === "GET") {
      return new Response(JSON.stringify({ version: env.RELEASE_VERSION ?? "" }), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "CDN-Cache-Control": "no-store",
          Pragma: "no-cache",
        },
      });
    }

    if (caminho === "/__/auth" || caminho.startsWith("/__/auth/")) {
      return encaminharFirebaseAuth(request);
    }

    if (request.method === "GET" || request.method === "HEAD") {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }

    return encaminhar(request, env);
  },
};

export default worker;
