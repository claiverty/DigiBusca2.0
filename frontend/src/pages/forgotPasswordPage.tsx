import Link from "next/link";

import { pedirNovaSenha } from "@/services/access";
import { Enviar, Form } from "@/components/client";
import { TelaAcesso } from "@/components/accessScreen";
import { Campo } from "@/components/ui";
import type { carregarEsqueciSenha } from "@/backend/application/pages";
import styles from "./forgotPasswordPage.module.css";

type Props = Awaited<ReturnType<typeof carregarEsqueciSenha>>;

export default function EsqueciSenhaPage({ nomeSistema }: Props) {
  return <div className={styles.conteudo}>{(
    <TelaAcesso nomeSistema={nomeSistema} titulo="Trocar a senha" sub="Mandamos um link para o seu e-mail. Sem e-mail configurado, o link aparece no terminal onde o sistema roda.">
      <Form acao={pedirNovaSenha} className="flex flex-col gap-4">
        <Campo rotulo="E-mail da conta">
          <input name="email" type="email" className="campo" autoComplete="email" required autoFocus />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Mandar o link</Enviar>
        <Link href="/entrar" className="link self-start text-[14px]">
          Voltar para entrar
        </Link>
      </Form>
    </TelaAcesso>
  )}</div>;
}
