import { ExternalLink } from "lucide-react";

import { apagarModelo, salvarModelo, salvarTrocas } from "@/services/content";
import { Confirmar, Enviar, Form } from "@/components/client";
import { Cabecalho, Caixa, Campo } from "@/components/ui";
import type { carregarModelo } from "@/backend/application/pages";
import styles from "./modelPage.module.css";

type Props = Awaited<ReturnType<typeof carregarModelo>>;

export default function ModeloPage({ m, lista, variaveis, proprias }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho
        titulo={m.nome}
        voltar={{ href: "/previas", texto: "Prévias e modelos" }}
        sub={`${m._count.previas} ${m._count.previas === 1 ? "prévia gerada" : "prévias geradas"} com este modelo.`}
        acoes={<a href={`/ver-modelo/${m.id}`} target="_blank" rel="noreferrer" className="btn btn-linha"><ExternalLink className="h-4 w-4" /> Ver em tela cheia</a>}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Caixa titulo="O que vira variável" sub="Achamos estes textos no HTML. Escolha o que cada um vira; deixe em branco para manter fixo." corpo="">
            {lista.length ? <Form acao={salvarTrocas.bind(null, m.id)}>
              <ul className="divide-y divide-linha">
                {lista.map((candidato, i) => <li key={candidato.texto} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center sm:px-5">
                  <input type="hidden" name={`de_${i}`} value={candidato.texto} />
                  <div className="min-w-0"><p className="truncate text-[14px]" title={candidato.texto}>{candidato.texto}</p><p className="text-[12px] text-tinta-3">{candidato.onde}{candidato.sugestao && !candidato.selecionado && ` · sugestão: ${candidato.sugestao}`}</p></div>
                  <select name={`para_${i}`} defaultValue={candidato.selecionado} className="campo h-9 text-[14px]">
                    <option value="">Manter fixo</option>
                    {variaveis.map((variavel) => <option key={variavel.id} value={variavel.id}>{variavel.rotulo}</option>)}
                    {proprias.map((variavel) => <option key={variavel} value={variavel}>{`{{${variavel}}}`}</option>)}
                  </select>
                </li>)}
              </ul>
              <div className="flex flex-wrap items-center gap-3 border-t border-linha px-4 py-3 sm:px-5"><Enviar className="btn btn-acao btn-sm">Salvar trocas</Enviar><span className="text-[13px] text-tinta-3">A pré-visualização ao lado atualiza ao salvar.</span></div>
            </Form> : <p className="px-4 py-5 text-[14px] text-tinta-3 sm:px-5">Nenhum texto óbvio encontrado. Escreva as marcações direto no HTML abaixo, como {"{{nome}}"}.</p>}
          </Caixa>

          <Caixa titulo="Variáveis disponíveis" sub="Escreva no HTML entre chaves duplas. Qualquer nome novo, como {{slogan}}, vira um campo na hora de gerar a prévia." corpo="px-4 py-4 sm:px-5">
            <ul className="grid gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-2">{variaveis.map((variavel) => <li key={variavel.id} className="flex items-baseline justify-between gap-2"><code className="num text-tinta">{`{{${variavel.id}}}`}</code><span className="truncate text-tinta-3">{variavel.rotulo}</span></li>)}</ul>
          </Caixa>

          <Caixa titulo="HTML">
            <Form acao={salvarModelo.bind(null, m.id)} className="flex flex-col gap-3">
              <Campo rotulo="Nome"><input name="nome" defaultValue={m.nome} className="campo" /></Campo>
              <textarea name="html" defaultValue={m.html} rows={16} className="campo num text-[12.5px] leading-[1.45]" spellCheck={false} />
              <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="ativo" defaultChecked={m.ativo} className="accent-[var(--acao)]" /> Disponível para gerar prévias</label>
              <div className="flex flex-wrap items-center justify-between gap-3"><Enviar className="btn btn-linha">Salvar HTML</Enviar></div>
            </Form>
            <form action={apagarModelo.bind(null, m.id)} className="mt-4 border-t border-linha pt-4"><Confirmar texto="Apaga o modelo e as prévias dele. Clique de novo">Apagar modelo</Confirmar></form>
          </Caixa>
        </div>

        <div className="min-w-0 xl:sticky xl:top-6 xl:self-start"><div className="caixa overflow-hidden"><p className="border-b border-linha px-4 py-2.5 text-[13px] text-tinta-3">Pré-visualização com dados de exemplo</p><iframe key={m.atualizadoEm.toISOString()} src={`/ver-modelo/${m.id}`} title="Pré-visualização do modelo" sandbox="allow-scripts" className="h-[78vh] w-full border-0 bg-white" /></div></div>
      </div>
    </>
  )}</div>;
}
