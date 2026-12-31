// Contas do relatório da rede (GET /rede/relatorio): soma das igrejas, comparação com o período
// anterior, pontos de atenção e as abas do Excel. Sem React, para o teste rodar direto no Node.
import type { Aba, CelulaXlsx } from '@/app/components/importacao/planilha';
import { fatias, pctDe, type Fatia } from '../relatorio/fatias.ts';
import { brl, cents } from '../../utils/money.ts';

const NUMEROS = ['membros', 'congregados', 'novos_convertidos', 'sem_departamento', 'no_app', 'cadastros', 'cadastros_antes', 'visitantes', 'visitantes_antes', 'contatados', 'voltaram',
  'viraram_membros', 'sem_contato', 'departamentos', 'eventos', 'visitas_feitas', 'visitas_recebidas', 'pedidos', 'pedidos_entregues', 'pedidos_recusados', 'pedidos_parados',
  'cartas', 'cartas_mudanca'] as const;
const DINHEIRO = ['entradas', 'saidas', 'entradas_antes', 'saidas_antes'] as const;
export const FAIXAS = [['criancas', 'Crianças (até 11)'], ['adolescentes', 'Adolescentes (12 a 17)'], ['jovens', 'Jovens (18 a 29)'], ['adultos', 'Adultos (30 a 59)'], ['idosos', 'Idosos (60 ou mais)']] as const;

type Numeros = Record<(typeof NUMEROS)[number], number>;
type Faixas = Record<(typeof FAIXAS)[number][0], number>;
type Tipo = 'Entrada' | 'Saída';

/** Uma igreja como a API manda: dinheiro em texto ("1234.56"). */
export type Igreja = Numeros & Record<(typeof DINHEIRO)[number], string> & {
  id_igreja: number; nome: string; matriz: boolean; pastor: string | null; setor: string | null; bairro: string; cidade: string; faixas: Faixas;
  meses: { mes: string; entradas: string; saidas: string; visitantes: number; cadastros: number }[];
  categorias: { tipo: Tipo; categoria: string; valor: string }[];
};
export type DadosRede = { periodo: { de: string; ate: string; meses: string[]; anterior: { de: string; ate: string } }; hoje: string; igrejas: Igreja[] };

export type Mes = { mes: string; entradas: bigint; saidas: bigint; visitantes: number; cadastros: number };
/** Uma ou mais igrejas somadas: dinheiro em centavos. */
export type Total = Numeros & Record<(typeof DINHEIRO)[number], bigint> & { faixas: Faixas; meses: Mes[]; porEntrada: Fatia[]; porSaida: Fatia[] };

export function consolidar(igrejas: Igreja[]): Total {
  const soma = (f: (i: Igreja) => number) => igrejas.reduce((t, i) => t + f(i), 0);
  const somaC = (f: (i: Igreja) => string) => igrejas.reduce((t, i) => t + cents(f(i)), 0n);
  const por = (tipo: Tipo) => fatias(igrejas.flatMap((i) => i.categorias.filter((c) => c.tipo === tipo).map((c) => [c.categoria, cents(c.valor)] as const)));
  return {
    ...Object.fromEntries(NUMEROS.map((k) => [k, soma((i) => i[k])])) as Numeros,
    ...Object.fromEntries(DINHEIRO.map((k) => [k, somaC((i) => i[k])])) as Record<(typeof DINHEIRO)[number], bigint>,
    faixas: Object.fromEntries(FAIXAS.map(([k]) => [k, soma((i) => i.faixas[k])])) as Faixas,
    meses: (igrejas[0]?.meses ?? []).map(({ mes }, n) => ({
      mes, entradas: somaC((i) => i.meses[n].entradas), saidas: somaC((i) => i.meses[n].saidas), visitantes: soma((i) => i.meses[n].visitantes), cadastros: soma((i) => i.meses[n].cadastros),
    })),
    porEntrada: por('Entrada'),
    porSaida: por('Saída'),
  };
}

/** Diferença em % sobre o período anterior. null: antes não havia nada para comparar. */
export const variacao = (atual: bigint | number, antes: bigint | number) => (Number(antes) > 0 ? Math.round((Number(atual) / Number(antes) - 1) * 100) : null);

/** Do visitante ao membro: quantos dos que visitaram no período chegaram a cada etapa. */
export const caminho = (t: Total) => ([['Visitaram', t.visitantes], ['Tiveram contato', t.contatados], ['Voltaram', t.voltaram], ['Viraram membros', t.viraram_membros]] as const)
  .map(([nome, n]) => ({ nome, n, pct: pctDe(n, t.visitantes) }));

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : `${n.toLocaleString('pt-BR')} ${varios}`);
const DIA = 86_400_000;
/** Com poucos dias de período, "sem lançamentos" e "caiu" ainda não querem dizer nada. */
const DIAS_PARA_COBRAR = 10;
const QUEDA = -20;

export type Ponto = { id_igreja: number; igreja: string; textos: string[] };

