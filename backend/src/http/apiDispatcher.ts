import { ROTAS_API } from "@/backend/http/apiRoutes";

const ROTAS_ORDENADAS = [...ROTAS_API].sort((a, b) => b.especificidade - a.especificidade);
const ORDEM_METODOS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

function segmentos(caminho: string): string[] {
  const limpo = caminho.replace(/\/+$/, "");
  return limpo.split("/").filter(Boolean).map((segmento) => decodeURIComponent(segmento));
}

function encontrarRota(caminho: string) {
  const partes = segmentos(caminho);

  for (const rota of ROTAS_ORDENADAS) {
    const modelo = rota.caminho.split("/").filter(Boolean);
    if (modelo.length !== partes.length) continue;

    const params: Record<string, string> = {};
    let corresponde = true;
    for (let indice = 0; indice < modelo.length; indice += 1) {
      const nome = modelo[indice];
      const valor = partes[indice];
      if (nome.startsWith("[") && nome.endsWith("]")) {
        const chave = nome.slice(1, -1);
        if (!valor || valor.includes("/") || /[\u0000-\u001f\u007f]/.test(valor)) {
          corresponde = false;
          break;
        }
        params[chave] = valor;
      } else if (nome !== valor) {
        corresponde = false;
        break;
      }
    }

    if (corresponde) return { rota, params };
  }

  return null;
}

function metodosPermitidos(handlers: Record<string, unknown>): string[] {
  const disponiveis = new Set(Object.keys(handlers));
  if (disponiveis.has("GET")) disponiveis.add("HEAD");
  disponiveis.add("OPTIONS");
  return ORDEM_METODOS.filter((metodo) => disponiveis.has(metodo));
}

function respostaJson(dados: Record<string, unknown>, status: number, allow?: string): Response {
  return Response.json(dados, {
    status,
    headers: { "cache-control": "no-store", ...(allow ? { allow } : {}) },
  });
}

/** Despacha os endpoints HTTP mantendo os caminhos públicos existentes. */
export async function despacharApi(request: Request): Promise<Response> {
  let caminho: string;
  try {
    caminho = new URL(request.url).pathname;
    const encontrado = encontrarRota(caminho);
    if (!encontrado) return respostaJson({ ok: false, erro: "nao_encontrado", mensagem: "Rota não encontrada." }, 404);

    const { rota, params } = encontrado;
    const metodo = request.method.toUpperCase();
    const permitidos = metodosPermitidos(rota.handlers);
    if (metodo === "OPTIONS") return new Response(null, { status: 204, headers: { allow: permitidos.join(", "), "cache-control": "no-store" } });

    const handler = rota.handlers[metodo] ?? (metodo === "HEAD" ? rota.handlers.GET : undefined);
    if (!handler) return respostaJson({ ok: false, erro: "metodo_nao_aceito", mensagem: "Método não aceito." }, 405, permitidos.join(", "));

    const resposta = await handler(request, { params: Promise.resolve(params) });
    if (metodo !== "HEAD") return resposta;
    return new Response(null, { status: resposta.status, statusText: resposta.statusText, headers: resposta.headers });
  } catch (erro) {
    if (erro instanceof URIError) return respostaJson({ ok: false, erro: "caminho_invalido", mensagem: "O caminho da solicitação é inválido." }, 400);
    console.error("[api] Falha ao despachar endpoint", erro);
    return respostaJson({ ok: false, erro: "erro_interno", mensagem: "Erro interno." }, 500);
  }
}
