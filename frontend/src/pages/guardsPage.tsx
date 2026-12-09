import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ajustarTrava, ligarTrava } from "@/services/guards";
import { Enviar, Form } from "@/components/client";
import { Icone, type NomeIcone } from "@/components/icons";
import { Interruptor } from "@/components/toggle";
import { Cabecalho, Campo } from "@/components/ui";
import type { carregarTravas } from "@/backend/application/pages";
import styles from "./guardsPage.module.css";

type Props = Awaited<ReturnType<typeof carregarTravas>>;
type TravaId = keyof Props["t"];

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const brl = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Cartao({ id, ligado, titulo, texto, icone, agora, children }: { id: TravaId; ligado: boolean; titulo: string; texto: string; icone: NomeIcone; agora?: ReactNode; children?: ReactNode }) {
  return <section className={`caixa flex flex-col p-5 transition-colors ${ligado ? "" : "bg-rebaixo/40"}`}>
    <header className="flex items-start gap-3"><span className={`icone-chip ${ligado ? "" : "opacity-50"}`}><Icone nome={icone} className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h3 className="text-[16px]">{titulo}</h3><p className="mt-0.5 text-[13px] leading-snug text-tinta-3">{texto}</p></div><Interruptor ligado={ligado} acao={ligarTrava.bind(null, id, !ligado)} rotulo={`${ligado ? "Desligar" : "Ligar"} ${titulo}`} /></header>
    {agora && <p className={`mt-3 rounded-lg px-3 py-2 text-[13px] ${ligado ? "bg-acao-suave text-tinta-2" : "bg-rebaixo text-tinta-3"}`}>{agora}</p>}
    {children && <Form acao={ajustarTrava.bind(null, id)} className={`mt-4 flex flex-col gap-3 border-t border-linha pt-4 ${ligado ? "" : "opacity-60"}`}>{children}<Enviar className="btn btn-linha btn-sm self-start">Salvar</Enviar></Form>}
  </section>;
}

function Fixa({ titulo, texto }: { titulo: string; texto: string }) {
  return <li className="flex items-start gap-3 rounded-xl border border-dashed border-linha-forte p-4"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-tinta-3" /><span><span className="block text-[14px] font-semibold">{titulo}</span><span className="block text-[13px] text-tinta-3">{texto}</span></span></li>;
}

