"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";

import { iniciarProspeccao, liberarProspeccao } from "@/services/operations";

export function IniciarProspeccao({ id, emAndamento = false, compacto = false }: { id: string; emAndamento?: boolean; compacto?: boolean }) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  async function iniciar() {
    setCarregando(true);
    setErro("");
    try {
      await iniciarProspeccao(id);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível iniciar a prospecção.");
      setCarregando(false);
    }
  }

  const travado = emAndamento || carregando;
  return (
    <div className={compacto ? "min-w-[132px]" : "w-full"}>
      <button
        type="button"
        onClick={iniciar}
        disabled={travado}
        aria-busy={carregando || emAndamento}
        title="A IA envia uma mensagem e aguarda a resposta. Não há mensagens automáticas de acompanhamento."
        className={`${compacto ? "btn btn-acao btn-sm" : "btn btn-linha btn-sm w-full justify-center"} disabled:cursor-wait disabled:opacity-60`}
      >
        <Send className="h-3.5 w-3.5" aria-hidden />
        {emAndamento ? "Verificando envio…" : carregando ? "Preparando…" : "Iniciar prospecção"}
      </button>
      {emAndamento && <p className="mt-1 text-[11px] leading-snug text-alerta" role="status">Confira a conversa antes de tentar de novo.</p>}
      {erro && <p className="mt-1 text-[11px] leading-snug text-erro" role="alert">{erro}</p>}
    </div>
  );
}

export function LiberarProspeccao({ id }: { id: string }) {
  const [armado, setArmado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!armado) return;
    const timer = window.setTimeout(() => setArmado(false), 5000);
    return () => window.clearTimeout(timer);
  }, [armado]);

  async function confirmar() {
    if (!armado) {
      setArmado(true);
      setErro("");
      return;
    }
    setCarregando(true);
    try {
      await liberarProspeccao(id);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível liberar a tentativa.");
      setCarregando(false);
      setArmado(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn btn-fantasma btn-sm text-alerta" onClick={confirmar} disabled={carregando}>
        {carregando ? "Liberando…" : armado ? "Confirmar liberação" : "Liberar nova tentativa"}
      </button>
      {erro && <p role="alert" className="mt-1 text-[12px] text-erro">{erro}</p>}
    </div>
  );
}
