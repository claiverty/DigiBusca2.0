
import Link from "next/link";

import { apagarCobranca, cancelarCobranca, marcarPaga, reenviarLinkCobranca } from "@/services/operations";
import { FormularioCobranca } from "@/components/billingChargeForm";
import { Confirmar, Copiar, Enviar, Form } from "@/components/client";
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
              <FormularioCobranca checkoutId={checkout.id} />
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
            const paga = c.status === "PAGA";
            const cancelada = c.status === "CANCELADA";
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Avatar nome={c.nomeCliente ?? c.negocio?.nome ?? c.titulo} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{c.titulo}</p>
                  <p className="truncate text-[13px] text-tinta-3">
                    {[c.email, c.nomeCliente, c.negocio?.nome, c.provedor === "infinitepay" && c.parcelasSemJuros ? `taxas extras até ${c.parcelasSemJuros}x` : null, c.provedor === "infinitepay" && c.pedirEnderecoEntrega ? "endereço solicitado" : null, NOME_PROVEDOR[c.provedor], c.agenteNome && `por ${c.agenteNome}`, quando(c.criadoEm)].filter(Boolean).join(" · ")}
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
                        <button type="submit" className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ok transition-colors hover:bg-ok-suave focus-visible:bg-ok-suave" aria-label={`Marcar ${c.titulo} como paga`} title="Marcar como paga">
                          <Icone nome="confirmar" className="h-[18px] w-[18px]" />
                        </button>
                      </form>
                      <form action={cancelarCobranca.bind(null, c.id)}>
                        <button className="btn btn-fantasma btn-sm text-tinta-3 hover:bg-erro-suave hover:text-erro"><Icone nome="cancelar" className="h-4 w-4" />Cancelar</button>
                      </form>
                    </>
                  )}
                  {cancelada ? (
                    <form action={apagarCobranca.bind(null, c.id)}>
                      <Confirmar
                        ariaLabel={`Excluir cobrança cancelada: ${c.titulo}`}
                        title="Excluir cobrança cancelada"
                        texto="Excluir?"
                        className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-tinta-3 transition-colors hover:bg-erro-suave hover:text-erro focus-visible:bg-erro-suave focus-visible:text-erro"
                        confirmClassName="btn btn-perigo btn-sm"
                      >
                        <Icone nome="excluir" className="h-[17px] w-[17px]" />
                        <span className="sr-only">Excluir cobrança</span>
                      </Confirmar>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="grid h-8 w-8 cursor-not-allowed place-items-center rounded-full text-tinta-3 opacity-35"
                      aria-label={`Exclusão indisponível para ${c.titulo}`}
                      title={paga ? "Pagamentos confirmados ficam no histórico." : "Cancele a cobrança antes de excluí-la."}
                    >
                      <Icone nome="excluir" className="h-[17px] w-[17px]" />
                    </button>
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
