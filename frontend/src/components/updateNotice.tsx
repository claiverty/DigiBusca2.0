import { useEffect, useState } from "react";

const VERSAO_DESTA_TELA = process.env.NEXT_PUBLIC_RELEASE_VERSION ?? "local";
const INTERVALO_VERIFICACAO_MS = 60_000;

export function AvisoAtualizacao() {
  const [versaoNova, setVersaoNova] = useState<string | null>(null);
  const [versaoDispensada, setVersaoDispensada] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    let consultando = false;

    const verificar = async () => {
      if (!ativo || document.visibilityState !== "visible" || consultando) return;
      consultando = true;
      try {
        const resposta = await fetch(`/_digibusca/version?v=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!resposta.ok) return;
        const dados = (await resposta.json()) as { version?: unknown };
        if (typeof dados.version !== "string" || !dados.version || dados.version === VERSAO_DESTA_TELA) return;
        if (ativo) setVersaoNova(dados.version);
      } catch {
        // A consulta é opcional; falhas de rede não devem afetar o painel.
      } finally {
        consultando = false;
      }
    };

    const verificarAoVoltar = () => {
      if (document.visibilityState === "visible") void verificar();
    };

    void verificar();
    const intervalo = window.setInterval(() => void verificar(), INTERVALO_VERIFICACAO_MS);
    window.addEventListener("focus", verificarAoVoltar);
    document.addEventListener("visibilitychange", verificarAoVoltar);

    return () => {
      ativo = false;
      window.clearInterval(intervalo);
      window.removeEventListener("focus", verificarAoVoltar);
      document.removeEventListener("visibilitychange", verificarAoVoltar);
    };
  }, []);

  if (!versaoNova || versaoNova === versaoDispensada) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 z-[1000] ml-auto w-auto max-w-[420px] rounded-2xl border border-linha bg-superficie p-4 text-tinta shadow-xl sm:right-5 sm:inset-x-auto"
      style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-acao-suave text-[20px] leading-none text-acao">
          ↻
        </span>
        <div className="min-w-0 flex-1">
          <p className="display text-[16px]">Nova versão do DigiBusca</p>
          <p className="mt-1 text-[13px] text-tinta-3">Atualize a página para carregar as mudanças.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-acao" onClick={() => window.location.reload()}>
              Atualizar agora
            </button>
            <button type="button" className="btn btn-fantasma" onClick={() => setVersaoDispensada(versaoNova)}>
              Depois
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
