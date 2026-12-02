export type Resultado = {
  ok: boolean;
  mensagem?: string;
  ir?: string;
  dados?: Record<string, unknown>;
} | null;
