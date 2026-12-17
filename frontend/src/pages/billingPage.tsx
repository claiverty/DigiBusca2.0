
import Link from "next/link";

import { cancelarCobranca, marcarPaga, novaCobranca, reenviarLinkCobranca } from "@/services/operations";
import { Copiar, Enviar, Form } from "@/components/client";
import { Gaveta } from "@/components/drawer";
import { Icone } from "@/components/icons";
import { Avatar, Cabecalho, Campo, quando, Vazio } from "@/components/ui";
import type { carregarCobrancas } from "@/backend/application/pages";
import styles from "./billingPage.module.css";

type Props = Awaited<ReturnType<typeof carregarCobrancas>>;

const NOME_PROVEDOR: Record<string, string> = { mercadopago: "Mercado Pago", stripe: "Stripe", asaas: "Asaas", infinitepay: "InfinitePay", pix_manual: "Pix direto" };
const STATUS: Record<string, { nome: string; cor: string }> = {
  ABERTA: { nome: "Aguardando", cor: "selo-alerta" },
  PENDENTE: { nome: "Processando", cor: "selo-info" },
  PAGA: { nome: "Paga", cor: "selo-ok" },
  CANCELADA: { nome: "Cancelada", cor: "selo-erro" },
  EXPIRADA: { nome: "Vencida", cor: "selo-erro" },
};
const brl = (centavos: number | null | undefined) => ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function CobrancasPage({ lista, checkout, base, pagas, abertas }: Props) {
  const conversao = lista.length ? Math.round((pagas._count._all / lista.length) * 100) : 0;
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho
        sobre="Dinheiro"
        titulo="Cobranças"
        sub={checkout ? `Links de pagamento saindo pelo ${NOME_PROVEDOR[checkout.id]}. Pagou, o negócio fecha sozinho.` : "Ligue um checkout para gerar links de pagamento."}
        acoes={
          checkout ? (
            <Gaveta rotulo="Novo link" titulo="Novo link de pagamento" descricao={`Sai pelo ${NOME_PROVEDOR[checkout.id]}.`}>
              <Form acao={novaCobranca} fecharAoSalvar limparAoSalvar className="flex flex-col gap-4">
                <Campo rotulo="O que está cobrando">
                  <input name="titulo" className="campo" placeholder="Site profissional + domínio" required />
                </Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo="Valor (R$)">
                    <input name="valor" className="campo num" inputMode="decimal" placeholder="497,00" required />
                  </Campo>
                  <Campo rotulo="Vale por (dias)">
                    <input name="validade" type="number" min={1} max={90} defaultValue={7} className="campo num" />
                  </Campo>
                </div>
                <Campo rotulo="Nome do cliente">
                  <input name="nomeCliente" className="campo" />
                </Campo>
                <Campo rotulo="E-mail do cliente" dica="Se informar, o link será enviado automaticamente. Configure E-mail em Conexões.">
                  <input name="email" type="email" className="campo" />
                </Campo>
                <Campo rotulo="Descrição">
                  <textarea name="descricao" rows={3} className="campo" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg">Gerar link</Enviar>
              </Form>
            </Gaveta>
          ) : (
            <Link href="/conexoes?g=checkout" className="btn btn-acao">
              <Icone nome="conexoes" /> Ligar checkout
            </Link>
          )
        }
      />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-3">
        <div className="caixa p-5">
          <p className="rotulo">Recebido</p>
          <p className="num mt-2 text-[30px] font-medium leading-none">{brl(pagas._sum.valor ?? 0)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{pagas._count._all} {pagas._count._all === 1 ? "pagamento" : "pagamentos"}</p>
        </div>
        <div className="caixa p-5">
          <p className="rotulo">Em aberto</p>
          <p className="num mt-2 text-[30px] font-medium leading-none">{brl(abertas._sum.valor ?? 0)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{abertas._count._all} {abertas._count._all === 1 ? "link no ar" : "links no ar"}</p>
        </div>
        <div className="caixa p-5">
          <p className="rotulo">Viram pagamento</p>
          <p className="num mt-2 text-[30px] font-medium leading-none">{conversao}%</p>
          <p className="mt-2 text-[13px] text-tinta-3">dos links criados</p>
        </div>
      </section>

      {lista.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {lista.map((c) => {
            const st = STATUS[c.status] ?? { nome: c.status, cor: "" };
            const aberta = c.status !== "PAGA" && c.status !== "CANCELADA";
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Avatar nome={c.nomeCliente ?? c.negocio?.nome ?? c.titulo} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{c.titulo}</p>
                  <p className="truncate text-[13px] text-tinta-3">
                    {[c.email, c.nomeCliente, c.negocio?.nome, NOME_PROVEDOR[c.provedor], c.agenteNome && `por ${c.agenteNome}`, quando(c.criadoEm)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={`selo ${st.cor}`}>{st.nome}</span>
                <span className="num w-[110px] text-right text-[17px] font-medium">{brl(c.valor)}</span>
                <div className="flex items-center gap-1.5">
                  <Copiar texto={`${base}/pagar/${c.token}`} rotulo="Copiar link" />
                  {aberta && (
                    <>
                      <Gaveta rotulo="Enviar e-mail" icone="email" botao="btn btn-fantasma btn-sm" titulo="Enviar link por e-mail" descricao="O link desta cobrança será enviado ao cliente.">
                        <Form acao={reenviarLinkCobranca.bind(null, c.id)} className="flex flex-col gap-4">
                          <Campo rotulo="E-mail do cliente">
                            <input name="email" type="email" defaultValue={c.email ?? ""} className="campo" autoComplete="email" required />
                          </Campo>
                          <Enviar className="btn btn-acao btn-lg">Enviar link</Enviar>
                        </Form>
                      </Gaveta>
                      <form action={marcarPaga.bind(null, c.id)}>
                        <button className="btn btn-fantasma btn-sm">Marcar paga</button>
                      </form>
                      <form action={cancelarCobranca.bind(null, c.id)}>
                        <button className="btn btn-fantasma btn-sm text-tinta-3">Cancelar</button>
                      </form>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="cobrancas" titulo="Nenhuma cobrança ainda" texto="Gere um link aqui ou dentro de um negócio. O cliente paga por Pix ou cartão, e a esteira fecha sozinha." />
      )}
    </>
  )}</div>;
}
