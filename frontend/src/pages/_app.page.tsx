import type { AppProps } from "next/app";
import Head from "next/head";

import { AvisoAtualizacao } from "@/components/updateNotice";
import "@/styles/global.css";

export default function DigiBuscaApp({ Component, pageProps }: AppProps) {
  const titulo = typeof pageProps.titulo === "string" ? pageProps.titulo : "DigiBusca by DigiUP";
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
      <AvisoAtualizacao />
    </>
  );
}
