import type { ReactNode } from "react";

import { Menu } from "@/components/menu";
import { sair } from "@/services/acesso";
import type { carregarPainel } from "@/backend/application/paginas";

type DadosPainel = Awaited<ReturnType<typeof carregarPainel>>;

export function PainelLayout({ dados, children }: { dados: DadosPainel; children: ReactNode }) {
  const grupos = [
    {
      nome: "Operação",
      itens: [
        { href: "/", nome: "Visão geral", icone: "visao" as const },
        { href: "/esteira", nome: "Esteira", icone: "esteira" as const },
        { href: "/rastro", nome: "Rastro", icone: "rastro" as const },
        { href: "/conversas", nome: "Conversas", conta: dados.naoLidas, icone: "conversas" as const },
        { href: "/travas", nome: "Travas", icone: "escudo" as const },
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
        conexoes={{
          checkout: !!dados.resumo.checkout?.ativo,
          whatsapp: !!dados.resumo.whatsapp?.ativo,
          rastro: !!dados.resumo.rastro?.ativo,
          email: !!dados.resumo.email?.ativo,
        }}
      />
      <div className="conteudo-painel">
        <main className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-7 sm:px-10 sm:pt-10">{children}</main>
      </div>
    </div>
  );
}
