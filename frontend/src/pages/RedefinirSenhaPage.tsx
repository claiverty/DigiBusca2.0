import { redefinirSenha } from "@/services/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import type { carregarRedefinirSenha } from "@/backend/application/paginas";
import styles from "./RedefinirSenhaPage.module.css";

type Props = Awaited<ReturnType<typeof carregarRedefinirSenha>>;

export default function RedefinirSenhaPage({ token, nomeSistema }: Props) {
  return <div className={styles.conteudo}>{(
    <TelaAcesso nomeSistema={nomeSistema} titulo="Nova senha" sub="Ao salvar, as outras sessões abertas saem.">
      <Form acao={redefinirSenha} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        <Campo rotulo="Senha nova" dica="8 caracteres ou mais.">
          <input name="senha" type="password" className="campo" autoComplete="new-password" minLength={8} required autoFocus />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Salvar e entrar</Enviar>
      </Form>
    </TelaAcesso>
  )}</div>;
}
