/** Áudio sem texto confiável deve ficar para revisão humana. */
export function falhouTranscricaoAudio(recebeuAudio: boolean, transcricao: string | null | undefined): boolean {
  return recebeuAudio && !transcricao?.trim();
}

/** Só agenda a IA quando a conversa está liberada e o áudio foi transcrito. */
export function podeAgendarResposta(recebeuAudio: boolean, transcricao: string | null | undefined, conversaPausada: boolean): boolean {
  return !conversaPausada && !falhouTranscricaoAudio(recebeuAudio, transcricao);
}
