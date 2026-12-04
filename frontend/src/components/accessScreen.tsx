import type { ReactNode } from "react";

import { Mascote } from "@/components/mascot";

const COLUNAS = [
  { nome: "Encontrado", itens: ["Barbearia Navalha", "Studio Íris", "Pet Feliz"] },
  { nome: "Prévia pronta", itens: ["Clínica Vitta", "Ateliê Jo"] },
  { nome: "Respondeu", itens: ["Corte & Cia"] },
  { nome: "Fechado", itens: ["Dr. Paulo Mendes"] },
];

/** Tela única de acesso: identidade e fluxo de trabalho de um lado, formulário do outro. */
export function TelaAcesso({ nomeSistema, titulo, sub, children }: { nomeSistema: string; titulo: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-[100svh] lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.85fr)]">
      <aside className="relative hidden overflow-hidden border-r border-linha bg-rebaixo lg:block">
        <div className="absolute inset-0 flex flex-col justify-between p-10 xl:p-12">
          <div>
            <div className="mb-8 flex items-center gap-3">
              <Mascote tamanho={54} ladrilho />
              <span className="display text-[22px] tracking-[-0.035em]">{nomeSistema}</span>
            </div>
            <p className="sobrelinha mb-3">Busca, conversa e resultado</p>
            <p className="display max-w-[18ch] text-[44px] leading-[1.02] xl:text-[56px]">Cada oportunidade, no seu devido lugar.</p>
            <p className="mt-4 max-w-[38ch] text-[16px] leading-relaxed text-tinta-3">Encontre negócios, acompanhe conversas e organize os próximos passos em um só painel.</p>
          </div>
          <div className="grid grid-cols-4 gap-3" aria-hidden>
            {COLUNAS.map((c, i) => (
              <div key={c.nome} className="flex flex-col gap-2">
                <p className="text-[12px] font-medium text-tinta-3">{c.nome}</p>
                {c.itens.map((n) => (
                  <div key={n} className={`rounded-lg border px-3 py-2.5 text-[13px] ${i === 3 ? "border-acao bg-acao text-acao-texto" : "border-linha bg-superficie"}`}>
                    {n}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="text-[13px] text-tinta-3">Busca · Prévias · Conversas · Checkout · Skills · Lista negra · API</p>
        </div>
      </aside>
      <main className="relative flex flex-col bg-[radial-gradient(90%_60%_at_100%_0%,var(--info-suave),transparent_70%),radial-gradient(70%_50%_at_0%_100%,color-mix(in_oklab,var(--info-suave)_70%,transparent),transparent_70%)] px-5 py-8 sm:px-12">
        <div className="flex items-center gap-2.5">
          <Mascote tamanho={38} ladrilho />
          <span className="display text-[21px] tracking-[-0.035em]">{nomeSistema}</span>
        </div>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[34px] leading-[1.05]">{titulo}</h1>
          {sub && <p className="mt-2 text-[14px] text-tinta-3">{sub}</p>}
          <div className="mt-7">{children}</div>
        </div>
        <p className="text-center text-[12px] text-tinta-3">{nomeSistema} · prospecção em um só lugar</p>
      </main>
    </div>
  );
}
