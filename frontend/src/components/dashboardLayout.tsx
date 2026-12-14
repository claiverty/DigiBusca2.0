import type { ReactNode } from "react";

import { Menu } from "@/components/menu";
import { sair } from "@/services/access";
import type { carregarPainel } from "@/backend/application/pages";

type DadosPainel = Awaited<ReturnType<typeof carregarPainel>>;

export function PainelLayout({ dados, children, amplo = false }: { dados: DadosPainel; children: ReactNode; amplo?: boolean }) {
  const grupos = [
    {
      nome: "Operação",
      itens: [
        { href: "/", nome: "Visão geral", icone: "visao" as const },
        { href: "/esteira", nome: "Esteira", icone: "esteira" as const },
        { href: "/busca", nome: "Busca", icone: "busca" as const },
        { href: "/conversas", nome: "Conversas", conta: dados.naoLidas, icone: "conversas" as const },
        { href: "/travas", nome: "Travas", icone: "cadeado" as const },
      ],
    },
    {
      nome: "Material",
      itens: [
        { href: "/previas", nome: "Prévias e modelos", icone: "previas" as const },
        { href: "/skills", nome: "Skills dos agentes", icone: "skills" as const },
        { href: "/lista-negra", nome: "Lista negra", icone: "lista" as const },
      ],
    },
    {
      nome: "Dinheiro",
      itens: [
        { href: "/cobrancas", nome: "Cobranças", icone: "cobrancas" as const },
        { href: "/custos", nome: "Custos", icone: "dinheiro" as const },
      ],
    },
    {
      nome: "Sistema",
      itens: [
        { href: "/conexoes", nome: "Conexões", icone: "conexoes" as const },
        { href: "/chaves", nome: "API e chaves", icone: "chaves" as const },
        { href: "/conta", nome: "Conta e sistema", icone: "conta" as const },
      ],
    },
  ];

  return (
    <div className="min-h-[100svh]">
      <Menu
        nomeSistema={dados.geral.nomeSistema}
        usuario={dados.usuario.nome}
        email={dados.usuario.email}
        grupos={grupos}
        sair={sair}
      />
      <div className="conteudo-painel">
        <main className={`mx-auto w-full px-4 pb-24 pt-7 sm:pt-10 ${amplo ? "max-w-[1600px] sm:px-6 2xl:px-10" : "max-w-[1240px] sm:px-10"}`}>{children}</main>
      </div>
    </div>
  );
}
