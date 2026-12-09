import test from 'node:test'
import assert from 'node:assert/strict'
import { decidirLoteSeguinte } from '../servicos/busca/src/searchProgress.ts'

const estado = (overrides = {}) => ({
  encontrados: 5,
  alvo: 10,
  ...overrides,
})

test('busca continua coletando enquanto ainda não atingiu a meta nem o fim', () => {
  assert.equal(decidirLoteSeguinte(estado()), 'continuar')
})

test('busca termina ao atingir a meta, mesmo se a lista também tiver acabado', () => {
  assert.equal(decidirLoteSeguinte(estado({ encontrados: 10, fimDaLista: true })), 'alvo_atingido')
})

test('busca parcial informa quando o Maps chegou ao fim da lista', () => {
  assert.equal(decidirLoteSeguinte(estado({ fimDaLista: true })), 'fim_da_lista')
})

test('busca parcial diferencia tempo esgotado de lista sem resultados', () => {
  assert.equal(decidirLoteSeguinte(estado({ tempoEsgotado: true })), 'limite_tempo')
})

