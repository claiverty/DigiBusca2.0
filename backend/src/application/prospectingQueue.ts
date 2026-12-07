import { randomUUID } from "node:crypto";

import { iniciarProspeccao } from "@/backend/application/aiAgent";
import { EnvioBloqueado } from "@/backend/application/conversation";
import { db } from "@/backend/data/firestore";

const CHAVE = "reservaFilaProspeccao";
const INTERVALO = 15_000;
const RESERVA_MS = 3 * 60_000;
const TRAVAS_GERAIS = new Set(["pausado", "espacamento", "limite_diario", "fora_do_horario", "sem_provedor", "desconectado", "ia_indisponivel"]);
let iniciada = false;

async function processarFila() {
  const fila = await db.negocio.findMany({
    where: { etapa: "VALIDADO" },
    orderBy: [{ etapaEm: "asc" }, { id: "asc" }],
    select: { id: true, etapaEm: true, prospeccaoEmAndamento: true, prospeccaoRetomarEm: true, conversaPausada: true, semWhatsapp: true, whatsapp: true },
  });
  const lead = fila.find((n) => n.whatsapp && !n.semWhatsapp && !n.conversaPausada && !n.prospeccaoEmAndamento && !(n.prospeccaoRetomarEm && n.prospeccaoRetomarEm.getTime() > Date.now()));
  if (!lead) return;

  const dono = randomUUID();
  const reservou = await db.$transaction(async (tx) => {
    const atual = await tx.config.findUnique({ where: { chave: CHAVE } });
    const venceEm = Number(atual?.valor.split(":")[1] ?? 0);
    if (venceEm > Date.now()) return false;
    const valor = `${dono}:${Date.now() + RESERVA_MS}`;
    await tx.config.upsert({ where: { chave: CHAVE }, create: { chave: CHAVE, valor }, update: { valor } });
    return true;
  });
  if (!reservou) return;

  try {
    try {
      await iniciarProspeccao(lead.id, { agente: "IA" });
    } catch (erro) {
      const conhecido = erro instanceof EnvioBloqueado;
      const mensagem = erro instanceof Error ? erro.message : "Aguardando nova tentativa.";
      const liberaEm = conhecido ? erro.extra.liberaEm : null;
      const horario = liberaEm ? new Date(liberaEm).toLocaleString("pt-BR", {
        timeZone: process.env.TZ_NEGOCIO || "America/Sao_Paulo",
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
      }) : null;
      const aviso = horario ? `Envio a partir de ${horario}.` : mensagem;
      const travaGeral = conhecido && TRAVAS_GERAIS.has(erro.motivo);
      await db.$transaction(async (tx) => {
        const atual = await tx.negocio.findUnique({ where: { id: lead.id } });
        if (atual?.etapa !== "VALIDADO" || atual.etapaEm?.getTime() !== lead.etapaEm?.getTime()) return;
        if (travaGeral && atual.prospeccaoAviso === aviso) return;
        await tx.negocio.update({ where: { id: lead.id }, data: {
          prospeccaoAviso: aviso,
          prospeccaoRetomarEm: travaGeral ? null : new Date(Date.now() + 5 * 60_000),
        } });
      });
    }
  } finally {
    await db.$transaction(async (tx) => {
      const atual = await tx.config.findUnique({ where: { chave: CHAVE } });
      if (atual?.valor.startsWith(`${dono}:`)) await tx.config.update({ where: { chave: CHAVE }, data: { valor: "" } });
    });
  }
}

export function iniciarFilaProspeccao() {
  if (iniciada) return;
  iniciada = true;
  console.info("[fila de prospecção] Processador iniciado.");
  const rodar = async () => {
    try {
      await processarFila();
    } catch (erro) {
      console.error("[fila de prospecção]", erro instanceof Error ? erro.message : erro);
    } finally {
      setTimeout(() => void rodar(), INTERVALO).unref();
    }
  };
  setTimeout(() => void rodar(), INTERVALO).unref();
}
