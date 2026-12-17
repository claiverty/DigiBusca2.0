"use client";

import { useState } from "react";

import { Form, Enviar } from "@/components/client";
import { Campo } from "@/components/ui";
import { novaCobranca } from "@/services/operations";
import styles from "./billingChargeForm.module.css";

type Props = {
  checkoutId: string;
  negocioId?: string;
  nomeClienteInicial?: string;
};

const moeda = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function emCentavos(valor: string) {
  const limpo = valor.trim().replace(/[^\d,.-]/g, "");
  if (!limpo) return 0;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo.replace(/\./g, "");
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? Math.max(0, Math.round(numero * 100)) : 0;
}

function formatarReais(centavos: number) {
  return (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function FormularioCobranca({ checkoutId, negocioId, nomeClienteInicial = "" }: Props) {
  const [titulo, setTitulo] = useState("");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [nomeCliente, setNomeCliente] = useState(nomeClienteInicial);
  const [email, setEmail] = useState("");
  const [validade, setValidade] = useState("7");
  const [parcelasSemJuros, setParcelasSemJuros] = useState("0");
  const [pedirEnderecoEntrega, setPedirEnderecoEntrega] = useState(false);
  const infinitePay = checkoutId === "infinitepay";
  const valorCentavos = emCentavos(valor);
  const itemNoCheckout = descricao.trim() ? `${titulo.trim() || "Serviço ou produto"} — ${descricao.trim()}` : titulo.trim() || "Serviço ou produto";

  function limparResumo() {
    setTitulo("");
    setValor("");
    setDescricao("");
    setNomeCliente(nomeClienteInicial);
    setEmail("");
    setValidade("7");
    setParcelasSemJuros("0");
    setPedirEnderecoEntrega(false);
  }

  return (
    <Form
      acao={novaCobranca}
      fecharAoSalvar
      limparAoSalvar
      depois={(resultado) => { if (resultado?.ok) limparResumo(); }}
      className="flex flex-col gap-5"
    >
      {negocioId && <input type="hidden" name="negocioId" value={negocioId} />}

      <fieldset className="flex flex-col gap-3.5">
        <legend className="mb-3 text-[15px] font-semibold">Cobrança</legend>
        <Campo rotulo="O que está cobrando?">
          <input name="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} className="campo" placeholder="Ex.: Site institucional e domínio" minLength={2} maxLength={200} required />
        </Campo>
        <Campo rotulo="Valor total (R$)">
          <input
            name="valor"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            onBlur={() => { if (valorCentavos > 0) setValor(formatarReais(valorCentavos)); }}
            className="campo num"
            inputMode="decimal"
            placeholder="1.200,00"
            required
          />
        </Campo>
        <Campo rotulo="Detalhes para aparecer no pagamento" dica="Descreva o que está incluído ou alguma condição combinada. É opcional.">
          <textarea name="descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} maxLength={1000} className="campo" placeholder="Ex.: Site com página inicial, serviços e formulário de contato" />
        </Campo>
      </fieldset>

      <fieldset className="flex flex-col gap-3.5 border-t border-linha pt-4">
        <legend className="mb-3 text-[15px] font-semibold">Cliente</legend>
        <Campo rotulo="Nome">
          <input name="nomeCliente" value={nomeCliente} onChange={(e) => setNomeCliente(e.target.value)} autoComplete="name" maxLength={120} className="campo" placeholder="Nome do cliente" />
        </Campo>
        <Campo rotulo="E-mail" dica="Opcional. Se informado, tentaremos enviar o link automaticamente quando o e-mail estiver configurado.">
          <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="campo" placeholder="cliente@exemplo.com" />
        </Campo>
      </fieldset>

      <fieldset className="flex flex-col gap-3.5 border-t border-linha pt-4">
        <legend className="mb-3 text-[15px] font-semibold">Condições</legend>
        <Campo rotulo="Validade do link">
          <div className="flex items-center gap-3">
            <input name="validade" type="number" min={1} max={90} value={validade} onChange={(e) => setValidade(e.target.value)} className={`campo num max-w-28 ${styles.semSetas}`} />
            <span className="text-[13px] text-tinta-3">dias</span>
          </div>
        </Campo>

        {infinitePay ? (
          <Campo rotulo="Taxas extras do parcelamento" dica="Você cobre as taxas até o limite escolhido; acima dele, o cliente assume. Isso não limita as parcelas disponíveis. A taxa normal da venda continua valendo.">
            <select name="parcelasSemJuros" value={parcelasSemJuros} onChange={(e) => setParcelasSemJuros(e.target.value)} className="campo">
              <option value="0">Cliente assume as taxas de parcelamento</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Você assume até {n}x</option>)}
            </select>
          </Campo>
        ) : (
          <input type="hidden" name="parcelasSemJuros" value="0" />
        )}

        {infinitePay ? (
          <details className="rounded-xl border border-linha px-3.5 py-3">
            <summary className="cursor-pointer text-[13px] font-medium">Mais opções</summary>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[13px] text-tinta-2">
              <input type="checkbox" name="pedirEnderecoEntrega" value="true" checked={pedirEnderecoEntrega} onChange={(e) => setPedirEnderecoEntrega(e.target.checked)} className="mt-0.5 accent-[var(--acao)]" />
              <span>Solicitar endereço de entrega no checkout</span>
            </label>
            <p className="ml-6 mt-1 text-[12px] text-tinta-3">Deixe desligado para serviços digitais e retiradas.</p>
          </details>
        ) : (
          <input type="hidden" name="pedirEnderecoEntrega" value="false" />
        )}
      </fieldset>

      <section className="rounded-xl bg-rebaixo p-4" aria-live="polite">
        <p className="text-[13px] font-semibold">Resumo do link</p>
        <div className="mt-2 flex items-start justify-between gap-3">
          <p className="min-w-0 truncate text-[13px] text-tinta-2">{itemNoCheckout.slice(0, 250)}</p>
          <p className="num shrink-0 text-[15px] font-semibold">{moeda(valorCentavos)}</p>
        </div>
        <p className="mt-2 text-[12px] text-tinta-3">
          {infinitePay
            ? Number(parcelasSemJuros) > 0
              ? `Você assume as taxas extras até ${parcelasSemJuros}x. O link vale por ${validade || "7"} dias.`
              : `O cliente assume as taxas de parcelamento. O link vale por ${validade || "7"} dias.`
            : `O link vale por ${validade || "7"} dias.`}
          {pedirEnderecoEntrega && " O checkout pedirá endereço de entrega."}
        </p>
        <p className="mt-1 text-[12px] text-tinta-3">
          {email.trim() ? `Envio automático para ${email.trim()} se E-mail estiver configurado.` : "Sem e-mail: você copia o link depois de criar."}
        </p>
      </section>

      <Enviar className="btn btn-acao btn-lg">Criar link de pagamento</Enviar>
    </Form>
  );
}
