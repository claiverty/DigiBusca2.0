
import Link from "next/link";

import { Icone, type NomeIcone } from "@/components/icons";
import { ClonarVoz } from "@/components/voiceCloner";
import { Integracao } from "@/components/integration";
import { Cabecalho } from "@/components/ui";
import type { carregarConexoes } from "@/backend/application/pages";
import styles from "./connectionsPage.module.css";

type Props = Awaited<ReturnType<typeof carregarConexoes>>;
type GrupoId = Props["grupoId"];

const ICONE: Record<GrupoId, NomeIcone> = { checkout: "cartao", whatsapp: "mensagem", busca: "radar", email: "email", ia: "brilho", transcricao: "conversas", voz: "robo" };

export default function ConexoesPage({ grupos, grupoId, p, resumo, webhooks }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho sobre="Sistema" titulo="Conexões" sub="Pagamento, WhatsApp, busca, e-mail, IA, transcrição de áudio e voz: cada um conecta o que quiser. As chaves ficam cifradas no seu banco; a tela só mostra o final delas." />
      <nav className="escalonado mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7" aria-label="Grupos">
        {grupos.map((x) => {
          const sel = x.id === grupoId;
          const emUso = resumo[x.id]?.ativo;
          const nomeEmUso = x.provedores.find((pp) => pp.id === emUso)?.nome;
          return (
            <Link
              key={x.id}
              href={`/conexoes?g=${x.id}`}
              aria-current={sel ? "page" : undefined}
              title={`${x.nome}: ${nomeEmUso ?? "não ligado"}`}
              className={`caixa caixa-viva hachura flex min-w-0 flex-col gap-3 p-4 ${sel ? "border-tinta bg-tinta text-fundo hover:border-tinta" : ""}`}
            >
              <span className={`icone-chip h-9 w-9 ${sel ? "bg-white/10 text-fundo" : ""}`}>
                <Icone nome={ICONE[x.id]} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="display block truncate text-[16px]">{x.nome}</span>
                <span className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] ${sel ? "text-fundo/70" : "text-tinta-3"}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${emUso ? "bg-ok" : "bg-alerta"}`} />
                  <span className="truncate">{nomeEmUso ?? "não ligado"}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
      <Integracao grupoId={grupoId} resumo={resumo[grupoId]} escolhido={p} hrefDe={(id) => `/conexoes?g=${grupoId}&p=${id}`} webhooks={webhooks} />
      {grupoId === "voz" && (p ?? resumo.voz?.ativo) === "elevenlabs" && (
        <div className="mt-6">
          <ClonarVoz temElevenlabs={!!resumo.voz?.provedores.elevenlabs?.chave?.preenchido} />
        </div>
      )}
    </>
  )}</div>;
}
