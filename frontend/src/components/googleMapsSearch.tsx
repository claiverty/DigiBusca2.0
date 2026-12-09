"use client";

import { Check, Globe, MapPin, Phone, Search, Star } from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";

import { adicionarLugar, buscarNoGoogleMapsProgressivo, type BuscaProgressivaEvento } from "@/services/operations";
import { CampoCidade } from "@/components/cityField";
import { Mascote } from "@/components/mascot";
import type { Lugar } from "@/backend/integrations/search";

const SUGESTOES = ["barbearia", "clínica de estética", "pet shop", "dentista", "advogado", "nutricionista", "academia", "restaurante"];

function Buscar({ pending }: { pending: boolean }) {
  return (
    <button type="submit" disabled={pending} className="btn btn-acao btn-lg h-12 shrink-0 px-6">
      <Search className="h-4 w-4" />
      {pending ? "Buscando…" : "Buscar"}
    </button>
  );
}

function Carregando({
  rodando,
  alvo,
  semSite,
  encontrados,
  candidatosVerificados,
}: {
  rodando: boolean;
  alvo: number;
  semSite: boolean;
  encontrados: number;
  candidatosVerificados: number;
}) {
  if (!rodando) return null;
  return (
    <div className="entra mt-8" aria-live="polite">
      <div className="caixa flex items-center gap-5 p-5">
        <Mascote tamanho={encontrados ? 56 : 88} />
        <div>
          <p className="display text-[18px]">Buscando no Google Maps… {encontrados > 0 && `${encontrados}/${alvo} encontrados`}</p>
          <p className="mt-1 text-[14px] text-tinta-3">
            {candidatosVerificados > 0 ? `Já conferi ${candidatosVerificados} lugares. ` : ""}
            {encontrados > 0 ? "Os leads aparecem aqui conforme são encontrados." : `Vou conferir os resultados um por um até encontrar ${alvo} ${semSite ? "leads sem site" : alvo === 1 ? "lead" : "leads"}.`}
          </p>
        </div>
      </div>
      {encontrados === 0 && <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="caixa h-[200px] animate-pulse bg-rebaixo/60" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>}
    </div>
  );
}

