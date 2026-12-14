"use client";

import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState, useTransition } from "react";

import { moverCartao } from "@/services/operations";
import { Avatar } from "@/components/ui";
import { IniciarProspeccao } from "@/components/startProspecting";
import { ETAPAS } from "@/backend/domain/stages";

export type Cartao = { id: string; nome: string; cidade: string | null; etapa: string; ultimo: string | null; quando: string; valor: string | null; alerta: string | null; prospeccaoEmAndamento: boolean; prospeccaoAviso: string | null; naoContatar?: boolean };

/** Esteira: arrasta o cartão entre colunas (no celular, troca pela lista de etapas). */
export function Quadro({ cartoes }: { cartoes: Cartao[] }) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const [lista, setLista] = useState(cartoes);
  const [sobre, setSobre] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const COR: Record<string, string> = { ENCONTRADO: "var(--tinta-3)", VALIDADO: "var(--tinta-2)", CONTATADO: "var(--alerta)", RESPONDEU: "var(--acao)", FECHADO: "var(--ok)", DESCARTADO: "var(--erro)" };
  const temFila = lista.some((c) => c.etapa === "VALIDADO");

  useEffect(() => setLista(cartoes), [cartoes]);
  useEffect(() => {
    if (!temFila) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void router.replace(router.asPath, undefined, { scroll: false });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [router, temFila]);

  const soltar = (id: string, etapa: string) => {
    const antes = lista.find((c) => c.id === id);
    if (!antes || antes.etapa === etapa || salvando) return;
    setLista((atual) => atual.map((c) => (c.id === id ? { ...c, etapa } : c)));
    iniciar(async () => {
      setErro("");
      try {
        await moverCartao(id, etapa);
      } catch (falha) {
        setLista((atual) => atual.map((c) => (c.id === id ? { ...c, etapa: antes.etapa } : c)));
        setErro(falha instanceof Error ? falha.message : "Não foi possível mover o negócio.");
      }
    });
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
      {erro && <p role="alert" className="mb-2 text-sm text-erro">{erro}</p>}
      <div className="escalonado grid min-w-[1104px] grid-cols-6 gap-3">
        {ETAPAS.map((e) => {
          const daqui = lista.filter((c) => c.etapa === e.id);
          if (e.id === "VALIDADO") daqui.reverse();
          return (
            <section
              key={e.id}
              aria-label={e.nome}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                soltar(ev.dataTransfer.getData("text/plain"), e.id);
              }}
              className={`flex min-w-0 [overflow-wrap:anywhere] min-h-[64vh] flex-col rounded-[16px] border p-2.5 transition-colors ${sobre === e.id ? "border-acao bg-acao-suave" : "border-transparent bg-rebaixo/60"}`}
            >
              <header className="flex items-center justify-between px-1.5 pb-3 pt-1.5">
                <h2 className="flex items-center gap-2 text-[14px]">
                  <span className="h-2 w-2 rounded-full" style={{ background: COR[e.id] }} />
                  {e.nome}
                </h2>
                <span className="num rounded-full bg-superficie px-2 text-[12px] leading-5 text-tinta-2">{daqui.length}</span>
              </header>
              <ol className="flex flex-col gap-2">
                {daqui.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(ev) => ev.dataTransfer.setData("text/plain", c.id)}
                    className="group cursor-grab rounded-[12px] border border-linha bg-superficie p-3 shadow-[var(--sombra)] transition-shadow hover:shadow-[var(--sombra-alta)] active:cursor-grabbing"
                  >
                    <div className="flex items-start gap-2.5">
                      <Avatar nome={c.nome} tamanho={28} />
                      <div className="min-w-0">
                        <Link href={`/negocios/${c.id}`} title={c.nome} className="line-clamp-2 text-[14px] font-semibold leading-snug hover:underline">
                          {c.nome}
                        </Link>
                        {c.cidade && <p className="text-[12px] text-tinta-3">{c.cidade}</p>}
                      </div>
                    </div>
                    {c.valor && <p className="num mt-1 text-[13px]">{c.valor}</p>}
                    {c.naoContatar && c.etapa !== "DESCARTADO" && <p className="mt-1 text-[12px] text-erro">Não contatar</p>}
                    {c.alerta && <p className="mt-1 text-[12px] text-alerta">{c.alerta}</p>}
                    {c.ultimo && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-tinta-2">{c.ultimo}</p>}
                    {c.etapa === "ENCONTRADO" && c.prospeccaoEmAndamento && <div className="mt-2"><IniciarProspeccao id={c.id} emAndamento /></div>}
                    {c.etapa === "ENCONTRADO" && !c.alerta && !c.prospeccaoEmAndamento && <div className="mt-2"><IniciarProspeccao id={c.id} /></div>}
                    {c.etapa === "VALIDADO" && (
                      <div className="mt-2">
                        <p className="text-[12px] text-tinta-2">{c.prospeccaoEmAndamento ? "Verificando envio. Confira na conversa." : c.prospeccaoAviso ?? "Aguardando a vez na fila"}</p>
                        {!c.prospeccaoEmAndamento && <button type="button" className="btn btn-fantasma btn-sm" onClick={() => soltar(c.id, "ENCONTRADO")}>Retirar da fila</button>}
                      </div>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap text-[11px] text-tinta-3">{c.quando}</span>
                      <select
                        aria-label="Mover para"
                        value={c.etapa}
                        disabled={salvando || c.prospeccaoEmAndamento}
                        onChange={(ev) => soltar(c.id, ev.target.value)}
                        className="min-w-0 max-w-[110px] rounded border border-linha bg-superficie px-1 py-0.5 text-[11px] text-tinta-2 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
                      >
                        {ETAPAS.map((x) => (
                          <option key={x.id} value={x.id} disabled={(x.id === "VALIDADO" && c.etapa !== "ENCONTRADO" && c.etapa !== "VALIDADO") || (x.id === "CONTATADO" && c.etapa === "VALIDADO")}>
                            {x.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
