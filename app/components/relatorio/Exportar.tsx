'use client'
import React from 'react';

import type { Aba } from '@/app/components/importacao/planilha';
import { registrarAtividade } from '@/app/components/lgpd/Atividades';
import { brDate } from '@/app/utils/date';
import { brl, cents } from '@/app/utils/money';
import { DialogoExportar, Folha } from './DialogoExportar';
import type { Fatia } from './fatias';

// O que sai no PDF e no Excel do relatório financeiro do período.

export type Lancamento = { id_financas: number; tipo: 'Entrada' | 'Saída'; categoria: string; valor: string; data: string; descricao?: string | null; contribuinte?: string | null };
export type DadosRelatorio = {
  igreja: string;
  emitidoPor: string;
  perNome: string;
  de: string;
  ate: string;
  ent: bigint;
  sai: bigint;
  catsE: Fatia[];
  catsS: Fatia[];
  lancamentos: Lancamento[]; // já filtrados pelo período, em ordem de data
};
type Inclui = { res: boolean; cat: boolean; lan: boolean };

const reais = (c: bigint) => ({ reais: Number(c) / 100 });
const assinado = (l: Lancamento) => (l.tipo === 'Saída' ? -cents(l.valor) : cents(l.valor));

function TabelaCategorias({ titulo, itens }: { titulo: string; itens: Fatia[] }) {
  return (
    <div>
      <h2 className="rl-h2">{titulo}</h2>
      {itens.length === 0 ? <p className="rl-vazio">Nada no período.</p> : (
        <table className="rl-cat">
          <tbody>
            {itens.map((c) => <tr key={c.nome}><td>{c.nome}</td><td className="r b">{brl(c.v)}</td><td className="r m">{c.pct}%</td></tr>)}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RelatorioDoc({ d, inc, geradoEm }: { d: DadosRelatorio; inc: Inclui; geradoEm: string }) {
  return (
    <Folha igreja={d.igreja} titulo="Relatório financeiro" de={d.de} ate={d.ate} emitidoPor={d.emitidoPor} geradoEm={geradoEm}>
      {inc.res && (
        <section className="rl-kpis" aria-label="Resumo do período">
          <div><p>Entradas</p><b className="pos">{brl(d.ent)}</b></div>
          <div><p>Saídas</p><b className="neg">{brl(d.sai)}</b></div>
          <div className="res"><p>Resultado</p><b>{brl(d.ent - d.sai)}</b></div>
        </section>
      )}
      {inc.cat && (
        <section className="rl-cats" aria-label="Totais por categoria">
          <TabelaCategorias titulo="Entradas por categoria" itens={d.catsE} />
          <TabelaCategorias titulo="Saídas por categoria" itens={d.catsS} />
        </section>
      )}
      {inc.lan && (
        <section aria-label="Lista de lançamentos">
          <h2 className="rl-h2">Lançamentos</h2>
          <table className="rl-lan">
            <thead><tr><th>Data</th><th>Descrição</th><th className="r">Valor</th><th>Tipo</th></tr></thead>
            <tbody>
              {d.lancamentos.map((l) => (
                <tr key={l.id_financas}>
                  <td className="m">{brDate(l.data)}</td>
                  <td><b>{l.descricao || l.categoria}</b><span className="m"> · {l.categoria}{l.contribuinte ? ` · ${l.contribuinte}` : ''}</span></td>
                  <td className={`r b ${l.tipo === 'Saída' ? 'neg' : 'pos'}`}>{brl(assinado(l), true)}</td>
                  <td className="m">{l.tipo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </Folha>
  );
}

function planilha(d: DadosRelatorio, inc: Inclui): Aba[] {
  const abas: Aba[] = [];
  if (inc.res) abas.push({
    nome: 'Resumo', titulos: ['Item', 'Valor'], larguras: [22, 34],
    linhas: [
      ['Igreja', d.igreja],
      ['Período', `${brDate(d.de)} a ${brDate(d.ate)}`],
      ['Entradas', reais(d.ent)],
      ['Saídas', reais(d.sai)],
      ['Resultado', reais(d.ent - d.sai)],
    ],
  });
  if (inc.cat) abas.push({
    nome: 'Categorias', titulos: ['Tipo', 'Categoria', 'Valor', '% do tipo'], larguras: [10, 30, 16, 10],
    linhas: [
      ...d.catsE.map((c) => ['Entrada', c.nome, reais(c.v), `${c.pct}%`]),
      ...d.catsS.map((c) => ['Saída', c.nome, reais(c.v), `${c.pct}%`]),
    ],
  });
  if (inc.lan) abas.push({
    nome: 'Lançamentos', titulos: ['Data', 'Tipo', 'Categoria', 'Descrição', 'Contribuinte', 'Valor'], larguras: [12, 10, 26, 34, 26, 16],
    linhas: d.lancamentos.map((l) => [{ data: String(l.data).slice(0, 10) }, l.tipo, l.categoria, l.descricao || '', l.contribuinte || '', reais(assinado(l))]),
  });
  return abas;
}

export default function ExportarRelatorio({ open, onClose, dados }: { open: boolean; onClose: () => void; dados: DadosRelatorio }) {
  const { de, ate } = dados;
  return (
    <DialogoExportar
      open={open}
      onClose={onClose}
      subtitulo={`${dados.perNome} · ${brDate(de)} – ${brDate(ate)}`}
      partes={[['res', 'Resumo do período (entradas, saídas e resultado)'], ['cat', 'Totais por categoria'], ['lan', 'Lista de lançamentos']]}
      arquivo={`relatorio-financeiro-${de}-a-${ate}`}
      registrar={(formato) => registrarAtividade('relatorio.exportar', `${formato}, ${de} a ${ate}`)}
      abas={(inc) => planilha(dados, inc)}
      folha={(inc, geradoEm) => <RelatorioDoc d={dados} inc={inc} geradoEm={geradoEm} />}
    />
  );
}
