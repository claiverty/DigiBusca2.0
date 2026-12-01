"use client";

import { useEffect, useState } from "react";
import { GoogleAuthProvider, getRedirectResult, signInWithPopup, signInWithRedirect } from "firebase/auth";

import { chamarAcao } from "@/services/transporte";
import { obterFirebaseAuth } from "@/services/firebase-cliente";
import type { Resultado } from "@/backend/application/resultado";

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

async function validarNoDigiBusca(idToken: string): Promise<Resultado> {
  return chamarAcao<Resultado>("entrarComGoogle", idToken);
}

export function EntrarComGoogle({ texto = "Continuar com Google" }: { texto?: string }) {
  const [pendente, setPendente] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;

    async function recuperarRedirecionamento() {
      try {
        const credencial = await getRedirectResult(obterFirebaseAuth());
        if (!credencial || !ativo) return;

        setPendente(true);
        const resultado = await validarNoDigiBusca(await credencial.user.getIdToken());
        if (ativo && !resultado?.ok) setErro(resultado?.mensagem ?? "Não foi possível entrar com Google.");
      } catch (falha) {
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
      const auth = obterFirebaseAuth();
      const provedor = new GoogleAuthProvider();
      provedor.setCustomParameters({ prompt: "select_account" });
      if (usarRedirecionamentoNoCelular()) {
        await signInWithRedirect(auth, provedor);
        return;
      }

      const credencial = await signInWithPopup(auth, provedor);
      const resultado = await validarNoDigiBusca(await credencial.user.getIdToken());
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
