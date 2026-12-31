import test from 'node:test';
import assert from 'node:assert/strict';

import { acharDuplicado, dadosDaFicha, duplicadoDe, fichaDe, fichaVazia, nomeCargo, noRol, temCredencial } from '../app/components/membro/ficha.ts';
import { linhasDeMembros } from '../app/components/importacao/planilha.ts';

const HOJE = '2026-12-31';

test('o que vai para a API: congregado sem batismo nem cargo, e sem cargo não há consagração', () => {
  const cheia = { ...fichaVazia(), batismo: '1999-01-02', cargo: 'diacono', consagrado_em: '2010-01-02' };
  assert.deepEqual(dadosDaFicha(cheia, HOJE), { vinculo: 'membro', batismo: '1999-01-02', cargo: 'diacono', consagrado_em: '2010-01-02', situacao: 'ativo', situacao_em: null });
  // Trocou o vínculo depois de preencher: o que ficou escondido no formulário não vai.
  assert.deepEqual(dadosDaFicha({ ...cheia, vinculo: 'congregado' }, HOJE), { vinculo: 'congregado', batismo: null, cargo: null, consagrado_em: null, situacao: 'ativo', situacao_em: null });
  assert.equal(dadosDaFicha({ ...cheia, cargo: '' }, HOJE).consagrado_em, null);
  assert.equal(dadosDaFicha({ ...cheia, situacao: 'transferido' }, HOJE).situacao_em, HOJE);
});

test('membro gravado antes da ficha continua membro ativo', () => {
  assert.deepEqual(fichaDe({}), fichaVazia());
  assert.ok(noRol({}));
  assert.deepEqual(['ativo', 'afastado', 'transferido', 'desligado', 'falecido'].map((situacao) => noRol({ situacao })), [true, true, false, false, false]);
});

test('credencial: só com cargo e ativo', () => {
  assert.deepEqual([temCredencial({ cargo: 'pastor' }), temCredencial({ cargo: null }), temCredencial({ cargo: 'pastor', situacao: 'afastado' })], [true, false, false]);
  assert.equal(nomeCargo('presbitero'), 'Presbítero');
  assert.equal(nomeCargo(null), '');
});

test('duplicado: mesmo nome, sem ligar para acento, caixa e espaço, e mesmo nascimento', () => {
  const lista = [{ id_membro: 1, nome: 'José da Silva', birth: '1980-01-02' }, { id_membro: 2, nome: 'Ana', birth: '1980-01-02' }];
  assert.equal(acharDuplicado(lista, ' jose  DA silva', '1980-01-02').id_membro, 1);
  for (const [nome, nasc] of [['José da Silva', '1980-01-03'], ['José', '1980-01-02'], ['', '1980-01-02'], ['Ana', '']]) assert.equal(acharDuplicado(lista, nome, nasc), undefined);
  assert.equal(duplicadoDe({ response: { data: { code: 'MEMBRO_DUPLICADO', duplicado: lista[0] } } }), lista[0]);
  assert.equal(duplicadoDe({ response: { data: { code: 'PLANO_LIMITE' } } }), null);
});

test('planilha: lê vínculo, batismo, cargo e consagração, com datas do Excel', () => {
  const [l] = linhasDeMembros({ base1904: false, tabela: [['Nome completo', 'Data de nascimento', 'Categoria', 'Data do batismo', 'Cargo ministerial', 'Consagrado em'], ['Paulo', 25569, 'Membro', 32874, 'Presbítero', '04/03/2005']] });
  assert.deepEqual([l.nascimento, l.vinculo, l.batismo, l.cargo, l.consagrado_em], ['1970-01-01', 'Membro', '1990-01-01', 'Presbítero', '04/03/2005']);
  // Planilha antiga, sem as colunas novas: vão vazias, e a API usa os padrões.
  const [antiga] = linhasDeMembros({ base1904: false, tabela: [['Nome', 'Nascimento'], ['Rute', '01/01/1970']] });
  assert.deepEqual([antiga.vinculo, antiga.batismo, antiga.cargo, antiga.consagrado_em], ['', '', '', '']);
});
