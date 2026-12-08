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
    <TelaAcesso nomeSistema="DigiBusca" titulo="Criar sua conta" sub={<>Crie o acesso inicial. Depois você configura checkout, WhatsApp, Busca e e-mail, um por vez, e pode pular qualquer um.</>}>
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
        <Campo rotulo="Código de instalação" dica="No primeiro acesso em produção, use o APP_SETUP_TOKEN do .env privado do servidor.">
          <input name="setupToken" type="password" className="campo" autoComplete="off" maxLength={512} />
        </Campo>
        <Campo rotulo="Nome do app" dica="Aparece no menu, na tela de entrada e nos e-mails.">
          <input name="sistema" className="campo" placeholder="DigiBusca" maxLength={40} />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Criar conta e continuar</Enviar>
        <div className="flex items-center gap-3 text-[12px] text-tinta-3" aria-hidden="true"><span className="h-px flex-1 bg-linha" />ou<span className="h-px flex-1 bg-linha" /></div>
        <EntrarComGoogle texto="Criar conta com Google" capturarTokenInstalacao />
        <p className="text-[13px] text-tinta-3">Banco de dados: Supabase PostgreSQL.</p>
      </Form>
    </TelaAcesso>
  )}</div>;
}
