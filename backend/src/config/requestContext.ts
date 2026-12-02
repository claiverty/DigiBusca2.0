import { AsyncLocalStorage } from "node:async_hooks";
import type { IncomingMessage, ServerResponse } from "node:http";

export type RequestContext = {
  req: IncomingMessage;
  res: ServerResponse;
};

const contextoHttp = new AsyncLocalStorage<RequestContext>();

export function withRequestContext<T>(
  req: IncomingMessage,
  res: ServerResponse,
  executar: () => T,
): T {
  return contextoHttp.run({ req, res }, executar);
}

export function getRequestContext(): RequestContext | undefined {
  return contextoHttp.getStore();
}
