"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Enviar } from "@/components/client";
import { Icone } from "@/components/icons";

export function ConfirmarExclusaoCobranca({
  nome,
  excluir,
}: {
  nome: string;
  excluir: () => Promise<void>;
}) {
  const [aberta, setAberta] = useState(false);
  const [montado, setMontado] = useState(false);
  const id = useId();
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);

  const fechar = useCallback(() => {
    setAberta(false);
    gatilho.current?.focus();
  }, []);

  useEffect(() => setMontado(true), []);
  useEffect(() => {
    if (!aberta) return;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelar.current?.focus();

    const tratarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fechar();
        return;
      }
      if (evento.key !== "Tab") return;

      const botoes = painel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
      const primeiro = botoes?.item(0);
      const ultimo = botoes && botoes.length ? botoes.item(botoes.length - 1) : null;
      if (evento.shiftKey && document.activeElement === primeiro) {
        evento.preventDefault();
        ultimo?.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primeiro?.focus();
      }
    };

    document.addEventListener("keydown", tratarTecla);
    return () => {
      document.removeEventListener("keydown", tratarTecla);
      document.body.style.overflow = overflowAnterior;
    };
  }, [aberta, fechar]);

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-tinta-3 transition-colors hover:bg-erro-suave hover:text-erro focus-visible:bg-erro-suave focus-visible:text-erro"
        aria-label={`Excluir cobrança cancelada: ${nome}`}
        title="Excluir cobrança cancelada"
        aria-haspopup="dialog"
        aria-expanded={aberta}
        aria-controls={aberta ? id : undefined}
        onClick={() => setAberta(true)}
      >
        <Icone nome="excluir" className="h-[17px] w-[17px]" />
      </button>
      {montado && aberta && createPortal(
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <button
            type="button"
            className="absolute inset-0 cursor-pointer bg-black/50 backdrop-blur-[2px]"
            aria-label="Fechar confirmação de exclusão"
            tabIndex={-1}
            onClick={fechar}
          />
          <section
            ref={painel}
            id={id}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-titulo`}
            aria-describedby={`${id}-descricao`}
            className="relative w-full max-w-[420px] rounded-[20px] border border-linha bg-superficie p-5 shadow-[var(--sombra-gaveta)]"
          >
            <div className="flex items-start gap-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-erro-suave text-erro">
                <Icone nome="excluir" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 id={`${id}-titulo`} className="text-[19px]">Excluir cobrança?</h2>
                <p id={`${id}-descricao`} className="mt-1.5 break-words text-[14px] text-tinta-3">
                  “{nome}” será removida permanentemente. Essa ação não pode ser desfeita.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button ref={cancelar} type="button" className="btn btn-linha btn-sm cursor-pointer" onClick={fechar}>
                Cancelar
              </button>
              <form action={async () => { await excluir(); fechar(); }}>
                <Enviar className="btn btn-perigo btn-sm cursor-pointer" pendente="Excluindo…">Excluir cobrança</Enviar>
              </form>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
