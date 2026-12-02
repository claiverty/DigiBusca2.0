export class RedirecionarPagina extends Error {
  constructor(readonly destino: string, readonly permanente = false) {
    super(`Redirecionar para ${destino}`);
    this.name = "RedirecionarPagina";
  }
}
