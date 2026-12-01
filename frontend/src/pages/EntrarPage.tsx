import Link from "next/link";

import { entrar } from "@/services/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import type { carregarEntrar } from "@/backend/application/paginas";
import styles from "./EntrarPage.module.css";

type Props = Awaited<ReturnType<typeof carregarEntrar>>;

export default function EntrarPage({ nomeSistema }: Props) {
  return <div className={styles.conteudo}>{(
    <TelaAcesso nomeSistema={nomeSistema} titulo="Entrar">
      <Form acao={entrar} className="flex flex-col gap-4">
        <Campo rotulo="E-mail">
          <input name="email" type="email" className="campo" autoComplete="email" required autoFocus />
        </Campo>
        <Campo rotulo="Senha">
          <input name="senha" type="password" className="campo" autoComplete="current-password" required />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Entrar</Enviar>
        <Link href="/esqueci" className="link self-start text-[14px]">
          Esqueci a senha
        </Link>
      </Form>
    </TelaAcesso>
  )}</div>;
}
