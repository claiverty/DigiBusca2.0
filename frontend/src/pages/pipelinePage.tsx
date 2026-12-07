
import { CampoCidade } from "@/components/cityField";
import Link from "next/link";

import { novoNegocio } from "@/services/operations";
import { Enviar, Form } from "@/components/client";
import { Gaveta } from "@/components/drawer";
import { Icone } from "@/components/icons";
import { Quadro } from "@/components/panelCard";
import { Cabecalho, Campo, Vazio } from "@/components/ui";
import type { carregarEsteira } from "@/backend/application/pages";
import styles from "./pipelinePage.module.css";

type Props = Awaited<ReturnType<typeof carregarEsteira>>;

export default function EsteiraPage({ cartoes, q }: Props) {
  return <div className={styles.conteudo}>{(
    <>
      <Cabecalho
        sobre="Operação"
        titulo="Esteira"
        sub="Clique em Iniciar prospecção para a IA enviar a primeira mensagem. Depois, o lead aguarda; sem resposta, não há novas mensagens automáticas. As respostas seguem a configuração em Conversas → IA."
        acoes={
          <>
            <form className="relative flex">
              <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" />
              <input name="q" defaultValue={q} placeholder="Buscar nome ou cidade" className="campo h-[38px] w-[220px] pl-9" />
            </form>
            <Gaveta rotulo="Cadastrar" botao="btn btn-linha" titulo="Cadastrar negócio" descricao="Se já existir um com o mesmo WhatsApp, você cai nele em vez de duplicar.">
              <Form acao={novoNegocio} className="flex flex-col gap-4">
                <Campo rotulo="Nome do negócio">
                  <input name="nome" className="campo" required />
                </Campo>
                <Campo rotulo="WhatsApp" dica="DDD + número. Fora do Brasil, com + e o código do país.">
                  <input name="whatsapp" className="campo num" inputMode="tel" />
                </Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo="Cidade">
                    <CampoCidade />
                  </Campo>
                  <Campo rotulo="Categoria">
                    <input name="categoria" className="campo" />
                  </Campo>
                </div>
                <Campo rotulo="Instagram">
                  <input name="instagram" className="campo" placeholder="@" />
                </Campo>
                <Campo rotulo="Observações">
                  <textarea name="observacoes" rows={3} className="campo" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg">Cadastrar</Enviar>
              </Form>
            </Gaveta>
            <Link href="/busca" className="btn btn-acao">
              <Icone nome="busca" /> Buscar no Maps
            </Link>
          </>
        }
      />
      {cartoes.length ? <Quadro cartoes={cartoes} /> : <Vazio icone="esteira" titulo={q ? "Nada com esse nome." : "A esteira está vazia."} texto="Busque negócios no Google Maps, cadastre à mão ou mande um agente criar pela API (POST /api/v1/negocios)." acao={<Link href="/busca" className="btn btn-acao btn-sm">Abrir a Busca</Link>} />}
    </>
  )}</div>;
}
