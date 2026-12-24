import test from 'node:test';
import assert from 'node:assert/strict';

import { criarFila } from '../app/api/fila.ts';

const pausa = (ms = 20) => new Promise((resolve) => { setTimeout(resolve, ms); });
const resposta = (status) => Object.assign(new Error(String(status)), { response: { status } });
const nova = () => criarFila([0, 1, 1]);
const envio = (enviar, avisos, extra = {}) => ({ enviar, ok: (r) => avisos.push(['ok', r]), falhou: (e) => avisos.push(['falhou', e?.response?.status ?? null]), ...extra });

test('envia um por vez, na ordem dos toques', async () => {
  const fila = nova(), ordem = [];
  const passo = (n, ms) => async () => { ordem.push(`início ${n}`); await pausa(ms); ordem.push(`fim ${n}`); };
  fila.incluir(envio(passo(1, 15), []));
  fila.incluir(envio(passo(2, 1), []));
  assert.equal(fila.ver().pendentes, 2);
  await pausa(60);
  assert.deepEqual(ordem, ['início 1', 'fim 1', 'início 2', 'fim 2']);
  assert.deepEqual(fila.ver(), { pendentes: 0, parada: false });
});

test('recusa do servidor não é repetida e não segura os próximos', async () => {
  const fila = nova(), avisos = [];
  let vezes = 0;
  fila.incluir(envio(async () => { vezes += 1; throw resposta(409); }, avisos));
  fila.incluir(envio(async () => 'b', avisos));
  await pausa();
  assert.equal(vezes, 1);
  assert.deepEqual(avisos, [['falhou', 409], ['ok', 'b']]);
});

test('sem resposta: tenta três vezes, para, e continua quando a pessoa pede', async () => {
  const fila = nova(), avisos = [];
  let vezes = 0, fora = true;
  fila.incluir(envio(async () => { vezes += 1; if (fora) throw new Error('sem rede'); return 'a'; }, avisos));
  await pausa(40);
  assert.equal(vezes, 3);
  assert.deepEqual(fila.ver(), { pendentes: 1, parada: true });
  assert.deepEqual(avisos, []);
  fora = false;
  fila.tentarDeNovo();
  await pausa();
  assert.deepEqual(avisos, [['ok', 'a']]);
  assert.deepEqual(fila.ver(), { pendentes: 0, parada: false });
});

test('exclusão repetida: "não existe mais" é sucesso só depois de uma tentativa sem resposta', async () => {
  const fila = nova(), avisos = [];
  let vez = 0;
  fila.incluir(envio(async () => { vez += 1; throw vez === 1 ? new Error('sem rede') : resposta(403); }, avisos, { exclusao: true }));
  fila.incluir(envio(async () => { throw resposta(403); }, avisos, { exclusao: true }));
  await pausa(40);
  assert.deepEqual(avisos, [['ok', undefined], ['falhou', 403]]);
});

test('descartar desfaz tudo o que faltava e libera a fila', async () => {
  const fila = nova(), avisos = [];
  fila.incluir(envio(async () => { throw new Error('sem rede'); }, avisos));
  fila.incluir(envio(async () => 'nunca', avisos));
  await pausa(40);
  fila.descartar();
  assert.deepEqual(avisos, [['falhou', null], ['falhou', null]]);
  fila.incluir(envio(async () => 'c', avisos));
  await pausa();
  assert.deepEqual(avisos.at(-1), ['ok', 'c']);
});
