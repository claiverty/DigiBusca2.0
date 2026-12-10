import { Atualizar, Copiar } from "@/components/client";
import { Marca } from "@/components/menu";
import { PixMercadoPago } from "@/components/mercadoPagoPix";
import type { carregarPagamento } from "@/backend/application/pages";
import styles from "./paymentPage.module.css";

type Props = Awaited<ReturnType<typeof carregarPagamento>>;

const brl = (centavos: number | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((centavos ?? 0) / 100);

function urlPagamentoSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export default function PagamentoPage({ c, nomeSistema, vencida, aberta, qrManual }: Props) {
  const urlPagamento = urlPagamentoSegura(c.urlPagamento);
  return <div className={styles.conteudo}>{(
    <div className="flex min-h-[100svh] flex-col items-center px-4 py-10 sm:justify-center">
      {aberta && c.provedor !== "pix_manual" && <Atualizar segundos={30} />}
      <main className="w-full max-w-[400px]">
        <div className="caixa overflow-hidden">
          <div className="border-b border-linha px-5 py-5">
            <p className="text-[13px] text-tinta-3">{c.nomeCliente ? `Para ${c.nomeCliente}` : "Pagamento"}</p>
            <h1 className="mt-1 text-[20px] font-semibold leading-snug">{c.titulo}</h1>
            {c.descricao && <p className="mt-1.5 whitespace-pre-line text-[14px] text-tinta-2">{c.descricao}</p>}
            <p className="num mt-4 text-[34px] font-medium leading-none">{brl(c.valor)}</p>
          </div>
          <div className="px-5 py-5">
            {c.status === "PAGA" ? (
              <div className="text-center">
                <p className="text-[18px] font-semibold text-ok">Pagamento confirmado</p>
                <p className="mt-1 text-[14px] text-tinta-3">Obrigado! Pode fechar esta página.</p>
              </div>
            ) : c.status === "CANCELADA" || vencida ? (
              <p className="text-center text-[15px] text-tinta-2">Este link {vencida ? "venceu" : "foi cancelado"}. Peça um novo para quem enviou.</p>
            ) : c.provedor === "mercadopago" ? (
              <div className="flex flex-col gap-3">
                <PixMercadoPago token={c.token} email={c.email} />
                {urlPagamento && (
                  <a href={urlPagamento} className="btn btn-linha btn-lg w-full">
                    Pagar com cartão
                  </a>
                )}
              </div>
            ) : c.provedor === "pix_manual" && c.pixCopiaCola ? (
              <div className="flex flex-col items-center gap-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qrManual && <img src={qrManual} alt="QR code do Pix" width={220} height={220} className="rounded-lg border border-linha bg-white p-2" />}
                <code className="num w-full break-all rounded-lg bg-rebaixo p-3 text-left text-[12px]">{c.pixCopiaCola}</code>
                <Copiar texto={c.pixCopiaCola} rotulo="Copiar código Pix" className="btn btn-acao w-full" />
                <p className="text-[13px] text-tinta-3">Depois de pagar, mande o comprovante para quem enviou o link.</p>
              </div>
            ) : urlPagamento ? (
              <a href={urlPagamento} className="btn btn-acao btn-lg w-full">
                Ir para o pagamento
              </a>
            ) : (
              <p className="text-[14px] text-erro">Link sem forma de pagamento. Avise quem enviou.</p>
            )}
          </div>
        </div>
        <p className="mt-5 flex items-center justify-center gap-2 text-[12px] text-tinta-3">
          <Marca tamanho={18} /> {nomeSistema}
        </p>
      </main>
    </div>
  )}</div>;
}
