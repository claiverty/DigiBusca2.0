export type Resultado = {
  ok: boolean;
  mensagem?: string;
  ir?: string;
  aviso?: boolean;
  manterAberto?: boolean;
  dados?: Record<string, unknown>;
} | null;
