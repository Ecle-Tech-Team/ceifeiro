import test from 'node:test';
import assert from 'node:assert/strict';

import { abasDaIgreja, abasDoMembro, arquivoDaIgreja } from '../app/components/lgpd/exportacao.ts';
import { gerarPlanilha } from '../app/components/importacao/planilha.ts';

const LISTAS = ['usuarios', 'membros', 'departamentos', 'visitantes', 'visitante_contatos', 'financas', 'orcamento', 'informes_enviados', 'informes_pedidos', 'cartas', 'eventos', 'avisos',
  'escalas', 'visitas', 'visita_participantes', 'estoque', 'pedidos', 'grupo_agenda', 'grupo_presencas', 'grupo_hinos', 'app_pedidos', 'atividades'];
const dados = (extra = {}) => ({ igreja: { nome: 'Sede', saldo_atual: '10.50' }, ...Object.fromEntries(LISTAS.map((l) => [l, []])), ...extra });
const abas = (extra) => Object.fromEntries(abasDaIgreja(dados(extra)).map((a) => [a.nome, a]));
const celula = (aba, titulo, linha = 0) => aba.linhas[linha][aba.titulos.indexOf(titulo)];

test('uma aba por parte, com nomes que o Excel aceita, mesmo sem nada cadastrado', async () => {
  const lista = abasDaIgreja(dados());
  assert.equal(lista.length, LISTAS.length + 1);
  assert.equal(new Set(lista.map((a) => a.nome.toLowerCase())).size, lista.length);
  for (const a of lista) {
    assert.ok(a.nome.length <= 31 && !/[:\\/?*[\]]/.test(a.nome), a.nome);
    assert.equal(a.titulos.length, a.larguras.length);
  }
  const bytes = new Uint8Array(await gerarPlanilha(lista).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 2)], [0x50, 0x4b]);
});

test('membros: títulos do modelo de importação, datas de verdade e consentimento por extenso', () => {
  const { Membros } = abas({ membros: [{ nome: 'Ana', numero: '11987654321', birth: '1990-05-04', novo_convertido: 'Não', cod_membro: '007', consentimento_em: '2026-01-05', consentimento_forma: 'assinado', app_desde: '2026-06-02T02:30:00.000Z' }] });
  assert.deepEqual(Membros.titulos.slice(0, 6), ['Nome', 'Celular', 'Nascimento', 'Departamento', 'Novo convertido', 'Código']);
  assert.deepEqual(celula(Membros, 'Nascimento'), { data: '1990-05-04' });
  assert.equal(celula(Membros, 'Código'), '007');
  assert.equal(celula(Membros, 'Consentimento'), 'Ficha assinada em 05/01/2026');
  assert.equal(celula(Membros, 'No app desde'), '01/06/2026 23:30'); // Brasília
  assert.equal(celula(Membros, 'Responsável'), '');
});

test('financeiro: saída fica negativa, para a coluna somar o saldo', () => {
  const { Financeiro } = abas({ financas: [{ data: '2026-01-01', tipo: 'Entrada', valor: '100.10' }, { data: '2026-01-02', tipo: 'Saída', valor: '40.05' }] });
  assert.deepEqual([0, 1].map((n) => celula(Financeiro, 'Valor', n)), [{ reais: 100.1 }, { reais: -40.05 }]);
});

test('datas antes de 1900 vão como texto', () => {
  const { Departamentos } = abas({ departamentos: [{ nome: 'Coral', tipo: 'louvor', birth: '1898-07-09', membros: 3 }] });
  assert.equal(celula(Departamentos, 'Aniversário'), '09/07/1898');
});

test('texto maior que uma célula do Excel continua na linha de baixo, sem perder nada', () => {
  const conteudo = 'a😀'.repeat(20000); // 60.000 unidades
  const { Avisos } = abas({ avisos: [{ data_criacao: '2026-01-01T12:00:00.000Z', titulo: 'Longo', conteudo, is_global: 1 }] });
  const partes = Avisos.linhas.map((l) => l[2]);
  assert.ok(partes.length > 1 && partes.every((p) => p.length <= 32767));
  assert.equal(partes.join(''), conteudo);
  assert.deepEqual(Avisos.linhas.map((l) => l[1]), ['Longo', ...partes.slice(1).map(() => '')]);
});