/** O que pede uma conversa com o pastor da igreja. */
export function pontosDeAtencao({ periodo, hoje, igrejas }: DadosRede): Ponto[] {
  const fim = hoje < periodo.ate ? hoje : periodo.ate;
  const jaDa = (Date.parse(fim) - Date.parse(periodo.de)) / DIA + 1 >= DIAS_PARA_COBRAR;
  return igrejas.flatMap((i) => {
    const [ent, sai] = [cents(i.entradas), cents(i.saidas)];
    const queda = variacao(ent, cents(i.entradas_antes));
    const todos: (string | false)[] = [
      !i.pastor && 'Está sem pastor no sistema.',
      i.membros === 0 && 'Ainda não cadastrou membros.',
      jaDa && ent === 0n && sai === 0n && 'Não tem lançamentos no financeiro neste período.',
      sai > ent && `Gastou ${brl(sai - ent)} a mais do que recebeu.`,
      jaDa && (ent > 0n || sai > 0n) && queda !== null && queda <= QUEDA && `As entradas caíram ${-queda}% em relação ao período anterior.`,
      i.sem_contato > 0 && `${plural(i.sem_contato, 'Um visitante espera', 'visitantes esperam')} o primeiro contato há mais de 7 dias.`,
      i.pedidos_parados > 0 && `${plural(i.pedidos_parados, 'Um pedido está', 'pedidos estão')} sem resposta há mais de 7 dias.`,
    ];
    const textos = todos.filter((t): t is string => !!t);
    return textos.length ? [{ id_igreja: i.id_igreja, igreja: i.nome, textos }] : [];
  });
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const nomeMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
export const nomeMesAno = (mes: string) => `${nomeMes(mes)}/${mes.slice(0, 4)}`;

export type Partes = 'resumo' | 'igrejas' | 'meses' | 'categorias';

/** As abas do Excel. "igrejas" já vem filtrado (a rede toda ou uma só). */
export function abasDaRede({ periodo, igrejas }: DadosRede, inc: Record<Partes, boolean>): Aba[] {
  const t = consolidar(igrejas);
  const reais = (v: bigint | string): CelulaXlsx => ({ reais: Number(typeof v === 'string' ? cents(v) : v) / 100 });
  const br = (d: string) => d.split('-').reverse().join('/');
  const abas: Aba[] = [];
  const aba = (nome: string, colunas: [string, number][], linhas: CelulaXlsx[][]) => abas.push({ nome, titulos: colunas.map(([c]) => c), larguras: colunas.map(([, w]) => w), linhas });
  if (inc.resumo) {
    aba('Resumo', [['Indicador', 30], [`${br(periodo.de)} a ${br(periodo.ate)}`, 26], [`${br(periodo.anterior.de)} a ${br(periodo.anterior.ate)}`, 26]], [
      ['Igrejas', igrejas.length, ''], ['Membros hoje', t.membros, ''], ['Entre eles, congregados', t.congregados, ''], ['Cadastros de membros', t.cadastros, t.cadastros_antes], ['Visitantes', t.visitantes, t.visitantes_antes],
      ['Visitantes que voltaram', t.voltaram, ''], ['Visitantes que viraram membros', t.viraram_membros, ''],
      ['Entradas', reais(t.entradas), reais(t.entradas_antes)], ['Saídas', reais(t.saidas), reais(t.saidas_antes)], ['Resultado', reais(t.entradas - t.saidas), reais(t.entradas_antes - t.saidas_antes)],
    ]);
  }
  if (inc.igrejas) {
    aba('Igrejas', [['Igreja', 34], ['Tipo', 10], ['Pastor', 28], ['Cidade', 20], ['Entradas', 16], ['Saídas', 16], ['Resultado', 16], ['Entradas antes', 16], ['Saídas antes', 16], ['Membros', 10], ['Congregados', 13], ['Cadastros', 11],
      ['Novos convertidos', 18], ['Sem departamento', 18], ['No app', 9], ...FAIXAS.map(([, nome]) => [nome, 22] as [string, number]), ['Visitantes', 11], ['Tiveram contato', 16], ['Voltaram', 10], ['Viraram membros', 16],
      ['Departamentos', 15], ['Eventos', 10], ['Visitas feitas', 14], ['Visitas recebidas', 17], ['Pedidos', 10], ['Pedidos entregues', 17], ['Pedidos recusados', 17], ['Cartas', 9], ['Cartas de mudança', 18]],
    igrejas.map((i) => [i.nome, i.matriz ? 'Matriz' : 'Filial', i.pastor ?? 'Sem pastor', i.cidade, reais(i.entradas), reais(i.saidas), reais(cents(i.entradas) - cents(i.saidas)), reais(i.entradas_antes), reais(i.saidas_antes), i.membros, i.congregados, i.cadastros,
      i.novos_convertidos, i.sem_departamento, i.no_app, ...FAIXAS.map(([k]) => i.faixas[k]), i.visitantes, i.contatados, i.voltaram, i.viraram_membros,
      i.departamentos, i.eventos, i.visitas_feitas, i.visitas_recebidas, i.pedidos, i.pedidos_entregues, i.pedidos_recusados, i.cartas, i.cartas_mudanca]));
  }
  if (inc.meses) {
    aba('Mês a mês', [['Mês', 12], ['Igreja', 34], ['Entradas', 16], ['Saídas', 16], ['Resultado', 16], ['Visitantes', 11], ['Cadastros', 11]],
      igrejas.flatMap((i) => i.meses.map((m) => [nomeMesAno(m.mes), i.nome, reais(m.entradas), reais(m.saidas), reais(cents(m.entradas) - cents(m.saidas)), m.visitantes, m.cadastros])));
  }
  if (inc.categorias) {
    aba('Categorias', [['Igreja', 34], ['Tipo', 10], ['Categoria', 28], ['Valor', 16]],
      igrejas.flatMap((i) => [...i.categorias].sort((a, b) => a.tipo.localeCompare(b.tipo) || Number(cents(b.valor) - cents(a.valor))).map((c) => [i.nome, c.tipo, c.categoria, reais(c.valor)])));
  }
  return abas;
}