export function BuscaGoogleMaps() {
  const [modo, setModo] = useState<"tipo" | "nome">("tipo");
  const [cidade, setCidade] = useState("");
  const [termo, setTermo] = useState("");
  const [limite, setLimite] = useState("5");
  const [semSite, setSemSite] = useState(false);
  const [rodando, setRodando] = useState(false);
  const [lugares, setLugares] = useState<(Lugar & { jaTem: boolean; negocioId: string | null })[]>([]);
  const [mensagem, setMensagem] = useState("");
  const [alvoAtual, setAlvoAtual] = useState(5);
  const [semSiteAtual, setSemSiteAtual] = useState(false);
  const [cidadeDosResultados, setCidadeDosResultados] = useState("");
  const [candidatosVerificados, setCandidatosVerificados] = useState(0);

  async function executarBusca(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rodando) return;
    const formulario = new FormData(event.currentTarget);
    const alvo = modo === "nome" ? 1 : Number(limite);
    const somenteSemSite = semSite && modo === "tipo";
    setLugares([]);
    setMensagem("");
    setCandidatosVerificados(0);
    setAlvoAtual(alvo);
    setSemSiteAtual(somenteSemSite);
    setCidadeDosResultados(cidade);
    setRodando(true);

    const receber = (evento: BuscaProgressivaEvento) => {
      if (evento.tipo === "lead") {
        setLugares((atuais) => {
          const chave = evento.lugar.placeId ?? evento.lugar.nome;
          const indice = atuais.findIndex((lugar) => (lugar.placeId ?? lugar.nome) === chave);
          if (indice < 0) return [...atuais, evento.lugar];
          return atuais.map((lugar, i) => i === indice ? evento.lugar : lugar);
        });
        setCandidatosVerificados(evento.candidatosVerificados);
      } else if (evento.tipo === "progresso") {
        setCandidatosVerificados(evento.candidatosVerificados);
      } else if (evento.tipo === "fim") {
        setCandidatosVerificados(evento.candidatosVerificados);
        if (evento.parcial) {
          const razao = evento.motivoParcial === "fim_da_lista"
            ? "A lista do Maps terminou."
            : evento.motivoParcial === "lista_sem_novos"
              ? "O Maps parou de carregar lugares novos."
              : evento.motivoParcial === "limite_tempo"
                ? "A busca atingiu o limite de tempo."
                : "A lista não trouxe candidatos suficientes.";
          setMensagem(`Encontrei ${evento.lugaresEncontrados} de ${alvo} pedidos após conferir ${evento.candidatosVerificados} lugares. ${razao}`);
        } else if (evento.lugaresEncontrados === 0) {
          setMensagem("Não apareceram resultados para esse termo e cidade. Tente um termo mais amplo.");
        }
      }
    };

    try {
      await buscarNoGoogleMapsProgressivo(formulario, receber);
    } catch (erro) {
      setMensagem(erro instanceof Error ? erro.message : "A busca foi interrompida. Tente novamente.");
    } finally {
      setRodando(false);
    }
  }

  return (
    <form onSubmit={executarBusca}>
      <fieldset disabled={rodando} className="m-0 min-w-0 border-0 p-0">
      <div className="caixa p-2">
        <input type="hidden" name="modo" value={modo} />
        <input type="hidden" name="limite" value={limite} />
        <input type="hidden" name="semSite" value={semSite && modo === "tipo" ? "1" : "0"} />
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <label className="flex min-w-0 flex-[1.4] items-center gap-3 rounded-xl px-4 hover:bg-rebaixo/50 focus-within:bg-rebaixo/50">
            <Search className="h-5 w-5 shrink-0 text-tinta-3" />
            <input name="termo" required value={termo} onChange={(e) => setTermo(e.target.value)} placeholder={modo === "tipo" ? "O que procurar? barbearia, dentista…" : "Nome do negócio"} className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-tinta-3" />
          </label>
          <span className="hidden h-8 w-px bg-linha md:block" />
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-4 hover:bg-rebaixo/50 focus-within:bg-rebaixo/50">
            <MapPin className="h-5 w-5 shrink-0 text-tinta-3" />
            <CampoCidade valor={cidade} aoMudar={setCidade} required placeholder="Cidade (todas do Brasil)" className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-tinta-3" />
          </label>
          <Buscar pending={rodando} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="inline-flex rounded-full border border-linha bg-superficie p-1 text-[13px] font-semibold" role="radiogroup" aria-label="Tipo de busca">
          {(
            [
              ["tipo", "Vários de um tipo"],
              ["nome", "Um pelo nome"],
            ] as const
          ).map(([id, rotulo]) => (
            <button key={id} type="button" role="radio" aria-checked={modo === id} onClick={() => setModo(id)} className={`rounded-full px-3.5 py-1.5 transition-colors ${modo === id ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}>
              {rotulo}
            </button>
          ))}
        </div>
        {modo === "tipo" && (
          <button
            type="button"
            role="switch"
            aria-checked={semSite}
            onClick={() => setSemSite((v) => !v)}
            className={`inline-flex items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3.5 text-[13px] font-semibold transition-colors ${semSite ? "border-acao bg-acao-suave text-acao" : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte"}`}
          >
            <span className={`relative h-5 w-9 rounded-full transition-colors ${semSite ? "bg-acao" : "bg-linha-forte"}`}>
              <span className={`absolute left-0 top-[2px] h-4 w-4 rounded-full shadow-sm transition-transform ${semSite ? "translate-x-[18px] bg-[var(--acao-texto)]" : "translate-x-[2px] bg-white"}`} />
            </span>
            <Globe className="h-3.5 w-3.5" />
            Só sem site
          </button>
        )}
        {modo === "tipo" && (
          <div className="inline-flex items-center gap-1 text-[13px] text-tinta-3">
            Trazer
            {["3", "5", "10", "20"].map((n) => (
              <button key={n} type="button" onClick={() => setLimite(n)} className={`num h-7 min-w-7 rounded-full px-2 font-medium ${limite === n ? "bg-acao-suave text-acao" : "hover:bg-rebaixo"}`}>
                {n}
              </button>
            ))}
          </div>
        )}
      </div>
      {!lugares.length && !rodando && (
        <div className="mt-6 flex flex-wrap gap-2">
          {SUGESTOES.map((s) => (
            <button key={s} type="button" onClick={() => setTermo(s)} className="rounded-full border border-dashed border-linha-forte px-3.5 py-1.5 text-[13px] text-tinta-2 hover:border-acao hover:text-acao">
              {s}
            </button>
          ))}
        </div>
      )}
      </fieldset>
      {mensagem && <p className={`mt-5 text-[14px] ${lugares.length ? "text-tinta-2" : "text-erro"}`} role="status">{mensagem}</p>}
      <Carregando rodando={rodando} alvo={alvoAtual} semSite={semSiteAtual} encontrados={lugares.length} candidatosVerificados={candidatosVerificados} />
      {lugares.length > 0 && (
        <>
          <p className="mb-4 mt-10 text-[14px] text-tinta-3">
            <b className="font-semibold text-tinta">{lugares.length}</b> {lugares.length === 1 ? "lugar encontrado" : "lugares encontrados"} · {lugares.filter((l) => !l.site).length} sem site
          </p>
          <ul className="escalonado grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {lugares.map((l) => (
              <Cartao key={l.placeId ?? l.nome} lugar={l} cidade={cidadeDosResultados} />
            ))}
          </ul>
        </>
      )}
    </form>
  );
}