test('louvor: hinos em ordem e cifra legível', () => {
  const r = abas({
    grupo_agenda: [{ data: '2026-01-01', hora: '19:30:00', tipo: 'ensaio', hinos: [{ ordem: 2, hinario: 'ccb', numero: 5 }, { ordem: 1, hinario: 'harpa', numero: 15 }] }],
    grupo_hinos: [{ grupo: 'Louvor', hinario: 'harpa', numero: 15, tom: 0, partes: [{ k: 'estrofe', obs: '2x', c: [0, 3, 4] }, { k: 'coro', obs: '', c: [6, 0] }] }],
  });
  assert.equal(celula(r['Agenda do louvor'], 'Hinos'), 'Harpa Cristã 15, Hinário 5 CCB 5');
  assert.equal(celula(r['Agenda do louvor'], 'Hora'), '19:30');
  assert.equal(celula(r['Hinos do louvor'], 'Tom'), 'Dó');
  assert.equal(celula(r['Hinos do louvor'], 'Estrutura e cifra'), 'Estrofe (2x): I IV V\nCoro: V7 I');
});

const membro = { membro: { nome: 'Ana', igreja: 'Sede', birth: '1990-05-04' }, contribuicoes: [], visitantes_convidados: [], informes_enviados: [], cartas: [], escalas: [], visitas: [], app: null };

test('membro sem o app: cadastro diz que não usa e não há abas do app', () => {
  const lista = abasDoMembro(membro);
  assert.deepEqual(lista.map((a) => a.nome), ['Cadastro', 'Contribuições', 'Visitantes convidados', 'Informes enviados', 'Cartas', 'Escalas', 'Visitas a outras igrejas']);
  assert.equal(Object.fromEntries(lista[0].linhas)['Usa o app'], 'Não');
});

test('membro com o app: conta, favoritos, vistos, playlists e presenças entram na planilha', () => {
  const r = Object.fromEntries(abasDoMembro({ ...membro,
    cartas: [{ ano: 2026, numero: 7, tipo: 'mud', destino: 'Outra', emitida_em: '2026-02-01', validade: '2026-03-01' }],
    escalas: [{ data: '2026-02-01', hora: '19:30:00', titulo: 'Culto', funcao: 'Som', status: 'troca', motivo: 'Viagem' }],
    app: {
      conta: { celular: '11987654321', hinario: 'harpa', notificacoes: 1, criado_em: '2026-01-02T12:00:00Z', termos_em: '2026-01-02T12:00:00Z', ultimo_acesso: null },
      favoritos: [{ hinario: 'harpa', numero: 15 }], recentes: [{ hinario: 'ccb', numero: 4, visto_em: '2026-01-03T12:00:00.000Z' }],
      playlists: [{ nome: 'Ceia', descricao: null, hinario: 'geral', numero: 2 }, { nome: 'Vazia', descricao: null, hinario: null, numero: null }],
      presencas: [{ titulo: 'Ensaio', data: '2026-02-03', status: 'nao' }], informes_pedidos: [2024, 2025],
    },
  }).map((a) => [a.nome, a]));
  const cadastro = Object.fromEntries(r.Cadastro.linhas);
  assert.equal(cadastro['Usa o app'], 'Sim');
  assert.equal(cadastro['No app desde'], '02/01/2026 09:00');
  assert.equal(cadastro['Último acesso ao app'], '');
  assert.equal(cadastro['Informes pedidos no app'], '2024, 2025');
  assert.deepEqual(r.Cartas.linhas[0].slice(0, 3), ['2026/007', 'Mudança', 'Outra']);
  assert.equal(celula(r.Escalas, 'Motivo da troca'), 'Viagem');
  assert.deepEqual(r['Hinos favoritos'].linhas, [['Harpa Cristã 15']]);
  assert.deepEqual(r['Hinos vistos'].linhas, [['Hinário 5 CCB 4', '03/01/2026 09:00']]);
  assert.deepEqual(r.Playlists.linhas, [['Ceia', '', 'Hinos Cristãos 2'], ['Vazia', '', '']]);
  assert.equal(celula(r['Presença no louvor'], 'Resposta'), 'Não vai');
});

test('membro que perdeu o acesso ao app: o que ele guardou continua na planilha', () => {
  const lista = abasDoMembro({ ...membro, app: { conta: null, favoritos: [{ hinario: 'harpa', numero: 15 }], recentes: [], playlists: [], presencas: [], informes_pedidos: [2025] } });
  const cadastro = Object.fromEntries(lista[0].linhas);
  assert.equal(cadastro['Usa o app'], 'Não');
  assert.equal(cadastro['Informes pedidos no app'], '2025');
  assert.deepEqual(lista.find((a) => a.nome === 'Hinos favoritos').linhas, [['Harpa Cristã 15']]);
});

test('nome do arquivo sem caracteres que o Windows recusa', () => {
  assert.equal(arquivoDaIgreja('Igreja A/B: "Sede"', '2026-12-29'), 'Ceifeiro - Igreja A B Sede - 2026-12-29.xlsx');
});
