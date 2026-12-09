export type MotivoParcialBusca =
  | "fim_da_lista"
  | "lista_sem_novos"
  | "limite_tempo";

export type EstadoLoteBusca = {
  encontrados: number;
  alvo: number;
  fimDaLista?: boolean;
  listaParada?: boolean;
  tempoEsgotado?: boolean;
};

export function decidirLoteSeguinte(estado: EstadoLoteBusca): "alvo_atingido" | "continuar" | MotivoParcialBusca {
  if (estado.encontrados >= estado.alvo) return "alvo_atingido";
  if (estado.tempoEsgotado) return "limite_tempo";
  if (estado.fimDaLista) return "fim_da_lista";
  if (estado.listaParada) return "lista_sem_novos";
  return "continuar";
}
