import { ArrowLeft, Bot, CheckCheck, ExternalLink, Mic, Pause, Play, Sparkles, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";

import { apagarAvulsa, enviarNaAvulsa, salvarIa, virarNegocio } from "@/services/conversations";
import { conectarWhatsapp, desconectarWhatsapp, enviarDoPainel, pausarConversa, pausarConversaAvulsa } from "@/services/operations";
import { Atualizar, Enviar, Form } from "@/components/client";
import { Escrever, RolarFim } from "@/components/conversation";
import { Gaveta } from "@/components/drawer";
import { Icone } from "@/components/icons";
import { Avatar, Campo, SeloEtapa } from "@/components/ui";
import { hora, Linha, mesmoDia, Selo } from "@/components/whatsApp";
import { Rascunho } from "@/components/whatsAppClient";
import type { carregarConversas } from "@/backend/application/pages";
import styles from "./conversationsPage.module.css";

type Props = Awaited<ReturnType<typeof carregarConversas>>;

const NOME_ESTADO: Record<string, string> = {
  sem_configuracao: "Sem WhatsApp",
  fora_do_ar: "Serviço fora do ar",
  desconectado: "Desconectado",
  aguardando_qr: "Esperando QR",
  reconectando: "Reconectando",
  conectado: "Conectado",
};

const FILTROS = [
  { id: "todas", nome: "Todas" },
  { id: "novas", nome: "Novas" },
  { id: "ia", nome: "IA" },
  { id: "paradas", nome: "Paradas" },
];

const NOME_IA: Record<string, string> = { anthropic: "Claude", openai: "ChatGPT", google: "Gemini", xai: "Grok", deepseek: "DeepSeek", openrouter: "OpenRouter", compativel: "IA própria", openclaw: "OpenClaw" };
const NOME_ETAPA: Record<string, string> = { ENCONTRADO: "Encontrado", VALIDADO: "Validado", CONTATADO: "Contatado", RESPONDEU: "Respondeu", FECHADO: "Fechado", DESCARTADO: "Descartado" };

function numeroLegivel(raw: string | null | undefined) {
  const digitos = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  const numero = /^\d{10,11}$/.test(digitos) ? `55${digitos}` : digitos;
  const brasileiro = numero.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return brasileiro ? `(${brasileiro[1]}) ${brasileiro[2]}-${brasileiro[3]}` : numero ? `+${numero}` : raw ?? "";
}

export default function ConversasPage(props: Props) {
  const { s, cfg, agente, ia, voz, transcricao, iaHoje, todas, selecionado, avulsaId, f, lista, totalNovas, totalAvulsas, conversa, avulsa, falhaTranscricaoAvulsa, itensNegocio, itensAvulsa, rascunho, envio, base } = props;
  const conectado = s.estado === "conectado";
  const aberta = !!(conversa || avulsa);
  const q = (extra: Record<string, string>) => {
    const parametros = new URLSearchParams({ ...(todas ? { ver: "todas" } : { f }), ...extra });
    return `/conversas?${parametros}`;
  };
  return <div className={styles.conteudo}>{(
    <div className="-mb-24 flex flex-col lg:h-[calc(100svh-80px)]">
      {(s.estado === "aguardando_qr" || s.estado === "reconectando") && <Atualizar segundos={15} />}
      {conectado && <Atualizar segundos={60} />}
      <header className={`mb-5 flex-wrap items-end justify-between gap-4 ${aberta ? "hidden lg:flex" : "flex"}`}>
        <div>
          <p className="sobrelinha mb-2">Operação</p>
          <h1 className="text-[30px] leading-none sm:text-[36px]">Conversas</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`selo h-9 gap-2 px-3.5 text-[13px] ${conectado ? "selo-ok" : s.estado === "aguardando_qr" ? "selo-alerta" : "selo-erro"}`}>
            <span className={`h-2 w-2 rounded-full ${conectado ? "bg-ok" : s.estado === "aguardando_qr" ? "bg-alerta" : "bg-erro"}`} />
            {NOME_ESTADO[s.estado]}
            {s.numero && <span className="num opacity-80">{s.numero}</span>}
          </span>
          <Gaveta rotulo="WhatsApp" icone="qr" botao="btn btn-linha" titulo="Conexão do WhatsApp" descricao={s.provedor ? `Provedor: ${s.provedor}. Troque em Conexões.` : "Escolha um provedor em Conexões."}>
            <div className="flex flex-col items-start gap-4">
              {s.detalhe && <p className="text-[14px] text-tinta-3">{s.detalhe}</p>}
              {s.qr ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.qr} alt="QR code do WhatsApp" width={280} height={280} className="rounded-2xl border border-linha bg-white p-3" />
                  <p className="text-[14px] text-tinta-2">No celular: WhatsApp → Aparelhos conectados → Conectar aparelho.</p>
                </>
              ) : conectado ? (
                <p className="text-[15px]">Tudo certo: o número está conectado.</p>
              ) : null}
              {s.estado === "sem_configuracao" ? (
                <Link href="/conexoes?g=whatsapp" className="btn btn-acao">
                  Escolher provedor
                </Link>
              ) : conectado ? (
                <form action={desconectarWhatsapp}>
                  <button className="btn btn-linha">Desconectar este número</button>
                </form>
              ) : s.estado !== "fora_do_ar" ? (
                <Form acao={conectarWhatsapp}>
                  <Enviar pendente="Pedindo o QR…">{s.qr ? "Gerar outro QR" : "Mostrar o QR code"}</Enviar>
                </Form>
              ) : null}
            </div>
          </Gaveta>
          <Link href="/travas" className="btn btn-linha" title="Cada trava liga e desliga sozinha">
            <Icone nome="cadeado" />
            Travas
          </Link>
          <Gaveta
            rotulo={
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                IA{agente.modo !== "desligado" && ia ? <span className={`h-2 w-2 rounded-full ${agente.modo === "automatico" ? "bg-ok" : "bg-alerta"}`} /> : null}
              </span>
            }
            icone={null}
            botao="btn btn-linha"
            titulo="IA nas conversas"
            largura={540}
            descricao={ia ? `Escreve com ${NOME_IA[ia] ?? ia}. Hoje: ${iaHoje._count._all} mensagens, ${(iaHoje._sum.tokens ?? 0).toLocaleString("pt-BR")} tokens.` : "Nenhuma IA conectada ainda."}
          >
            {!ia ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-[14px] text-tinta-2">Conecte Claude, ChatGPT, Gemini, Grok, DeepSeek, OpenRouter ou qualquer IA compatível. Cada um usa a chave que quiser.</p>
                <Link href="/conexoes?g=ia" className="btn btn-acao">
                  Conectar uma IA
                </Link>
              </div>
            ) : (
              <Form acao={salvarIa} fecharAoSalvar className="flex flex-col gap-5">
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-[13px] font-semibold text-tinta-2">Quando chega uma mensagem</legend>
                  {[
                    { id: "desligado", t: "Desligada", d: "Só quando você pedir pelo botão de IA na caixa de mensagem." },
                    { id: "rascunho", t: "Rascunho", d: "A IA prepara respostas para aprovação nas conversas vinculadas à esteira." },
                    { id: "automatico", t: "Automática", d: "Responde sozinha, 24 h, dentro das travas e da lista negra." },
                  ].map((o) => (
                    <label key={o.id} className="flex items-start gap-3 rounded-xl border border-linha p-3.5 text-[14px] has-[:checked]:border-acao has-[:checked]:bg-acao-suave">
                      <input type="radio" name="modo" value={o.id} defaultChecked={agente.modo === o.id} className="mt-1 accent-[var(--acao)]" />
                      <span>
                        <span className="font-semibold">{o.t}</span>
                        <span className="block text-[13px] text-tinta-3">{o.d}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <Campo rotulo="Informações e regras em comum" dica="Quem atende, o que você oferece e o que a IA pode prometer. Vale para os dois fluxos.">
                  <textarea name="instrucoesComuns" rows={3} maxLength={6000} className="campo text-[14px]" defaultValue={agente.instrucoesComuns} />
                </Campo>
                <Campo rotulo="Prospecção ativa" dica="Como seguir quando o contato responde à abordagem iniciada pela sua equipe.">
                  <textarea name="instrucoes" rows={5} maxLength={6000} className="campo text-[14px]" defaultValue={agente.instrucoes} />
                </Campo>
                <Campo rotulo="Atendimento receptivo" dica="Como atender quem chamou primeiro. Se deixar em branco, a IA responde ao pedido com o que souber e faz uma pergunta quando precisar de contexto.">
                  <textarea name="instrucoesReceptivo" rows={5} maxLength={6000} className="campo text-[14px]" defaultValue={agente.instrucoesReceptivo} />
                </Campo>
                <Campo rotulo="Responder em áudio" dica={voz ? "Usa a voz ligada em Conexões → Voz." : "Conecte uma voz em Conexões → Voz (a grátis não pede chave)."}>
                  <select name="voz" defaultValue={agente.voz} disabled={!voz} className="campo">
                    <option value="nunca">Nunca, só texto</option>
                    <option value="espelhar">Quando o lead mandar áudio</option>
                    <option value="sempre">Sempre</option>
                  </select>
                </Campo>
                <p className="text-[13px] text-tinta-3">
                  Limites por conversa e por dia, espera antes de responder, horário e teto de gasto ficam em{" "}
                  <Link href="/travas" className="link">
                    Travas
                  </Link>
                  .
                </p>
                <p className="text-[13px] text-tinta-3">A IA também responde saudações, menus, confirmações e avisos automáticos para chegar à pessoa responsável. Não escolhe opções nem fornece dados pelo contato e não repete a resposta a uma mensagem automática idêntica. Pedidos para parar ou falar com uma pessoa pausam a conversa.</p>
                <Enviar className="btn btn-acao btn-lg">Salvar</Enviar>
              </Form>
            )}
          </Gaveta>
        </div>
      </header>

      {(cfg.pausado || cfg.somenteTeste || (!transcricao && conectado)) && (
        <p className={`mb-4 flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-tinta-3 ${aberta ? "hidden lg:flex" : "flex"}`}>
          <Icone nome="escudo" className="h-4 w-4 text-alerta" />
          {cfg.pausado && <span>Prospecção automática pausada.</span>}
          {cfg.somenteTeste && <span>Modo teste: prospecção só envia para {cfg.numerosTeste.length ? `${cfg.numerosTeste.length} ${cfg.numerosTeste.length === 1 ? "número" : "números"} de teste` : "números de teste (nenhum cadastrado)"}. Respostas seguem a configuração da IA.</span>}
          {!transcricao && (
            <Link href="/conexoes?g=transcricao" className="link">
              Áudios chegam sem texto: ligar transcrição
            </Link>
          )}
        </p>
      )}

      <div className={`caixa grid overflow-hidden lg:min-h-0 lg:flex-1 lg:grid-cols-[clamp(320px,25vw,420px)_minmax(0,1fr)] ${aberta ? "h-[calc(100svh-96px)] lg:h-auto" : "min-h-[70svh]"}`}>
        {/* lista */}
        <aside className={`flex min-h-0 flex-col border-linha lg:border-r ${aberta ? "hidden lg:flex" : "flex"}`}>
          <div className="flex items-center gap-1 border-b border-linha p-2">
            <Link href="/conversas" className={`flex-1 rounded-lg px-2 py-2 text-center text-[13px] font-semibold ${!todas ? "bg-[var(--wa-acao)]/10 text-tinta" : "text-tinta-3 hover:bg-rebaixo"}`}>
              Prospecção{totalNovas ? <span className="num ml-1.5 rounded-full bg-[var(--wa-acao)] px-1.5 text-[11px] text-[var(--wa-acao-texto)]">{totalNovas}</span> : null}
            </Link>
            <Link href="/conversas?ver=todas" title="Todas as conversas do número, inclusive de quem não está na esteira" className={`flex-1 rounded-lg px-2 py-2 text-center text-[13px] font-semibold ${todas ? "bg-[var(--wa-acao)]/10 text-tinta" : "text-tinta-3 hover:bg-rebaixo"}`}>
              Todas as conversas{totalAvulsas ? <span className="num ml-1.5 text-[11px] opacity-70">+{totalAvulsas}</span> : null}
            </Link>
          </div>
          {!todas && (
            <nav className="flex gap-1 border-b border-linha px-2 py-1.5" aria-label="Filtro">
              {FILTROS.map((x) => (
                <Link key={x.id} href={`/conversas?f=${x.id}${selecionado ? `&n=${selecionado}` : ""}`} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${f === x.id ? "bg-[var(--wa-selecionado)] text-tinta" : "text-tinta-3 hover:bg-rebaixo"}`}>
                  {x.nome}
                </Link>
              ))}
            </nav>
          )}
          <ul className="min-h-0 flex-1 overflow-y-auto rolagem-wa">
            {lista.length === 0 && (
              <li className="px-5 py-10 text-center text-[14px] text-tinta-3">
                {todas ? "Ainda não chegou mensagem de fora da esteira. As novas aparecem aqui assim que chegarem." : "Nenhuma conversa aqui."}
              </li>
            )}
            {lista.map((x) => {
              const sel = x.avulsa ? x.chave === `a-${avulsaId}` : x.chave === `n-${selecionado}`;
              const novo = x.naoLidas > 0;
              return (
                <li key={x.chave}>
                  <Link href={x.href} className={`flex items-center gap-3 px-3.5 transition-colors ${sel ? "bg-[var(--wa-selecionado)]" : "hover:bg-[var(--wa-hover)]"}`}>
                    <Avatar nome={x.nome} tamanho={46} />
                    <span className="min-w-0 flex-1 border-b border-linha/70 py-3">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[15.5px] font-medium">{x.nome}</span>
                          {x.avulsa && <span className="selo shrink-0 px-1.5 py-0 text-[10px]">fora da esteira</span>}
                        </span>
                        <span className={`num shrink-0 text-[12px] ${novo ? "font-semibold text-[var(--wa-ok)]" : "text-tinta-3"}`}>{mesmoDia(x.em, new Date()) ? hora(x.em) : x.em.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5">
                        {x.nossa && <CheckCheck className="h-4 w-4 shrink-0 text-[var(--wa-check)]" />}
                        {x.audio && <span role="img" aria-label="Áudio" className="shrink-0"><Mic className="h-3.5 w-3.5 text-tinta-3" aria-hidden /></span>}
                        {x.automatica && <Bot className="h-3.5 w-3.5 shrink-0 text-[var(--wa-auto)]" aria-label="resposta automática" />}
                        <span className={`min-w-0 flex-1 truncate text-[13.5px] ${novo ? "text-tinta" : "text-tinta-3"}`}>{x.previa}</span>
                        {x.rascunho && <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--wa-ia)]" aria-label="rascunho da IA" />}
                        {x.pausada && <Pause className="h-3.5 w-3.5 shrink-0 text-alerta" aria-label="parada" />}
                        {novo && <span className="num grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--wa-acao)] px-1.5 text-[11px] font-bold text-[var(--wa-acao-texto)]">{x.naoLidas}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* conversa */}
        <section className={`min-h-0 flex-col ${aberta ? "flex" : "hidden lg:flex"}`}>
          {conversa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href={q({})} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label="Voltar">
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Avatar nome={conversa.nome} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{conversa.nome}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-tinta-3">
                    <span className="num">{numeroLegivel(conversa.whatsapp)}</span>
                    <SeloEtapa etapa={conversa.etapa} nome={NOME_ETAPA[conversa.etapa] ?? conversa.etapa} />
                    {conversa.naoContatar && <span className="selo selo-erro">Não contatar</span>}
                    {conversa.respostaAutomatica && <span className="text-[var(--wa-auto)]">tem robô de atendimento</span>}
                  </p>
                </div>
                {!conversa.naoContatar && <form action={pausarConversa.bind(null, conversa.id, !conversa.conversaPausada)}>
                  <button className="btn btn-linha btn-sm" title={conversa.conversaPausada ? "Liberar conversa" : "Parar conversa"}>
                    {conversa.conversaPausada ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{conversa.conversaPausada ? "Liberar" : "Parar"}</span>
                  </button>
                </form>}
                <Link href={`/negocios/${conversa.id}`} className="btn btn-linha btn-sm" title="Abrir a ficha">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ficha</span>
                </Link>
              </header>
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  {cfg.somenteTeste && <p className="mx-auto mb-3 w-fit rounded-[8px] bg-[var(--wa-aviso)] px-3 py-1.5 text-center text-[12px] font-semibold text-[var(--wa-aviso-texto)]">Modo teste: só sai mensagem para os números de teste</p>}
                  {itensNegocio.length === 0 && <Selo>Nenhuma mensagem ainda. Mande a primeira.</Selo>}
                  <Linha itens={itensNegocio} extra={rascunho ? <div className="mt-3"><Rascunho id={rascunho.id} texto={rascunho.texto} motivo={rascunho.transcricao} tokens={rascunho.tokens} temVoz={!!voz} /></div> : null} />
                  <RolarFim chave={String(conversa.eventos.length)} />
                </div>
              </div>
              <Escrever
                acao={enviarDoPainel.bind(null, conversa.id)}
                negocioId={conversa.id}
                temIa={!!ia}
                temVoz={!!voz}
                sugestao={conversa.previas[0] ? `Ex.: Fiz uma prévia do site de vocês: ${base}/p/${conversa.previas[0].slug}` : undefined}
                bloqueio={envio && !envio.pode && ["conversa_parada", "nao_contatar", "prospeccao_em_andamento", "descartado", "sem_whatsapp", "modo_teste"].includes(envio.motivo ?? "") ? envio.mensagem : null}
              />
            </>
          ) : avulsa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href="/conversas?ver=todas" className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label="Voltar">
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Avatar nome={avulsa.nome || avulsa.telefone || "?"} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{avulsa.nome || numeroLegivel(avulsa.telefone) || avulsa.jid.split("@")[0]}</p>
                  <p className="text-[12px] text-tinta-3">
                    <span className="num">{numeroLegivel(avulsa.telefone) || avulsa.jid}</span> · fora da esteira
                  </p>
                </div>
                <form action={pausarConversaAvulsa.bind(null, avulsa.id, !avulsa.conversaPausada)}>
                  <button className="btn btn-linha btn-sm" title={avulsa.conversaPausada ? "Liberar IA nesta conversa" : "Pausar IA nesta conversa"}>
                    {avulsa.conversaPausada ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{avulsa.conversaPausada ? "Liberar" : "Pausar"}</span>
                  </button>
                </form>
                <Gaveta rotulo={<span className="flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" /><span className="hidden sm:inline">Pôr na esteira</span></span>} icone={null} botao="btn btn-acao btn-sm" titulo="Pôr na esteira" descricao="Vira um negócio, com toda a conversa junto. A partir daí entra nas travas, na IA e no funil.">
                  <Form acao={virarNegocio.bind(null, avulsa.id)} className="flex flex-col gap-4">
                    <Campo rotulo="Nome do negócio">
                      <input name="nome" defaultValue={avulsa.nome ?? ""} className="campo" placeholder="Como o negócio se chama" />
                    </Campo>
                    <Enviar>Criar negócio</Enviar>
                  </Form>
                </Gaveta>
                <form action={apagarAvulsa.bind(null, avulsa.id)}>
                  <button className="btn btn-linha btn-sm" title="Tirar da lista (não apaga no WhatsApp)" aria-label="Tirar da lista">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </form>
              </header>
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  {avulsa.conversaPausada ? (
                    <p className="mx-auto mb-3 w-fit max-w-full rounded-lg bg-[var(--wa-aviso)] px-3 py-2 text-center text-[12px] text-[var(--wa-aviso-texto)]">
                      {falhaTranscricaoAvulsa ? `${falhaTranscricaoAvulsa} A IA foi pausada. Confira o áudio recebido e responda manualmente; libere a conversa para retomar respostas automáticas.` : "IA pausada nesta conversa. Libere para retomar respostas automáticas."}
                    </p>
                  ) : <Selo>Fora da esteira. A IA pode responder automaticamente se estiver ligada em Conversas → IA; as travas e a lista negra valem.</Selo>}
                  <Linha itens={itensAvulsa} />
                  <RolarFim chave={String(itensAvulsa.length)} />
                </div>
              </div>
              <Escrever acao={enviarNaAvulsa.bind(null, avulsa.id)} conversaId={avulsa.id} temVoz={!!voz} />
            </>
          ) : (
            <div className="m-auto flex max-w-[360px] flex-col items-center gap-3 px-6 py-16 text-center">
              <span className="icone-chip h-14 w-14 rounded-2xl">
                <Icone nome="conversas" className="h-6 w-6" />
              </span>
              <p className="display text-[20px]">Escolha uma conversa</p>
              <p className="text-[14px] text-tinta-3">
                As respostas novas ficam com o marcador monocromático. Áudio chega com o texto embaixo, resposta automática ganha etiqueta, e o ícone <Sparkles className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> identifica o que a IA escreveu.
              </p>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                <Link href="/esteira" className="btn btn-linha">
                  Abrir a esteira
                </Link>
                <Link href="/conversas?ver=todas" className="btn btn-linha">
                  Ver todas as conversas
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )}</div>;
}
