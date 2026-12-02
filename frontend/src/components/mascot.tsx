"use client";

import { useCallback, useEffect, useId, useMemo, useRef, type PointerEvent } from "react";

import svgOriginal from "@/assets/animatedSearchLogo.svg?raw";
import styles from "./mascot.module.css";

function prepararSvg(id: string, tamanho: number) {
  const titulo = `lupa-titulo-${id}`;
  const mascote = `lupa-base-${id}`;
  const mascara = `lupa-sem-olhos-${id}`;

  return svgOriginal
    .replace(/^<\?xml[^>]*\?>\s*/, "")
    .replace(/(<svg\b[^>]*?)width="1254" height="1254"/, `$1width="${tamanho}" height="${tamanho}" class="${styles.logo}"`)
    .replace('aria-labelledby="title"', `aria-labelledby="${titulo}"`)
    .replace('id="title"', `id="${titulo}"`)
    .replace('id="mascote"', `id="${mascote}"`)
    .replaceAll('href="#mascote"', `href="#${mascote}"`)
    .replaceAll('xlink:href="#mascote"', `xlink:href="#${mascote}"`)
    .replace('id="base-sem-olhos"', `id="${mascara}"`)
    .replaceAll('url(#base-sem-olhos)', `url(#${mascara})`)
    .replaceAll(".eye {", ".olho-piscada {")
    .replaceAll('class="eye"', 'class="olho-piscada"')
    .replace(/<g class="olho-piscada">\s*(<svg[\s\S]*?<\/svg>)\s*<\/g>/g, '<g class="olho-piscada"><g class="olho-cursor">$1</g></g>')
    .replace("Mascote lupa piscando", "Mascote DigiBusca");
}

function prefereReduzirMovimento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Mascote({
  tamanho = 48,
  seguir = true,
  ladrilho = false,
  className = "",
}: {
  tamanho?: number;
  seguir?: boolean;
  ladrilho?: boolean;
  className?: string;
}) {
  const identificador = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const host = useRef<HTMLSpanElement>(null);
  const logoInline = useMemo(() => prepararSvg(identificador, tamanho), [identificador, tamanho]);

  const centralizarOlhos = useCallback(() => {
    host.current?.querySelectorAll<SVGGElement>(".olho-cursor").forEach((olho) => {
      olho.style.transform = "translate(0px, 0px)";
    });
  }, []);

  const acompanharCursor = useCallback(
    (evento: PointerEvent<HTMLSpanElement>) => {
      if (!seguir || evento.pointerType !== "mouse" || prefereReduzirMovimento() || !window.matchMedia("(pointer: fine)").matches) {
        centralizarOlhos();
        return;
      }

      const svg = host.current?.querySelector("svg");
      if (!svg) return;
      const caixa = svg.getBoundingClientRect();
      const horizontal = Math.max(-1, Math.min(1, (evento.clientX - caixa.left - caixa.width / 2) / (caixa.width / 2)));
      const vertical = Math.max(-1, Math.min(1, (evento.clientY - caixa.top - caixa.height / 2) / (caixa.height / 2)));
      const x = horizontal * 60;
      const y = vertical * 46;

      host.current?.querySelectorAll<SVGGElement>(".olho-cursor").forEach((olho) => {
        olho.style.transform = `translate(${x}px, ${y}px)`;
      });
    },
    [centralizarOlhos, seguir],
  );

  useEffect(() => {
    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
    const redefinir = () => {
      if (reduzirMovimento.matches) centralizarOlhos();
    };
    reduzirMovimento.addEventListener("change", redefinir);
    return () => reduzirMovimento.removeEventListener("change", redefinir);
  }, [centralizarOlhos]);

  const logo = (
    <span
      ref={host}
      className="inline-grid shrink-0 place-items-center"
      onPointerMove={acompanharCursor}
      onPointerLeave={centralizarOlhos}
      dangerouslySetInnerHTML={{ __html: logoInline }}
    />
  );

  if (!ladrilho) return <span className={`inline-grid shrink-0 place-items-center ${className}`}>{logo}</span>;
  return (
    <span
      className={`inline-grid shrink-0 place-items-center overflow-hidden border border-linha bg-superficie ${className}`}
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.26 }}
    >
      {logo}
    </span>
  );
}
