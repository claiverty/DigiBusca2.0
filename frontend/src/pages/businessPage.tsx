import { CampoCidade } from "@/components/cityField";
import { AtSign, ExternalLink, Globe, MapPin, Mic, Phone, Sparkles, Star } from "lucide-react";
import Link from "next/link";

import { anotar, apagarNegocio, autorizarNovoContato, criarPrevia, editarNegocio, mudarEtapa, novaCobranca, statusPrevia } from "@/services/operations";
import { Confirmar, Copiar, Enviar, Form } from "@/components/client";
import { Expansivel, Gaveta } from "@/components/drawer";
import { CamposPrevia } from "@/components/previewGenerator";
import { Icone } from "@/components/icons";
import { IniciarProspeccao, LiberarProspeccao } from "@/components/startProspecting";
import { Avatar, Campo, dataHora, quando, SeloEtapa } from "@/components/ui";
import type { carregarNegocio } from "@/backend/application/pages";
import styles from "./businessPage.module.css";

type Props = Awaited<ReturnType<typeof carregarNegocio>>;

const brl = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function numeroLegivel(raw: string | null | undefined) {
  const digitos = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  const numero = /^\d{10,11}$/.test(digitos) ? `55${digitos}` : digitos;
  const brasileiro = numero.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return brasileiro ? `(${brasileiro[1]}) ${brasileiro[2]}-${brasileiro[3]}` : numero ? `+${numero}` : raw ?? "";
}

