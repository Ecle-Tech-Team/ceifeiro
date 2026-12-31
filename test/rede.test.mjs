import test from 'node:test';
import assert from 'node:assert/strict';

import { abasDaRede, caminho, consolidar, pontosDeAtencao, variacao } from '../app/components/rede/consolidado.ts';
import { periodo } from '../app/components/relatorio/periodo.ts';
import { gerarPlanilha } from '../app/components/importacao/planilha.ts';

const NUMEROS = ['membros', 'congregados', 'novos_convertidos', 'sem_departamento', 'no_app', 'cadastros', 'cadastros_antes', 'visitantes', 'visitantes_antes', 'contatados', 'voltaram', 'viraram_membros', 'sem_contato',
  'departamentos', 'eventos', 'visitas_feitas', 'visitas_recebidas', 'pedidos', 'pedidos_entregues', 'pedidos_recusados', 'pedidos_parados', 'cartas', 'cartas_mudanca'];
const igreja = (id, extra = {}) => ({
  id_igreja: id, nome: `Igreja ${id}`, matriz: id === 1, pastor: 'Ana', setor: null, bairro: 'Centro', cidade: 'São Paulo', ...Object.fromEntries(NUMEROS.map((k) => [k, 0])), membros: 10,
  faixas: { criancas: 1, adolescentes: 0, jovens: 0, adultos: 0, idosos: 0 }, entradas: '100.00', saidas: '40.00', entradas_antes: '0.00', saidas_antes: '0.00',
  meses: [{ mes: '2026-01', entradas: '0.10', saidas: '0.00', visitantes: 1, cadastros: 0 }, { mes: '2026-02', entradas: '99.90', saidas: '40.00', visitantes: 0, cadastros: 2 }],
  categorias: [{ tipo: 'Entrada', categoria: 'Dízimo', valor: '75.00' }, { tipo: 'Entrada', categoria: 'Oferta Simples', valor: '25.00' }, { tipo: 'Saída', categoria: 'Eventos', valor: '40.00' }], ...extra,
});
const rede = (igrejas, extra = {}) => ({ periodo: { de: '2026-01-01', ate: '2026-02-28', meses: ['2026-01', '2026-02'], anterior: { de: '2025-11-01', ate: '2025-12-31' } }, hoje: '2026-06-01', igrejas, ...extra });

test('consolidar: soma números, meses, idades e categorias de todas as igrejas', () => {
  const t = consolidar([igreja(1), igreja(2, { entradas: '0.05', categorias: [{ tipo: 'Entrada', categoria: 'Oferta Simples', valor: '100.00' }] })]);
  assert.deepEqual([t.membros, t.faixas.criancas, t.entradas, t.saidas], [20, 2, 10005n, 8000n]);
  assert.deepEqual(t.meses[0], { mes: '2026-01', entradas: 20n, saidas: 0n, visitantes: 2, cadastros: 0 });
  assert.deepEqual(t.porEntrada, [{ nome: 'Oferta Simples', v: 12500n, pct: 63 }, { nome: 'Dízimo', v: 7500n, pct: 38 }]);
  assert.deepEqual(consolidar([]).meses, []);
});

test('variação: sem período anterior não inventa porcentagem', () => {
  assert.deepEqual([variacao(150n, 100n), variacao(80, 100), variacao(5, 0), variacao(0n, 10n)], [50, -20, null, -100]);
});

test('caminho do visitante: porcentagem sobre quem visitou', () => {
  const t = consolidar([igreja(1, { visitantes: 8, contatados: 6, voltaram: 4, viraram_membros: 1 })]);
  assert.deepEqual(caminho(t).map((e) => [e.n, e.pct]), [[8, 100], [6, 75], [4, 50], [1, 13]]);
  assert.deepEqual(caminho(consolidar([igreja(1)])).map((e) => e.pct), [0, 0, 0, 0]);
});

test('pontos de atenção: só o que merece uma conversa', () => {
  const textos = (extra, r) => pontosDeAtencao(rede([igreja(2, extra)], r)).flatMap((p) => p.textos);
  assert.deepEqual(pontosDeAtencao(rede([igreja(1), igreja(2)])), []); // igreja em dia não aparece
  assert.deepEqual(textos({ pastor: null, membros: 0 }), ['Está sem pastor no sistema.', 'Ainda não cadastrou membros.']);
  assert.deepEqual(textos({ saidas: '150.50' }), ['Gastou R$ 50,50 a mais do que recebeu.']);
  assert.deepEqual(textos({ entradas_antes: '200.00' }), ['As entradas caíram 50% em relação ao período anterior.']);
  assert.deepEqual(textos({ entradas_antes: '110.00' }), []);
  assert.deepEqual(textos({ sem_contato: 1, pedidos_parados: 2 }), ['Um visitante espera o primeiro contato há mais de 7 dias.', '2 pedidos estão sem resposta há mais de 7 dias.']);
  // Sem nenhum lançamento: um aviso só, não dois.
  const parada = { entradas: '0.00', saidas: '0.00', entradas_antes: '200.00' };
  assert.deepEqual(textos(parada), ['Não tem lançamentos no financeiro neste período.']);
  // Nos primeiros dias do período ainda é cedo para cobrar.
  assert.deepEqual(textos(parada, { hoje: '2026-01-05' }), []);
});

test('planilha: uma aba por parte escolhida, dinheiro como número', async () => {
  const todas = { resumo: true, igrejas: true, meses: true, categorias: true };
  const abas = abasDaRede(rede([igreja(1), igreja(2, { pastor: null })]), todas);
  assert.deepEqual(abas.map((a) => a.nome), ['Resumo', 'Igrejas', 'Mês a mês', 'Categorias']);
  for (const a of abas) for (const l of a.linhas) assert.equal(l.length, a.titulos.length, a.nome);
  const [resumo, igrejas, meses] = abas;
  assert.deepEqual(resumo.linhas.find(([k]) => k === 'Resultado').slice(1), [{ reais: 120 }, { reais: 0 }]);
  assert.deepEqual(igrejas.linhas[1].slice(0, 7), ['Igreja 2', 'Filial', 'Sem pastor', 'São Paulo', { reais: 100 }, { reais: 40 }, { reais: 60 }]);
  assert.equal(meses.linhas.length, 4);
  assert.deepEqual(abasDaRede(rede([igreja(1)]), { ...todas, igrejas: false, meses: false }).map((a) => a.nome), ['Resumo', 'Categorias']);
  assert.ok((await gerarPlanilha(abas).arrayBuffer()).byteLength > 1000);
});

test('períodos: sempre meses inteiros, inclusive na virada do ano', () => {
  const em = (ano, mes, dia) => new Date(ano, mes - 1, dia);
  assert.deepEqual(periodo('mes', em(2026, 2, 10)), ['2026-02-01', '2026-02-28']);
  assert.deepEqual(periodo('ant', em(2027, 1, 31)), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(periodo('doze', em(2026, 12, 29)), ['2026-01-01', '2026-12-31']);
  assert.deepEqual(periodo('doze', em(2027, 2, 28)), ['2026-03-01', '2027-02-28']);
  assert.deepEqual(periodo('ano', em(2026, 6, 1)), ['2026-01-01', '2026-12-31']);
});
