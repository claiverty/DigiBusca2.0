import { instalar } from "@/services/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import type { carregarInstalacao } from "@/backend/application/paginas";
import styles from "./InstalacaoPage.module.css";

type Props = Awaited<ReturnType<typeof carregarInstalacao>>;

export default function InstalacaoPage(_props: Props) {
  return <div className={styles.conteudo}>{(
    <TelaAcesso nomeSistema="DigiBusca" titulo="Vamos instalar" sub={<>Primeiro, a sua conta. Depois você liga checkout, WhatsApp, Rastro e e-mail, um por vez, e pode pular qualquer um.</>}>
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
        <Campo rotulo="Nome do sistema" dica="Aparece no menu e nos e-mails. Pode trocar depois.">
          <input name="sistema" className="campo" placeholder="DigiBusca" maxLength={40} />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">Criar conta e continuar</Enviar>
        <p className="text-[13px] text-tinta-3">Banco de dados: Cloud Firestore.</p>
      </Form>
    </TelaAcesso>
  )}</div>;
}
