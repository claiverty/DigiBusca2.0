import type { AppProps } from "next/app";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect } from "react";

import { AvisoAtualizacao } from "@/components/updateNotice";
import { EVENTO_ACAO_CONCLUIDA } from "@/services/actionTransport";
import "@/styles/global.css";

function SincronizarAposAcao() {
  const router = useRouter();

  useEffect(() => {
    const concluir = (evento: Event) => {
      const destino = (evento as CustomEvent<{ ir?: string }>).detail?.ir;
      const navegacao = destino
        ? router.push(destino)
        : router.replace(router.asPath, undefined, { scroll: false });
      void navegacao.catch(() => undefined);
    };

    window.addEventListener(EVENTO_ACAO_CONCLUIDA, concluir);
    return () => window.removeEventListener(EVENTO_ACAO_CONCLUIDA, concluir);
  }, [router]);

  return null;
}

export default function DigiBuscaApp({ Component, pageProps }: AppProps) {
  const titulo = typeof pageProps.titulo === "string" ? pageProps.titulo : "DigiBusca";
  return (
    <>
      <Head>
        <title>{titulo}</title>
        <meta name="description" content="Prospecção do começo ao fim: acha o negócio, gera a prévia, conversa e cobra." />
        <meta name="robots" content="noindex, nofollow" />
        <link rel="icon" href="/icon.png" type="image/png" />
        <meta name="theme-color" content="#f7f7f7" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#101010" media="(prefers-color-scheme: dark)" />
      </Head>
      <Component {...pageProps} />
      <SincronizarAposAcao />
      <AvisoAtualizacao />
    </>
  );
}
