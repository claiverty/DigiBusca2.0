import { AudioLines, AudioWaveform, Bot, Cable, CircleHelp, Search } from "lucide-react";
import { siX, siDocker, siGithub, siGooglemaps, siMercadopago, siMeta, siPix, siPostgresql, siResend, siStripe, siSupabase, siVercel, siWhatsapp, siClaude, siN8n, siGooglegemini, siDeepseek, siOpenrouter, siElevenlabs, siDeepgram, type SimpleIcon } from "simple-icons";

/** Marcas existentes no catálogo Simple Icons (CC0). */
const ICONES: Record<string, SimpleIcon> = {
  mercadopago: siMercadopago,
  stripe: siStripe,
  pix_manual: siPix,
  pix: siPix,
  baileys: siWhatsapp,
  whatsapp: siWhatsapp,
  meta: siMeta,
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
  anthropic: siClaude,
  google: siGooglegemini,
  deepseek: siDeepseek,
  openrouter: siOpenrouter,
  elevenlabs: siElevenlabs,
  deepgram: siDeepgram,
};

/** Marcas oficiais que não fazem parte do pacote Simple Icons usado pelo projeto. */
const MARCAS: Record<string, { nome: string; src: string; escala: number; filtro?: string }> = {
  infinitepay: { nome: "InfinitePay", src: "/brand/provedores/infinitepay.png", escala: 0.9 },
  asaas: { nome: "Asaas", src: "/brand/provedores/asaas.png", escala: 0.84, filtro: "grayscale(1) contrast(500%)" },
  evolution: { nome: "Evolution API", src: "/brand/provedores/evolution.svg", escala: 0.78, filtro: "brightness(0)" },
  openai: { nome: "OpenAI", src: "/brand/provedores/openai.svg", escala: 0.8 },
  xai: { nome: "Grok", src: "/brand/provedores/grok.svg", escala: 1 },
  openclaw: { nome: "OpenClaw", src: "/brand/provedores/openclaw.svg", escala: 0.78 },
  zapi: { nome: "Z-API", src: "/brand/provedores/zapi.svg", escala: 0.76, filtro: "brightness(0)" },
};

/** Ícones neutros para serviços próprios, endpoints genéricos e marcas sem uso de logo. */
const ICONES_NEUTROS = {
  busca: Search,
  compativel: Cable,
  deidegraca: Bot,
  groq: AudioWaveform,
  local: AudioLines,
  mamaevireidev: Bot,
};
const NOMES_NEUTROS: Record<string, string> = {
  busca: "Serviço de busca",
  compativel: "API compatível com OpenAI",
  deidegraca: "Agente externo",
  groq: "Groq · transcrição",
  local: "Voz local",
  mamaevireidev: "Agente externo",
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
          style={marca.filtro ? { filter: marca.filtro } : undefined}
        />
      </span>
    );
  }

  const ic = ICONES[id];
  const raio = Math.round(tamanho * 0.28);
  if (!ic) {
    const nome = titulo ?? NOMES_NEUTROS[id] ?? id;
    const Icone = ICONES_NEUTROS[id as keyof typeof ICONES_NEUTROS] ?? CircleHelp;
    return (
      <span title={nome} role="img" aria-label={nome} className="grid shrink-0 place-items-center bg-superficie shadow-[inset_0_0_0_1px_var(--linha),var(--sombra)]" style={{ width: tamanho, height: tamanho, borderRadius: raio }}>
        <Icone width={tamanho * 0.52} height={tamanho * 0.52} strokeWidth={1.8} className="text-tinta" aria-hidden="true" />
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
