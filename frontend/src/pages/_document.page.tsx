import { Head, Html, Main, NextScript } from "next/document";

export default function DigiBuscaDocument() {
  return (
    <Html lang="pt-BR" suppressHydrationWarning>
      <Head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("digibusca:tema");if(t)document.documentElement.dataset.tema=t;var m=localStorage.getItem("digibusca:menu");if(m)document.documentElement.dataset.menu=m}catch(e){}`,
          }}
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
