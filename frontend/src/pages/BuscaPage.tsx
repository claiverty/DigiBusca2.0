import Link from "next/link";

import { BuscaGoogleMaps } from "@/components/busca-google-maps";
import type { carregarBusca } from "@/backend/application/paginas";
import styles from "./BuscaPage.module.css";

type Props = Awaited<ReturnType<typeof carregarBusca>>;

export default function BuscaPage({ cfg, achados }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <header className="mb-8 max-w-[720px]">
        <p className="sobrelinha mb-2">Operação</p>
        <h1 className="text-[34px] leading-[1.02] sm:text-[44px]">O que vamos prospectar hoje?</h1>
        <p className="mt-3 text-[16px] text-tinta-3">
          A Busca consulta o Google Maps com um navegador de verdade. Negócios sem site, com nota alta e celular são os melhores alvos.
          {achados > 0 && <> Já trouxe <b className="font-semibold text-tinta">{achados}</b> para a esteira.</>}
        </p>
      </header>
      {!cfg && <div className="mb-6 rounded-[14px] border border-alerta/30 bg-alerta-suave px-5 py-4 text-[14px] text-alerta">A Busca ainda não está ligada. <Link href="/conexoes?g=busca" className="link text-alerta">Ligar em Conexões</Link>.</div>}
      <BuscaGoogleMaps />
    </>
  )}</div>;
}
