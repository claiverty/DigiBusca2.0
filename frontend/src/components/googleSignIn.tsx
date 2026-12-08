"use client";

import { useEffect, useState } from "react";
import { GoogleAuthProvider, getRedirectResult, signInWithPopup, signInWithRedirect } from "firebase/auth";

import { chamarAcaoSemNavegar } from "@/services/actionTransport";
import { obterFirebaseAuth } from "@/services/firebaseClient";
import type { Resultado } from "@/backend/application/result";

const MARCADOR_REDIRECIONAMENTO = "digibusca:google-redirect-pendente";
const TOKEN_INSTALACAO_PENDENTE = "digibusca:token-instalacao-pendente";

const ERROS_FIREBASE: Record<string, string> = {
  "auth/popup-closed-by-user": "A janela do Google foi fechada antes do login terminar.",
  "auth/popup-blocked": "O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.",
  "auth/unauthorized-domain": "Este endereço ainda não foi autorizado no Firebase Authentication.",
  "auth/operation-not-allowed": "O login com Google ainda não foi ativado no Firebase Authentication.",
  "auth/network-request-failed": "Falha de conexão ao abrir o Google. Confira a internet e tente novamente.",
  "auth/redirect-cancelled-by-user": "O login com Google foi cancelado.",
  "auth/redirect-operation-pending": "Já existe um login com Google em andamento. Aguarde o retorno.",
};

function mensagemFirebase(falha: unknown): string {
  const codigo = falha && typeof falha === "object" && "code" in falha && typeof falha.code === "string" ? falha.code : "";
  const mensagem = falha instanceof Error ? falha.message : "";
  return ERROS_FIREBASE[codigo] ?? (mensagem.includes("não foi configurado") ? mensagem : "Não foi possível entrar com Google. Tente novamente.");
}

function usarRedirecionamentoNoCelular(): boolean {
  const agente = navigator.userAgent;
  return /Android|iPhone|iPad|iPod/i.test(agente)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function redirecionamentoPendente(): boolean {
  try {
    return window.sessionStorage.getItem(MARCADOR_REDIRECIONAMENTO) === "1";
  } catch {
    return false;
  }
}

function marcarRedirecionamento(pendente: boolean, tokenInstalacao = ""): void {
  try {
    if (pendente) {
      window.sessionStorage.setItem(MARCADOR_REDIRECIONAMENTO, "1");
      if (tokenInstalacao) window.sessionStorage.setItem(TOKEN_INSTALACAO_PENDENTE, tokenInstalacao);
    } else {
      window.sessionStorage.removeItem(MARCADOR_REDIRECIONAMENTO);
      window.sessionStorage.removeItem(TOKEN_INSTALACAO_PENDENTE);
    }
  } catch {
    // O login também funciona em navegadores que bloqueiam o armazenamento da sessão.
  }
}

function lerTokenInstalacaoPendente(): string {
  try {
    const token = window.sessionStorage.getItem(TOKEN_INSTALACAO_PENDENTE) ?? "";
    window.sessionStorage.removeItem(TOKEN_INSTALACAO_PENDENTE);
    return token;
  } catch {
    return "";
  }
}

async function validarNoDigiBusca(idToken: string, tokenInstalacao = ""): Promise<Resultado> {
  return chamarAcaoSemNavegar<Resultado>("entrarComGoogle", idToken, tokenInstalacao);
}

async function aguardarSessao(): Promise<boolean> {
  const pausas = [0, 120, 250, 500, 900, 1400];
  for (const pausa of pausas) {
    if (pausa) await new Promise<void>((resolver) => window.setTimeout(resolver, pausa));
    try {
      const resposta = await fetch("/entrar", {
        method: "HEAD",
        credentials: "same-origin",
        cache: "no-store",
      });
      const caminho = new URL(resposta.url).pathname;
      if (resposta.ok && resposta.redirected && caminho !== "/entrar") return true;
    } catch {
      // Tenta novamente enquanto o navegador confirma o cookie de sessão.
    }
  }
  return false;
}

async function concluirLoginGoogle(idToken: string, tokenInstalacao = ""): Promise<Resultado> {
  const resultado = await validarNoDigiBusca(idToken, tokenInstalacao);
  if (!resultado?.ok) return resultado;
  if (!resultado.ir) return { ok: false, mensagem: "Não recebi o destino após entrar com Google." };

  if (!(await aguardarSessao())) {
    return { ok: false, mensagem: "Sua conta foi validada, mas a sessão ainda não apareceu. Atualize a página para continuar." };
  }

  window.location.assign(resultado.ir);
  return resultado;
}

export function EntrarComGoogle({ texto = "Continuar com Google", capturarTokenInstalacao = false }: { texto?: string; capturarTokenInstalacao?: boolean }) {
  const [pendente, setPendente] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;

    async function recuperarRedirecionamento() {
      const retornoPendente = redirecionamentoPendente();
      try {
        const auth = obterFirebaseAuth();
        const credencial = await getRedirectResult(auth);
        let usuario = credencial?.user ?? null;

        // Se o Firebase restaurou o usuário sem devolver a credencial do redirect, conclui o login.
        if (!usuario && retornoPendente) {
          await auth.authStateReady();
          usuario = auth.currentUser;
        }

        if (!usuario) {
          if (retornoPendente) {
            marcarRedirecionamento(false);
            if (ativo) setErro("O Google não confirmou o login. Tente novamente.");
          }
          return;
        }

        const tokenInstalacao = retornoPendente ? lerTokenInstalacaoPendente() : "";
        marcarRedirecionamento(false);
        if (!ativo) return;

        setPendente(true);
        const resultado = await concluirLoginGoogle(await usuario.getIdToken(), tokenInstalacao);
        if (ativo && !resultado?.ok) setErro(resultado?.mensagem ?? "Não foi possível entrar com Google.");
      } catch (falha) {
        if (retornoPendente) marcarRedirecionamento(false);
        if (ativo) setErro(mensagemFirebase(falha));
      } finally {
        if (ativo) setPendente(false);
      }
    }

    void recuperarRedirecionamento();
    return () => { ativo = false; };
  }, []);

  async function entrar() {
    setPendente(true);
    setErro("");
    try {
      const tokenInstalacao = capturarTokenInstalacao
        ? document.querySelector<HTMLInputElement>('input[name="setupToken"]')?.value.trim() ?? ""
        : "";
      const auth = obterFirebaseAuth();
      const provedor = new GoogleAuthProvider();
      provedor.setCustomParameters({ prompt: "select_account" });
      if (usarRedirecionamentoNoCelular()) {
        marcarRedirecionamento(true, tokenInstalacao);
        try {
          await signInWithRedirect(auth, provedor);
        } catch (falha) {
          marcarRedirecionamento(false);
          throw falha;
        }
        return;
      }

      const credencial = await signInWithPopup(auth, provedor);
      const resultado = await concluirLoginGoogle(await credencial.user.getIdToken(), tokenInstalacao);
      if (!resultado?.ok) setErro(resultado?.mensagem ?? "Não foi possível entrar com Google.");
    } catch (falha) {
      setErro(mensagemFirebase(falha));
    } finally {
      setPendente(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn btn-linha btn-lg mt-2 w-full" onClick={() => void entrar()} disabled={pendente} aria-busy={pendente}>
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
          <path fill="currentColor" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
          <path fill="currentColor" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.96 46.98 31.8 46.98 24.55Z" />
          <path fill="currentColor" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
          <path fill="currentColor" d="M24 48c6.48 0 11.94-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
        </svg>
        {pendente ? "Conectando ao Google…" : texto}
      </button>
      {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
    </div>
  );
}
