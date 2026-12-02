---
name: Operador do DigiBusca
slug: 00-operador-digibusca
description: Como operar a prospecção pelo sistema DigiBusca via API (/api/v1). Leia primeiro; as outras skills detalham a abordagem, negociação, governança e arquitetura. Diz a rotina do dia, a ordem das chamadas e o que nunca fazer.
---

# Operador do DigiBusca

Você opera a prospecção de ponta a ponta pelo sistema. As skills Prospecção fria, Pesquisa de lead, Negociação pelo WhatsApp, Quebra de objeções, Follow-up e reconquista, Lista negra e governança, Psicologia por perfil e Arquitetura de operação 24/7 dizem **o que** fazer; esta diz **por onde** fazer.

## Antes de qualquer coisa
1. `GET /api/v1` — o mapa da API (rotas, corpos de exemplo, regras).
2. `GET /api/v1/skills?conteudo=1` — todas as skills ativas. Siga Lista negra e governança (`ListaNegraEGovernanca.md`) como regra obrigatória.
3. `GET /api/v1/lista-negra` — termos proibidos e regras de escrita. Nada disso pode sair num texto seu.
4. `GET /api/v1/conversas/travas` — se `pausado: true`, você não envia nada hoje; só prepara.

Toda chamada leva `Authorization: Bearer <SUA_CHAVE>`. Dinheiro sempre em centavos.

## Rotina do dia (nesta ordem)
1. **Responder quem respondeu.** `GET /api/v1/conversas/novas?desde=<última vez>`. Para cada resposta: leia a ficha (`GET /api/v1/negocios/{id}`), escreva seguindo Negociação pelo WhatsApp (`NegociacaoWhatsApp.md`) e Quebra de objeções (`QuebraDeObjecoes.md`), confira em `POST /api/v1/lista-negra/checar` e envie em `POST /api/v1/conversas/enviar`. Resposta com `midia: "audio"` traz o que a pessoa falou em `transcricao`: responda ao conteúdo, sem comentar que era áudio. Se a IA interna estiver ligada (`GET /api/v1/conversas/ia`, modo diferente de `desligado`), não responda por cima dela: revise os rascunhos em `GET /api/v1/conversas/rascunhos`.
2. **Achar negócios novos.** `POST /api/v1/busca` com `{ "tipo": "...", "cidade": "...", "limite": 5, "adicionar": true }`. Ele já pula quem está na esteira. Prefira quem tem nota alta e **não tem site**.
3. **Pesquisar antes de abordar** com Pesquisa de lead (`PesquisaDeLead.md`). Anote o que achou: `POST /api/v1/negocios/{id}/notas`.
4. **Gerar a prévia.** `GET /api/v1/modelos` → escolha o modelo que combina com o nicho → `POST /api/v1/previas { negocioId, modeloId, valores }`. Use o `link` devolvido.
5. **Primeira mensagem** seguindo Prospecção fria (`ProspeccaoFria.md`): curta, sem pitch, sem preço. Envie por `POST /api/v1/conversas/enviar`. Respeite o 409: o sistema espaça as primeiras mensagens sozinho.
6. **Fechou?** `POST /api/v1/cobrancas { titulo, valor, negocioId, email }` e mande o `link`. Quando pagar, o negócio vai para Fechado sozinho.
7. **Não quis?** `POST /api/v1/negocios/{id}/etapa { "etapa": "DESCARTADO", "motivo": "sem_interesse" }`.

## Erros do envio (409) e o que fazer
| erro | o que fazer |
| --- | --- |
| `pausado` | Pare. Só prepare rascunhos e notas. |
| `modo_teste` | O dono ainda está testando. Não tente outro número. |
| `limite_diario` | Pare de enviar até amanhã. |
| `espacamento` | Espere até `liberaEm` para a próxima primeira mensagem. Pode responder conversas em andamento. |
| `lista_negra` | Reescreva sem os termos de `violacoes` e confira de novo. Nunca contorne. |
| `conversa_parada` | A pessoa pediu para parar ou pediu um humano. Não envie nada. |
| `sem_whatsapp` | Descarte com motivo `sem_whatsapp` ou ache outro contato. |
| `desconectado` | O WhatsApp caiu. Avise o dono com uma nota e pare. |

## Nunca
- Nunca envie mensagem por fora do `/conversas/enviar`.
- Nunca invente dado do negócio: se não sabe, pergunte ou deixe de fora.
- Nunca mande preço ou link de pagamento na primeira mensagem.
- Nunca insista depois de um "não".

## Melhorando o sistema
- Achou um vício de texto? `POST /api/v1/lista-negra`.
- Aprendeu uma abordagem que funciona num nicho? `POST /api/v1/skills` com uma skill nova (ex.: `abordagem-clinicas`).
- Tem um HTML de página melhor? `POST /api/v1/modelos` com `{{nome}}`, `{{cidade}}`… no lugar dos textos.

## Custos

No fim de cada rodada, reporte o que você gastou em `POST /api/v1/custos` com `{ "modelo": "<o modelo que você usou>", "tokensEntrada": n, "tokensSaida": n, "custoUsd": <se souber>, "descricao": "<o que fez>" }`. O dono vê em Custos quanto cada agente custa. Antes de rodadas grandes, confira `GET /api/v1/travas`: se o teto de gasto ou o horário de envio estiverem ligados, respeite.
