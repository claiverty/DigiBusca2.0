import { instalar } from "@/services/access";
import { Enviar, Form } from "@/components/client";
import { TelaAcesso } from "@/components/accessScreen";
import { Campo } from "@/components/ui";
import { EntrarComGoogle } from "@/components/googleSignIn";
import type { carregarInstalacao } from "@/backend/application/pages";
import styles from "./installationPage.module.css";

type Props = Awaited<ReturnType<typeof carregarInstalacao>>;

export default function InstalacaoPage(_props: Props) {
  return <div className={styles.conteudo}>{(
    <TelaAcesso nomeSistema="DigiBusca by DigiUP" titulo="Criar sua conta" sub={<>Crie o acesso inicial. Depois você configura checkout, WhatsApp, Busca e e-mail, um por vez, e pode pular qualquer um.</>}>
      <Form acao={instalar} className="flex flex-col gap-4">
        <Campo rotulo="Seu nome">
          <input name="nome" className="campo" autoComplete="name" required />
        </Campo>
        <Campo rotulo="E-mail de acesso">
          <input name="email" type="email" className="campo" autoComplete="email" required />
        </Campo>
        <Campo rotulo="Senha" dica="8 caracteres ou mais.">
          <input name="senha" type="password" className="campo" autoComplete="new-password" minLength={8} required />
        </Campo>
        <Campo rotulo="Nome do sistema" dica="Aparece no menu e na tela de entrada. A marca dos e-mails vem de Conexões → E-mail.">
          <input name="sistema" className="campo" placeholder="DigiBusca by DigiUP" maxLength={40} />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Criar conta e continuar</Enviar>
        <div className="flex items-center gap-3 text-[12px] text-tinta-3" aria-hidden="true"><span className="h-px flex-1 bg-linha" />ou<span className="h-px flex-1 bg-linha" /></div>
        <EntrarComGoogle texto="Criar conta com Google" />
        <p className="text-[13px] text-tinta-3">Banco de dados: Cloud Firestore.</p>
      </Form>
    </TelaAcesso>
  )}</div>;
}