export default function TravasPage({ t, hoje, prospectadosHoje, iaHoje, gastoReais, ligadas, noHorario }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho sobre="Operação" titulo="Travas" sub={`Pausa e modo teste controlam a prospecção ativa. Respostas a contatos recebidos continuam conforme o modo da IA; envios manuais passam pela lista negra e pelo modo teste. ${ligadas} de ${Object.keys(t).length} ligadas.`} />

      <h2 className="mb-3 text-[17px]">Envio</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao id="pausa" ligado={t.pausa.ligado} icone="cadeado" titulo="Pausar prospecção automática" texto="Os robôs não iniciam conversas nem enviam mensagens de prospecção. Respostas a contatos que chamarem a equipe podem continuar." agora={t.pausa.ligado ? "Pausado: nenhuma prospecção sai sozinha." : "Prospecção automática liberada."} />
        <Cartao id="modoTeste" ligado={t.modoTeste.ligado} icone="alvo" titulo="Modo teste" texto="A prospecção só envia para os números abaixo. Respostas a contatos não são bloqueadas pelo modo teste; seguem a configuração da IA." agora={t.modoTeste.ligado ? `${t.modoTeste.numeros.length} ${t.modoTeste.numeros.length === 1 ? "número" : "números"} de teste liberados.` : "Desligado: a prospecção pode enviar para qualquer lead."}><Campo rotulo="Números de teste" dica="Um por linha, com DDD."><textarea name="numeros" rows={3} className="campo num text-[14px]" defaultValue={t.modoTeste.numeros.join("\n")} /></Campo></Cartao>
        <Cartao id="limiteDia" ligado={t.limiteDia.ligado} icone="relogio" titulo="Limite por dia" texto="Quantas mensagens automáticas saem por dia, somando agentes e IA." agora={`${hoje} de ${t.limiteDia.valor} hoje.`}><Campo rotulo="Mensagens por dia"><input name="valor" type="number" min={1} max={1000} defaultValue={t.limiteDia.valor} className="campo num" /></Campo></Cartao>
        <Cartao id="prospeccoesDia" ligado={t.prospeccoesDia.ligado} icone="alvo" titulo="Novas prospecções por dia" texto="Cada contato conta uma vez, quando recebe a primeira abordagem. O teto geral de mensagens continua valendo à parte." agora={`${prospectadosHoje} de ${t.prospeccoesDia.valor} contatos iniciados hoje.`}><Campo rotulo="Contatos por dia"><input name="valor" type="number" min={1} max={1000} defaultValue={t.prospeccoesDia.valor} className="campo num" /></Campo></Cartao>
        <Cartao id="espacamento" ligado={t.espacamento.ligado} icone="repetir" titulo="Intervalo entre primeiras mensagens" texto="Espaço aleatório entre um primeiro contato e outro, para não parecer disparo." agora={`Entre ${Math.round(t.espacamento.minSeg / 60)} e ${Math.round(t.espacamento.maxSeg / 60)} min.`}><div className="grid grid-cols-2 gap-3"><Campo rotulo="Mínimo (s)"><input name="minSeg" type="number" min={30} defaultValue={t.espacamento.minSeg} className="campo num" /></Campo><Campo rotulo="Máximo (s)"><input name="maxSeg" type="number" min={30} defaultValue={t.espacamento.maxSeg} className="campo num" /></Campo></div></Cartao>
        <Cartao id="horario" ligado={t.horario.ligado} icone="relogio" titulo="Horário de prospecção" texto="Define quando a prospecção automática pode enviar. Respostas a mensagens recebidas continuam 24 horas. Horário de Brasília." agora={t.horario.ligado ? `${noHorario ? "Agora: dentro do horário de prospecção." : "Agora: fora do horário de prospecção."} ${t.horario.inicio} às ${t.horario.fim}, ${t.horario.dias.map((dia) => DIAS[dia]).join(", ")}.` : "Desligado: a prospecção pode enviar a qualquer hora."}>
          <div className="grid grid-cols-2 gap-3"><Campo rotulo="Das"><input name="inicio" type="time" defaultValue={t.horario.inicio} className="campo num" /></Campo><Campo rotulo="Até"><input name="fim" type="time" defaultValue={t.horario.fim} className="campo num" /></Campo></div>
          <fieldset className="flex flex-wrap gap-1.5"><legend className="mb-1.5 text-[13px] font-semibold text-tinta-2">Dias</legend>{DIAS.map((dia, i) => <label key={dia} className="cursor-pointer rounded-full border border-linha px-3 py-1 text-[13px] has-[:checked]:border-acao has-[:checked]:bg-acao has-[:checked]:text-acao-texto"><input type="checkbox" name="dias" value={i} defaultChecked={t.horario.dias.includes(i)} className="sr-only" />{dia}</label>)}</fieldset>
        </Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">IA nas conversas</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao id="iaPorConversa" ligado={t.iaPorConversa.ligado} icone="conversas" titulo="Mensagens da IA por conversa" texto="Depois disso, no mesmo dia, a IA para e avisa você naquela conversa." agora={`Até ${t.iaPorConversa.valor} por conversa por dia.`}><Campo rotulo="Por conversa, por dia"><input name="valor" type="number" min={1} max={50} defaultValue={t.iaPorConversa.valor} className="campo num" /></Campo></Cartao>
        <Cartao id="iaPorDia" ligado={t.iaPorDia.ligado} icone="robo" titulo="Mensagens da IA por dia" texto="Total da IA no dia, somando todas as conversas." agora={`${iaHoje} de ${t.iaPorDia.valor} hoje.`}><Campo rotulo="Total por dia"><input name="valor" type="number" min={1} max={1000} defaultValue={t.iaPorDia.valor} className="campo num" /></Campo></Cartao>
        <Cartao id="iaAtraso" ligado={t.iaAtraso.ligado} icone="relogio" titulo="Espera antes de responder" texto="A IA espera um tempo aleatório, como gente. Desligada, responde em ~3 s." agora={`Entre ${t.iaAtraso.minSeg} e ${t.iaAtraso.maxSeg} s.`}><div className="grid grid-cols-2 gap-3"><Campo rotulo="Mínimo (s)"><input name="minSeg" type="number" min={5} defaultValue={t.iaAtraso.minSeg} className="campo num" /></Campo><Campo rotulo="Máximo (s)"><input name="maxSeg" type="number" min={5} defaultValue={t.iaAtraso.maxSeg} className="campo num" /></Campo></div></Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">Dinheiro</h2>
      <div className="escalonado mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao id="teto" ligado={t.teto.ligado} icone="dinheiro" titulo="Teto de gasto por dia" texto="Bateu o valor, IA, transcrição e voz paga param até amanhã. A voz grátis continua." agora={<>{"Hoje: "}<strong>{brl(gastoReais)}</strong>{t.teto.ligado ? ` de ${brl(t.teto.reaisDia)}` : ""}. <Link href="/custos" className="link">Ver custos</Link></>}><Campo rotulo="Teto em R$ por dia"><input name="reaisDia" type="number" step="0.5" min={0.5} defaultValue={t.teto.reaisDia} className="campo num" /></Campo></Cartao>
      </div>

      <h2 className="mb-3 text-[17px]">Sempre ligadas</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"><Fixa titulo="Lista negra" texto="Mensagens com termos proibidos são bloqueadas. Áudio só é enviado quando a transcrição pode ser conferida. Edite em Lista negra." /><Fixa titulo="Recusas e pedidos para parar" texto="Recusa comercial vai para Descartado. Pedido explícito para não receber mensagens bloqueia novos envios." /><Fixa titulo="Pediu uma pessoa" texto="Quem pede para falar com gente sai da IA e vem para você." /><Fixa titulo="Robô de atendimento" texto="Resposta automática (menu, ausência) nunca recebe resposta da IA." /></ul>
    </>
  )}</div>;
}
