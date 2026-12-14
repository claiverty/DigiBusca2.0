import assert from "node:assert/strict";
import test from "node:test";

import { falhouTranscricaoAudio, podeAgendarResposta } from "../backend/src/domain/audioPolicy.ts";

test("áudio sem transcrição confiável é reconhecido como falha técnica", () => {
  assert.equal(falhouTranscricaoAudio(true, null), true);
  assert.equal(falhouTranscricaoAudio(true, "   "), true);
  assert.equal(falhouTranscricaoAudio(true, "Pode me ligar amanhã?"), false);
  assert.equal(falhouTranscricaoAudio(false, null), false);
});

test("a IA só recebe áudio transcrito e conversa liberada", () => {
  assert.equal(podeAgendarResposta(false, null, false), true, "mensagem de texto não depende de transcrição");
  assert.equal(podeAgendarResposta(true, "Tudo bem, pode mandar", false), true);
  assert.equal(podeAgendarResposta(true, null, false), false);
  assert.equal(podeAgendarResposta(true, "texto já transcrito", true), false);
});
