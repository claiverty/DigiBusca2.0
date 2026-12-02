type ValorSerializado = null | boolean | number | string | ValorSerializado[] | { [chave: string]: ValorSerializado };

export function serializar(valor: unknown): ValorSerializado {
  if (valor === null || typeof valor === "string" || typeof valor === "boolean") return valor;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "bigint") return { __digibuscaTipo: "bigint", valor: String(valor) };
  if (valor instanceof Date) return { __digibuscaTipo: "data", valor: valor.toISOString() };
  if (Array.isArray(valor)) return valor.map(serializar);
  if (typeof valor === "object") {
    const objeto: Record<string, ValorSerializado> = {};
    for (const [chave, item] of Object.entries(valor)) {
      if (item !== undefined && typeof item !== "function") objeto[chave] = serializar(item);
    }
    return objeto;
  }
  return null;
}

export function restaurar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(restaurar);
  if (!valor || typeof valor !== "object") return valor;
  const objeto = valor as Record<string, unknown>;
  if (objeto.__digibuscaTipo === "data" && typeof objeto.valor === "string") return new Date(objeto.valor);
  if (objeto.__digibuscaTipo === "bigint" && typeof objeto.valor === "string") return BigInt(objeto.valor);
  return Object.fromEntries(Object.entries(objeto).map(([chave, item]) => [chave, restaurar(item)]));
}
