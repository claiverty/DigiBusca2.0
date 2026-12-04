import { Cable } from "lucide-react";
import { siX, siDocker, siGithub, siGooglemaps, siMercadopago, siMeta, siPix, siPostgresql, siResend, siStripe, siSupabase, siVercel, siWhatsapp, siClaude, siN8n, siAnthropic, siGooglegemini, siDeepseek, siOpenrouter, siElevenlabs, siDeepgram, type SimpleIcon } from "simple-icons";

/** Marcas existentes no catálogo Simple Icons (CC0). */
const ICONES: Record<string, SimpleIcon> = {
  mercadopago: siMercadopago,
  stripe: siStripe,
  pix_manual: siPix,
  pix: siPix,
  baileys: siWhatsapp,
  whatsapp: siWhatsapp,
  meta: siMeta,
  busca: siGooglemaps,
  maps: siGooglemaps,
  resend: siResend,
  supabase: siSupabase,
  vercel: siVercel,
  github: siGithub,
  docker: siDocker,
  postgres: siPostgresql,
  claude: siClaude,
  n8n: siN8n,
  x: siX,
  anthropic: siAnthropic,
  google: siGooglegemini,
  deepseek: siDeepseek,
  openrouter: siOpenrouter,
  elevenlabs: siElevenlabs,
  deepgram: siDeepgram,
};

/** Marcas oficiais que não fazem parte do pacote Simple Icons usado pelo projeto. */
const MARCAS: Record<string, { nome: string; src: string; escala: number }> = {
  openai: { nome: "OpenAI", src: "/brand/provedores/openai.svg", escala: 0.8 },
  xai: { nome: "Grok", src: "/brand/provedores/grok.svg", escala: 1 },
  openclaw: { nome: "OpenClaw", src: "/brand/provedores/openclaw.svg", escala: 0.78 },
};

/** Fallback para integrações sem símbolo próprio. */
const SIGLAS: Record<string, { sigla: string; cor: string }> = {
  mamaevireidev: { sigla: "mvd", cor: "var(--tinta)" },
  deidegraca: { sigla: "dg", cor: "var(--tinta)" },
  asaas: { sigla: "as", cor: "var(--tinta)" },
  evolution: { sigla: "Ev", cor: "var(--tinta)" },
  zapi: { sigla: "Z", cor: "var(--tinta)" },
  groq: { sigla: "gq", cor: "var(--tinta)" },
  local: { sigla: "BR", cor: "var(--tinta)" },
};

/** Ladrilho neutro com o símbolo monocromático da marca. */
export function LogoMarca({ id, tamanho = 40, titulo }: { id: string; tamanho?: number; titulo?: string }) {
  const marca = MARCAS[id];
  if (marca) {
    const tamanhoImagem = Math.round(tamanho * marca.escala);
    return (
      <span
        title={titulo ?? marca.nome}
        role="img"
        aria-label={marca.nome}
        className="grid shrink-0 place-items-center overflow-hidden bg-white shadow-[inset_0_0_0_1px_var(--linha),var(--sombra)]"
        style={{ width: tamanho, height: tamanho, borderRadius: Math.round(tamanho * 0.28) }}
      >
        <img
          src={marca.src}
          alt=""
          aria-hidden="true"
          width={tamanhoImagem}
          height={tamanhoImagem}
          className="block object-contain"
        />
      </span>
    );
  }

  if (id === "compativel") {
    return (
      <span
        title={titulo ?? "API compatível com OpenAI"}
        className="grid shrink-0 place-items-center bg-superficie shadow-[inset_0_0_0_1px_var(--linha),var(--sombra)]"
        style={{ width: tamanho, height: tamanho, borderRadius: Math.round(tamanho * 0.28) }}
      >
        <Cable width={tamanho * 0.52} height={tamanho * 0.52} strokeWidth={1.8} className="text-tinta" aria-hidden="true" />
      </span>
    );
  }

  const ic = ICONES[id];
  const raio = Math.round(tamanho * 0.28);
  if (!ic) {
    const s = SIGLAS[id] ?? { sigla: id.slice(0, 2), cor: "var(--tinta)" };
    return (
      <span title={titulo} aria-hidden={!titulo} className="display grid shrink-0 place-items-center font-semibold text-acao-texto" style={{ width: tamanho, height: tamanho, borderRadius: raio, background: s.cor, fontSize: tamanho * 0.36 }}>
        {s.sigla}
      </span>
    );
  }
  const cor = "var(--tinta)";
  return (
    <span title={titulo ?? ic.title} className="grid shrink-0 place-items-center bg-superficie shadow-[inset_0_0_0_1px_var(--linha),var(--sombra)]" style={{ width: tamanho, height: tamanho, borderRadius: raio }}>
      <svg viewBox="0 0 24 24" width={tamanho * 0.52} height={tamanho * 0.52} fill={cor} role="img" aria-label={ic.title}>
        <path d={ic.path} />
      </svg>
    </span>
  );
}
