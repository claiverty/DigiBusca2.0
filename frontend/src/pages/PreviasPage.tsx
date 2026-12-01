import Link from "next/link";

import { Copiar } from "@/components/cliente";
import { Icone } from "@/components/icones";
import { Cabecalho, Caixa, quando, Vazio } from "@/components/ui";
import type { carregarPrevias } from "@/backend/application/paginas";
import styles from "./PreviasPage.module.css";

type Props = Awaited<ReturnType<typeof carregarPrevias>>;

export default function PreviasPage({ modelos, previas, base }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho sobre="Material" titulo="Prévias e modelos" sub="Qualquer página HTML vira modelo. Cada prévia é o modelo preenchido com os dados de um negócio, num link próprio." acoes={<Link href="/previas/modelos/novo" className="btn btn-acao"><Icone nome="upload" /> Importar modelo</Link>} />

      <h2 className="mb-4 text-[19px]">Modelos</h2>
      {modelos.length ? <ul className="escalonado grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modelos.map((modelo) => <li key={modelo.id} className="caixa caixa-viva relative flex flex-col overflow-hidden">
          <div className="relative h-[190px] overflow-hidden border-b border-linha bg-white"><iframe src={`/ver-modelo/${modelo.id}`} title={`Miniatura de ${modelo.nome}`} sandbox="" loading="lazy" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[680px] w-[1440px] origin-top-left scale-[0.27] border-0 bg-white" /></div>
          <div className="flex flex-1 flex-col gap-1 p-4">
            <Link href={`/previas/modelos/${modelo.id}`} className="display text-[17px] after:absolute after:inset-0 after:content-['']">{modelo.nome}</Link>
            <p className="text-[13px] text-tinta-3">{modelo.variaveis} {modelo.variaveis === 1 ? "variável" : "variáveis"} · {modelo._count.previas} {modelo._count.previas === 1 ? "prévia" : "prévias"}{!modelo.ativo && " · desligado"}</p>
          </div>
        </li>)}
      </ul> : <Vazio titulo="Nenhum modelo" texto="Importe o .html de uma página que você já fez. O sistema acha nome, telefone e endereço e transforma em variáveis." acao={<Link href="/previas/modelos/novo" className="btn btn-acao btn-sm">Importar modelo</Link>} />}

      <h2 className="mb-4 mt-12 text-[19px]">Prévias geradas</h2>
      <Caixa corpo="overflow-x-auto">
        {previas.length ? <table className="tabela min-w-[720px]">
          <thead><tr><th>Negócio</th><th>Modelo</th><th>Status</th><th>Visitas</th><th>Criada</th><th /></tr></thead>
          <tbody>{previas.map((previa) => {
            const vencida = previa.expiraEm < new Date();
            return <tr key={previa.id}>
              <td>{previa.negocio ? <Link href={`/negocios/${previa.negocio.id}`} className="font-medium hover:underline">{previa.negocio.nome}</Link> : <span className="text-tinta-3">Negócio removido</span>}</td>
              <td className="text-tinta-2">{previa.modelo?.nome ?? "Modelo removido"}</td>
              <td><span className={`selo ${previa.status === "APROVADA" ? "selo-ok" : previa.status === "ENVIADA" ? "selo-info" : previa.status === "DESCARTADA" || vencida ? "selo-erro" : ""}`}>{vencida ? "vencida" : previa.status.toLowerCase()}</span></td>
              <td className="num">{previa.visitas}</td><td className="text-tinta-3">{quando(previa.criadoEm)}</td>
              <td className="text-right"><span className="inline-flex gap-2"><a href={`/p/${previa.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm">Abrir</a><Copiar texto={`${base}/p/${previa.slug}`} rotulo="Link" /></span></td>
            </tr>;
          })}</tbody>
        </table> : <p className="p-4 text-[14px] text-tinta-3 sm:p-5">Gere a primeira prévia dentro de um negócio da esteira.</p>}
      </Caixa>
    </>
  )}</div>;
}
