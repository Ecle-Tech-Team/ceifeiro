'use client'
import React from 'react';

import { DialogoExportar, Folha } from '@/app/components/relatorio/DialogoExportar';
import { registrarAtividade } from '@/app/components/lgpd/Atividades';
import { brl, cents } from '@/app/utils/money';
import { brDate } from '@/app/utils/date';
import type { Fatia } from '@/app/components/relatorio/fatias';
import { abasDaRede, caminho, consolidar, FAIXAS, nomeMesAno, pontosDeAtencao, type DadosRede, type Partes } from './consolidado';

// Relatório da rede (ou de uma igreja dela) em PDF e Excel.

const PARTES: [Partes, string][] = [
  ['resumo', 'Resumo e pontos de atenção'],
  ['igrejas', 'Igreja por igreja'],
  ['meses', 'Mês a mês'],
  ['categorias', 'Totais por categoria'],
];

type Celula = string | number;
function Tabela({ titulo, colunas, linhas, total }: { titulo: string; colunas: string[]; linhas: Celula[][]; total?: Celula[] }) {
  return (
    <section>
      <h2 className="rl-h2">{titulo}</h2>
      <table className="rl-tab">
        <thead><tr>{colunas.map((c, i) => <th key={c} className={i ? 'r' : ''}>{c}</th>)}</tr></thead>
        <tbody>
          {linhas.map((l, n) => <tr key={n}>{l.map((c, i) => <td key={i} className={i ? 'r' : 'b'}>{c}</td>)}</tr>)}
          {total && <tr className="tot">{total.map((c, i) => <td key={i} className={i ? 'r' : ''}>{c}</td>)}</tr>}
        </tbody>
      </table>
    </section>
  );
}

function Documento({ d, escopo, emitidoPor, inc, geradoEm }: { d: DadosRede; escopo: string; emitidoPor: string; inc: Record<Partes, boolean>; geradoEm: string }) {
  const t = consolidar(d.igrejas);
  const pontos = pontosDeAtencao(d);
  const varias = d.igrejas.length > 1;
  const cats = (itens: Fatia[]) => itens.map((c) => [c.nome, brl(c.v), `${c.pct}%`]);
  const { anterior } = d.periodo;
  return (
    <Folha igreja={escopo} titulo={varias ? 'Relatório da rede' : 'Relatório da igreja'} de={d.periodo.de} ate={d.periodo.ate} emitidoPor={emitidoPor} geradoEm={geradoEm}>
      {inc.resumo && (
        <>
          <section className="rl-kpis" aria-label="Resumo do período">
            <div><p>Membros hoje</p><b>{t.membros}</b></div>
            <div><p>Visitantes</p><b>{t.visitantes}</b></div>
            <div><p>Viraram membros</p><b>{t.viraram_membros}</b></div>
            <div><p>Entradas</p><b className="pos">{brl(t.entradas)}</b></div>
            <div><p>Saídas</p><b className="neg">{brl(t.saidas)}</b></div>
            <div className="res"><p>Resultado</p><b>{brl(t.entradas - t.saidas)}</b></div>
          </section>
          <Tabela titulo="Comparação com o período anterior" colunas={['', `${brDate(d.periodo.de)} a ${brDate(d.periodo.ate)}`, `${brDate(anterior.de)} a ${brDate(anterior.ate)}`]} linhas={[
            ['Entradas', brl(t.entradas), brl(t.entradas_antes)], ['Saídas', brl(t.saidas), brl(t.saidas_antes)], ['Visitantes', t.visitantes, t.visitantes_antes], ['Cadastros de membros', t.cadastros, t.cadastros_antes],
          ]} />
          {pontos.length > 0 && (
            <section>
              <h2 className="rl-h2">Pontos de atenção</h2>
              <ul className="rl-pts">{pontos.map((p) => <li key={p.id_igreja}>{varias && <b>{p.igreja}: </b>}{p.textos.join(' ')}</li>)}</ul>
            </section>
          )}
          <div className="rl-cats">
            <Tabela titulo="Idade dos membros" colunas={['Faixa', 'Membros']} linhas={FAIXAS.map(([k, nome]) => [nome, t.faixas[k]])} />
            <Tabela titulo="Do visitante ao membro" colunas={['Etapa', 'Pessoas', '%']} linhas={caminho(t).map((e) => [e.nome, e.n, `${e.pct}%`])} />
          </div>
        </>
      )}
      {inc.igrejas && (
        <>
          <Tabela titulo="Financeiro por igreja" colunas={['Igreja', 'Entradas', 'Saídas', 'Resultado']}
            linhas={d.igrejas.map((i) => [i.nome, brl(cents(i.entradas)), brl(cents(i.saidas)), brl(cents(i.entradas) - cents(i.saidas))])}
            total={varias ? ['Total', brl(t.entradas), brl(t.saidas), brl(t.entradas - t.saidas)] : undefined} />
          <Tabela titulo="Pessoas por igreja" colunas={['Igreja', 'Membros', 'Cadastros', 'Visitantes', 'Voltaram', 'Viraram membros']}
            linhas={d.igrejas.map((i) => [i.nome, i.membros, i.cadastros, i.visitantes, i.voltaram, i.viraram_membros])}
            total={varias ? ['Total', t.membros, t.cadastros, t.visitantes, t.voltaram, t.viraram_membros] : undefined} />
          <Tabela titulo="Atividades por igreja" colunas={['Igreja', 'Departamentos', 'Eventos', 'Visitas feitas', 'Pedidos', 'Cartas']}
            linhas={d.igrejas.map((i) => [i.nome, i.departamentos, i.eventos, i.visitas_feitas, i.pedidos, i.cartas])}
            total={varias ? ['Total', t.departamentos, t.eventos, t.visitas_feitas, t.pedidos, t.cartas] : undefined} />
        </>
      )}
      {inc.meses && (
        <Tabela titulo="Mês a mês" colunas={['Mês', 'Entradas', 'Saídas', 'Resultado', 'Visitantes', 'Cadastros']}
          linhas={t.meses.map((m) => [nomeMesAno(m.mes), brl(m.entradas), brl(m.saidas), brl(m.entradas - m.saidas), m.visitantes, m.cadastros])} />
      )}
      {inc.categorias && (
        <div className="rl-cats">
          <Tabela titulo="Entradas por categoria" colunas={['Categoria', 'Valor', '%']} linhas={cats(t.porEntrada)} />
          <Tabela titulo="Saídas por categoria" colunas={['Categoria', 'Valor', '%']} linhas={cats(t.porSaida)} />
        </div>
      )}
    </Folha>
  );
}

export default function ExportarRede({ open, onClose, dados, escopo, emitidoPor }: { open: boolean; onClose: () => void; dados: DadosRede; escopo: string; emitidoPor: string }) {
  const { de, ate } = dados.periodo;
  return (
    <DialogoExportar
      open={open}
      onClose={onClose}
      subtitulo={`${escopo} · ${brDate(de)} – ${brDate(ate)}`}
      partes={PARTES}
      arquivo={`relatorio-da-rede-${de}-a-${ate}`}
      registrar={(formato) => registrarAtividade('rede.exportar', `${formato}, ${dados.igrejas.length === 1 ? '1 igreja' : `${dados.igrejas.length} igrejas`}, ${de} a ${ate}`)}
      abas={(inc) => abasDaRede(dados, inc)}
      folha={(inc, geradoEm) => <Documento d={dados} escopo={escopo} emitidoPor={emitidoPor} inc={inc} geradoEm={geradoEm} />}
    />
  );
}