export default function NegocioPage({ n, base, checkout, listaModelos, etapas, motivos }: Props) {
  const mensagens = n.eventos.filter((evento) => evento.tipo === "MENSAGEM_ENVIADA" || evento.tipo === "RESPOSTA_RECEBIDA");
  const ultimas = mensagens.slice(0, 3).reverse();
  const etapaIdx = etapas.findIndex((etapa) => etapa.id === n.etapa);

  return <div className={styles.conteudo}>{(
    <>
      <Link href="/esteira" className="mb-5 inline-flex items-center gap-1 text-[13px] font-medium text-tinta-3 hover:text-tinta">← Esteira</Link>

      <section className="caixa mb-6 overflow-hidden">
        <div className="flex flex-wrap items-start gap-5 p-6">
          <Avatar nome={n.nome} tamanho={68} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5"><h1 className="text-[28px] leading-tight sm:text-[32px]">{n.nome}</h1><SeloEtapa etapa={n.etapa} nome={etapas.find((etapa) => etapa.id === n.etapa)?.nome ?? n.etapa} />{n.naoContatar && <span className="selo selo-erro">Não contatar</span>}</div>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-tinta-3">
              {n.categoria && <span>{n.categoria}</span>}
              {n.cidade && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{n.cidade}</span>}
              {n.nota !== null && <span className="num inline-flex items-center gap-1 text-tinta-2"><Star className="h-3.5 w-3.5 fill-current" />{n.nota.toLocaleString("pt-BR")}{n.avaliacoes ? <span className="text-tinta-3">({n.avaliacoes})</span> : null}</span>}
              {n.etapa === "DESCARTADO" && n.motivoDescarte && n.motivoDescarte !== "nao_contatar" && <span className="text-erro">{motivos.find((motivo) => motivo.id === n.motivoDescarte)?.nome ?? n.motivoDescarte}</span>}
              {n.valorFechado ? <span className="num font-semibold">{brl(n.valorFechado)}</span> : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/conversas?n=${n.id}`} className="btn btn-acao"><Icone nome="conversas" /> Conversar</Link>
            <Gaveta rotulo="Gerar prévia" icone="previas" botao="btn btn-linha" titulo="Gerar prévia" descricao="Os dados do negócio entram sozinhos. Campos próprios do modelo aparecem abaixo."><Form acao={criarPrevia.bind(null, n.id)} fecharAoSalvar><CamposPrevia modelos={listaModelos} /></Form></Gaveta>
            <Gaveta rotulo="Cobrar" icone="cobrar" botao="btn btn-linha" titulo={`Cobrar ${n.nome}`} descricao={checkout ? "O link sai pelo checkout ligado." : "Ligue um checkout em Conexões antes."}>
              <Form acao={novaCobranca} fecharAoSalvar limparAoSalvar className="flex flex-col gap-4"><input type="hidden" name="negocioId" value={n.id} /><input type="hidden" name="nomeCliente" value={n.nome} />
                <Campo rotulo="O que está cobrando"><input name="titulo" className="campo" placeholder="Site profissional + domínio" required /></Campo>
                <div className="grid grid-cols-2 gap-3"><Campo rotulo="Valor (R$)"><input name="valor" className="campo num" inputMode="decimal" placeholder="497,00" required /></Campo><Campo rotulo="Vale por (dias)"><input name="validade" type="number" min={1} max={90} defaultValue={7} className="campo num" /></Campo></div>
                <Campo rotulo="E-mail do cliente" dica="Se informar, o link será enviado automaticamente. Configure E-mail em Conexões."><input name="email" type="email" className="campo" /></Campo><Enviar className="btn btn-acao btn-lg">Gerar link</Enviar>
              </Form>
            </Gaveta>
            <Gaveta rotulo="Mover" icone="esteira" botao="btn btn-linha" titulo="Mover de etapa" descricao="Normalmente o negócio anda sozinho. Use para corrigir.">
              <Form acao={mudarEtapa.bind(null, n.id)} fecharAoSalvar className="flex flex-col gap-4"><fieldset className="grid gap-2">{etapas.map((etapa) => <label key={etapa.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-linha px-4 py-3 has-[:checked]:border-acao has-[:checked]:bg-acao-suave"><input type="radio" name="etapa" value={etapa.id} defaultChecked={etapa.id === n.etapa} className="accent-[var(--acao)]" /><span><span className="block text-[14px] font-semibold">{etapa.nome}</span><span className="block text-[12px] text-tinta-3">{etapa.dica}</span></span></label>)}</fieldset>
                <div className="grid grid-cols-2 gap-3"><Campo rotulo="Motivo (se descartar)"><select name="motivo" defaultValue={n.motivoDescarte ?? ""} className="campo"><option value="">—</option>{motivos.map((motivo) => <option key={motivo.id} value={motivo.id}>{motivo.nome}</option>)}</select></Campo><Campo rotulo="Valor (se fechado)"><input name="valor" className="campo num" placeholder="R$" inputMode="decimal" defaultValue={n.valorFechado ? (n.valorFechado / 100).toFixed(2).replace(".", ",") : ""} /></Campo></div>
                <Enviar className="btn btn-acao btn-lg">Mover</Enviar>
              </Form>
            </Gaveta>
          </div>
        </div>
        <ol className="grid grid-cols-5 border-t border-linha" aria-label="Etapas">{etapas.filter((etapa) => etapa.id !== "DESCARTADO").map((etapa, i) => {
          const feita = n.etapa !== "DESCARTADO" && i <= etapaIdx;
          return <li key={etapa.id} className={`relative px-3 py-3 text-center text-[12px] font-semibold sm:text-[13px] ${feita ? "text-acao" : "text-tinta-3"}`}><span className={`absolute inset-x-0 top-0 h-[3px] ${feita ? "bg-acao" : "bg-transparent"}`} /><span className="hidden sm:inline">{etapa.nome}</span><span className="sm:hidden">{i + 1}</span></li>;
        })}</ol>
      </section>

      {n.naoContatar && <section className="caixa mb-6 flex flex-wrap items-center gap-4 p-4" role="alert">
        <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold text-erro">Este contato pediu para não receber mensagens.</p><p className="mt-1 text-[13px] text-tinta-3">Todos os envios estão bloqueados. Só remova o bloqueio se houver novo consentimento.</p></div>
        <Form acao={autorizarNovoContato.bind(null, n.id)} className="shrink-0"><Confirmar className="btn btn-linha btn-sm" texto="Confirmar autorização? Clique de novo">Autorizar novo contato</Confirmar></Form>
      </section>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="caixa overflow-hidden"><header className="flex items-center justify-between gap-3 border-b border-linha px-5 py-3.5"><h2 className="text-[17px]">Conversa</h2>{mensagens.length ? <Link href={`/conversas?n=${n.id}`} className="link text-[13px] font-semibold">Abrir ({mensagens.length})</Link> : n.etapa === "ENCONTRADO" && n.whatsapp && !n.semWhatsapp && !n.conversaPausada ? <IniciarProspeccao id={n.id} emAndamento={n.prospeccaoEmAndamento} compacto /> : <Link href={`/conversas?n=${n.id}`} className="link text-[13px] font-semibold">Abrir conversa</Link>}</header>
            {n.etapa === "VALIDADO" && !n.prospeccaoEmAndamento && <p className="px-5 py-3 text-[12px] text-tinta-2">{n.prospeccaoAviso ?? "Aguardando envio na fila de validados."}</p>}
            {n.prospeccaoEmAndamento && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha px-5 py-3"><p className="text-[12px] text-tinta-3">Se continuar pendente por 5 minutos, confira o WhatsApp antes de liberar outra tentativa.</p><LiberarProspeccao id={n.id} /></div>}
            <div className="flex flex-col gap-1.5 bg-rebaixo/40 px-5 py-4">{ultimas.length ? ultimas.map((mensagem) => <p key={mensagem.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] ${mensagem.tipo === "MENSAGEM_ENVIADA" ? "self-end rounded-br-md bg-acao text-acao-texto" : "self-start rounded-bl-md border border-linha bg-superficie"}`}>{mensagem.midia === "audio" && <span role="img" aria-label="Mensagem de voz" className="mr-1 inline-flex align-[-2px]"><Mic className="h-3.5 w-3.5" aria-hidden /></span>}{mensagem.midia === "audio" ? mensagem.transcricao ?? "mensagem de voz" : mensagem.texto}{mensagem.porIa && <span className="ml-1.5 inline-flex items-center gap-1 text-[11px] opacity-70"><Sparkles className="h-3 w-3" aria-hidden /> IA</span>}</p>) : <p className="py-4 text-center text-[14px] text-tinta-3">Nenhuma mensagem ainda.</p>}</div>
          </section>

          <section><h2 className="mb-3 text-[17px]">Prévias</h2>{n.previas.length ? <ul className="escalonado grid gap-4 sm:grid-cols-2">{n.previas.map((previa) => {
            const link = `${base}/p/${previa.slug}`;
            const vencida = previa.expiraEm < new Date();
            return <li key={previa.id} className="caixa overflow-hidden"><div className="relative h-[150px] overflow-hidden border-b border-linha bg-white"><iframe src={`/p/${previa.slug}`} title={`Prévia ${previa.modelo?.nome ?? "modelo removido"}`} sandbox="" loading="lazy" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[600px] w-[1440px] origin-top-left scale-[0.25] border-0" /></div>
              <div className="p-4"><div className="flex items-center justify-between gap-2"><p className="truncate text-[14px] font-semibold">{previa.modelo?.nome ?? "Modelo removido"}</p><span className={`selo ${previa.status === "APROVADA" ? "selo-ok" : previa.status === "ENVIADA" ? "selo-info" : previa.status === "DESCARTADA" || vencida ? "selo-erro" : ""}`}>{vencida ? "vencida" : previa.status.toLowerCase()}</span></div>
                <p className="mt-1 text-[12px] text-tinta-3">{previa.visitas} {previa.visitas === 1 ? "visita" : "visitas"}{previa.vistaEm && ` · última ${quando(previa.vistaEm)}`}</p><div className="mt-3 flex flex-wrap gap-1.5"><a href={`/p/${previa.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm"><ExternalLink className="h-3.5 w-3.5" /> Abrir</a><Copiar texto={link} rotulo="Copiar link" />{previa.status === "RASCUNHO" && <form action={statusPrevia.bind(null, previa.id, "ENVIADA")}><button className="btn btn-fantasma btn-sm">Enviada</button></form>}{previa.status !== "DESCARTADA" && <form action={statusPrevia.bind(null, previa.id, "DESCARTADA")}><button className="btn btn-fantasma btn-sm text-tinta-3">Descartar</button></form>}</div>
              </div>
            </li>;
          })}</ul> : <p className="caixa px-5 py-6 text-[14px] text-tinta-3">Nenhuma prévia. Use “Gerar prévia” lá em cima.</p>}</section>

          <section><h2 className="mb-3 text-[17px]">Linha do tempo</h2><div className="caixa p-5"><Form acao={anotar.bind(null, n.id)} limparAoSalvar className="mb-5 flex gap-2"><input name="texto" className="campo" placeholder="Anotar algo sobre este negócio" /><Enviar className="btn btn-linha">Anotar</Enviar></Form>
            <ol className="relative ml-1.5 border-l border-linha">{n.eventos.map((evento) => <li key={evento.id} className="relative pb-4 pl-6 last:pb-0"><span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-superficie ${evento.tipo === "PAGAMENTO" ? "bg-ok" : evento.tipo === "RESPOSTA_RECEBIDA" ? "bg-acao" : "bg-linha-forte"}`} /><p className="text-[14px] leading-snug">{evento.texto}</p><p className="mt-0.5 text-[12px] text-tinta-3">{evento.agenteNome ?? evento.agente} · {dataHora(evento.criadoEm)}</p></li>)}</ol>
          </div></section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="caixa p-5"><h2 className="mb-4 text-[17px]">Contato</h2><ul className="flex flex-col gap-3.5 text-[14px]">
            <li className="flex items-start gap-3"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" /><span><span className="num block">{n.whatsapp ? numeroLegivel(n.whatsapp) : "Sem WhatsApp"}</span>{n.semWhatsapp && <span className="text-[12px] text-erro">número sem WhatsApp</span>}{n.telefone && n.telefone !== n.whatsapp && <span className="block text-[12px] text-tinta-3">Maps: {n.telefone}</span>}</span></li>
            {n.endereco && <li className="flex items-start gap-3"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" />{n.linkMaps ? <a href={n.linkMaps} target="_blank" rel="noreferrer" className="hover:underline">{n.endereco}</a> : <span>{n.endereco}</span>}</li>}
            <li className="flex items-start gap-3"><Globe className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" />{n.site ? <a href={n.site} target="_blank" rel="noreferrer" className="truncate hover:underline">{n.site.replace(/^https?:\/\//, "")}</a> : <span className="font-semibold">Sem site: oportunidade</span>}</li>
            {n.instagram && <li className="flex items-start gap-3"><AtSign className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" /><span>{n.instagram}</span></li>}
          </ul>{n.observacoes && <p className="mt-4 rounded-xl bg-rebaixo/60 px-3.5 py-3 text-[14px] text-tinta-2">{n.observacoes}</p>}</section>

          {n.cobrancas.length > 0 && <section className="caixa overflow-hidden"><h2 className="border-b border-linha px-5 py-3.5 text-[17px]">Cobranças</h2><ul className="divide-y divide-linha">{n.cobrancas.map((cobranca) => <li key={cobranca.id} className="flex items-center gap-3 px-5 py-3 text-[14px]"><span className="min-w-0 flex-1 truncate">{cobranca.titulo}</span><span className="num">{brl(cobranca.valor)}</span><span className={`selo ${cobranca.status === "PAGA" ? "selo-ok" : cobranca.status === "CANCELADA" ? "selo-erro" : "selo-alerta"}`}>{cobranca.status.toLowerCase()}</span><Copiar texto={`${base}/pagar/${cobranca.token}`} rotulo="Link" /></li>)}</ul></section>}

          <Expansivel icone="usuario" titulo="Editar dados" resumo="Nome, WhatsApp, cidade, endereço, site"><Form acao={editarNegocio.bind(null, n.id)} fecharAoSalvar className="grid gap-3">
            <Campo rotulo="Nome"><input name="nome" defaultValue={n.nome} className="campo" required /></Campo><div className="grid gap-3 sm:grid-cols-2"><Campo rotulo="WhatsApp"><input name="whatsapp" defaultValue={n.whatsapp ?? ""} className="campo num" /></Campo><Campo rotulo="Cidade"><CampoCidade valor={n.cidade ?? ""} /></Campo><Campo rotulo="Categoria"><input name="categoria" defaultValue={n.categoria ?? ""} className="campo" /></Campo><Campo rotulo="Instagram"><input name="instagram" defaultValue={n.instagram ?? ""} className="campo" /></Campo></div>
            <Campo rotulo="Endereço"><input name="endereco" defaultValue={n.endereco ?? ""} className="campo" /></Campo><Campo rotulo="Site"><input name="site" defaultValue={n.site ?? ""} className="campo" /></Campo><Campo rotulo="Observações"><textarea name="observacoes" defaultValue={n.observacoes ?? ""} rows={3} className="campo" /></Campo><div><Enviar>Salvar</Enviar></div>
          </Form></Expansivel>
          <Expansivel icone="escudo" titulo="Zona de perigo" resumo="Apagar o negócio e tudo dele" acao="Abrir"><form action={apagarNegocio.bind(null, n.id)}><Confirmar texto="Apagar de vez? Clique de novo">Apagar negócio</Confirmar></form></Expansivel>
          <p className="text-[12px] text-tinta-3">Origem: {n.origem} · criado {dataHora(n.criadoEm)}</p>
        </div>
      </div>
    </>
  )}</div>;
}