function Cartao({ lugar, cidade }: { lugar: Lugar & { jaTem: boolean }; cidade: string }) {
  const [rodando, iniciar] = useTransition();
  const [feito, setFeito] = useState<{ id: string } | null>(null);
  const celular = !!lugar.telefone && /9\d{4}[-\s]?\d{4}/.test(lugar.telefone);
  const quente = !lugar.site && (lugar.nota ?? 0) >= 4.5 && celular;
  return (
    <li className={`caixa caixa-viva flex flex-col p-5 ${quente ? "border-acao/50" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="display text-[17px] leading-snug">{lugar.nome}</p>
          <p className="mt-0.5 truncate text-[13px] text-tinta-3">{lugar.categoria}</p>
        </div>
        {lugar.nota !== null && (
          <span className="num inline-flex shrink-0 items-center gap-1 rounded-full bg-rebaixo px-2.5 py-1 text-[13px] font-medium">
            <Star className="h-3.5 w-3.5 fill-current" />
            {lugar.nota.toLocaleString("pt-BR")}
          </span>
        )}
      </div>
      {lugar.endereco && <p className="mt-3 line-clamp-2 text-[13px] text-tinta-2">{lugar.endereco}</p>}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {quente && <span className="selo selo-acao">alvo quente</span>}
        <span className={`selo ${lugar.site ? "" : "selo-ok"}`}>
          <Globe className="h-3 w-3" /> {lugar.site ? "tem site" : "sem site"}
        </span>
        <span className={`selo ${!lugar.telefone ? "selo-erro" : celular ? "" : "selo-alerta"}`}>
          <Phone className="h-3 w-3" /> {!lugar.telefone ? "sem telefone" : celular ? "celular" : "fixo"}
        </span>
      </div>
      <div className="mt-auto pt-5">
        {feito ? (
          <Link href={`/negocios/${feito.id}`} className="btn btn-linha w-full">
            <Check className="h-4 w-4 text-ok" /> Na esteira · abrir
          </Link>
        ) : lugar.jaTem ? (
          <span className="btn btn-linha w-full" aria-disabled="true">
            Já está na esteira
          </span>
        ) : (
          <button
            type="button"
            className="btn btn-acao w-full"
            disabled={rodando}
            onClick={() =>
              iniciar(async () => {
                const r = await adicionarLugar(lugar, cidade);
                if (r?.ok) setFeito({ id: String(r.dados?.id) });
              })
            }
          >
            {rodando ? "Adicionando…" : "Pôr na esteira"}
          </button>
        )}
      </div>
    </li>
  );
}
