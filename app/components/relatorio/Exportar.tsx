'use client'
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Info } from 'lucide-react';

import { Modal } from '@/app/components/ui/Modal';
import { baixar, gerarPlanilha, type Aba } from '@/app/components/importacao/planilha';
import { brl, cents } from '@/app/utils/money';
import logo from '@/public/marca/svg/ceifeiro-logo.svg';
import { registrarAtividade } from '@/app/components/lgpd/Atividades';

// Exportar o relatório financeiro do período:
// - PDF pela impressão do navegador ("Salvar como PDF"), em A4, com a lista de lançamentos quebrando página;
// - Excel (.xlsx) com uma aba por parte, valores como números em reais para somar e filtrar.

export type Lancamento = { id_financas: number; tipo: 'Entrada' | 'Saída'; categoria: string; valor: string; data: string; descricao?: string | null; contribuinte?: string | null };
export type Categoria = { nome: string; v: bigint; pct: string };
export type DadosRelatorio = {
  igreja: string;
  emitidoPor: string;
  perNome: string;
  de: string;
  ate: string;
  ent: bigint;
  sai: bigint;
  catsE: Categoria[];
  catsS: Categoria[];
  lancamentos: Lancamento[]; // já filtrados pelo período, em ordem de data
};
type Inclui = { res: boolean; cat: boolean; lan: boolean };

const dataBr = (d: string) => String(d).slice(0, 10).split('-').reverse().join('/');
const reais = (c: bigint) => ({ reais: Number(c) / 100 });
const assinado = (l: Lancamento) => (l.tipo === 'Saída' ? -cents(l.valor) : cents(l.valor));
const logoSrc = typeof logo === 'string' ? logo : (logo as { src: string }).src;

function agora() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function TabelaCategorias({ titulo, itens }: { titulo: string; itens: Categoria[] }) {
  return (
    <div>
      <h2 className="rl-h2">{titulo}</h2>
      {itens.length === 0 ? <p className="rl-vazio">Nada no período.</p> : (
        <table className="rl-cat">
          <tbody>
            {itens.map((c) => <tr key={c.nome}><td>{c.nome}</td><td className="r b">{brl(c.v)}</td><td className="r m">{c.pct}</td></tr>)}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function RelatorioDoc({ d, inc, geradoEm }: { d: DadosRelatorio; inc: Inclui; geradoEm: string }) {
  return (
    <article className="rl">
      <header className="rl-top">
        <div><p className="rl-igr">{d.igreja}</p><h1>Relatório financeiro</h1></div>
        <div className="rl-per"><p>Período</p><b>{dataBr(d.de)} a {dataBr(d.ate)}</b></div>
      </header>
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
                  <td className="m">{dataBr(l.data)}</td>
                  <td><b>{l.descricao || l.categoria}</b><span className="m"> · {l.categoria}{l.contribuinte ? ` · ${l.contribuinte}` : ''}</span></td>
                  <td className={`r b ${l.tipo === 'Saída' ? 'neg' : 'pos'}`}>{brl(assinado(l), true)}</td>
                  <td className="m">{l.tipo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <footer className="rl-rod">
        <span>Gerado em {geradoEm}{d.emitidoPor ? ` por ${d.emitidoPor}` : ''}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} alt="Ceifeiro" />
      </footer>
    </article>
  );
}

function planilha(d: DadosRelatorio, inc: Inclui): Aba[] {
  const abas: Aba[] = [];
  if (inc.res) abas.push({
    nome: 'Resumo', titulos: ['Item', 'Valor'], larguras: [22, 34],
    linhas: [
      ['Igreja', d.igreja],
      ['Período', `${dataBr(d.de)} a ${dataBr(d.ate)}`],
      ['Entradas', reais(d.ent)],
      ['Saídas', reais(d.sai)],
      ['Resultado', reais(d.ent - d.sai)],
    ],
  });
  if (inc.cat) abas.push({
    nome: 'Categorias', titulos: ['Tipo', 'Categoria', 'Valor', '% do tipo'], larguras: [10, 30, 16, 10],
    linhas: [
      ...d.catsE.map((c) => ['Entrada', c.nome, reais(c.v), c.pct]),
      ...d.catsS.map((c) => ['Saída', c.nome, reais(c.v), c.pct]),
    ],
  });
  if (inc.lan) abas.push({
    nome: 'Lançamentos', titulos: ['Data', 'Tipo', 'Categoria', 'Descrição', 'Contribuinte', 'Valor'], larguras: [12, 10, 26, 34, 26, 16],
    linhas: d.lancamentos.map((l) => [{ data: String(l.data).slice(0, 10) }, l.tipo, l.categoria, l.descricao || '', l.contribuinte || '', reais(assinado(l))]),
  });
  return abas;
}

export default function ExportarRelatorio({ open, onClose, dados }: { open: boolean; onClose: () => void; dados: DadosRelatorio }) {
  const [fmt, setFmt] = useState<'pdf' | 'xls'>('pdf');
  const [inc, setInc] = useState<Inclui>({ res: true, cat: true, lan: true });
  const [geradoEm, setGeradoEm] = useState(agora);
  const nada = !inc.res && !inc.cat && !inc.lan;
  const nome = `relatorio-financeiro-${dados.de}-a-${dados.ate}`;

  function exportar() {
    if (nada) return;
    registrarAtividade('relatorio.exportar', `${fmt === 'xls' ? 'Excel' : 'PDF'}, ${dados.de} a ${dados.ate}`);
    if (fmt === 'xls') {
      baixar(gerarPlanilha(planilha(dados, inc)), `${nome}.xlsx`);
      onClose();
      return;
    }
    setGeradoEm(agora());
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = nome;
    // Espera o React pôr a hora nova no documento antes de abrir a impressão.
    setTimeout(() => window.print(), 50);
  }

  const marcar = (k: keyof Inclui) => setInc((v) => ({ ...v, [k]: !v[k] }));
  return (
    <>
      <Modal open={open} onClose={onClose} title="Exportar relatório" subtitle={`${dados.perNome} · ${dataBr(dados.de)} – ${dataBr(dados.ate)}`}>
        <div className="mx-b">
          <div className="fmts" role="radiogroup" aria-label="Formato">
            <label className="fmt"><input type="radio" name="ex-fmt" value="pdf" checked={fmt === 'pdf'} onChange={() => setFmt('pdf')} /><span className="ftp pdf" aria-hidden="true">PDF</span><span><b>PDF</b><small>Para imprimir ou enviar</small></span></label>
            <label className="fmt"><input type="radio" name="ex-fmt" value="xls" checked={fmt === 'xls'} onChange={() => setFmt('xls')} /><span className="ftp xls" aria-hidden="true">XLS</span><span><b>Excel</b><small>Para editar e somar</small></span></label>
          </div>
          <fieldset className="vw inc">
            <legend className="ed-l">O que incluir</legend>
            <label className="chk"><input type="checkbox" checked={inc.res} onChange={() => marcar('res')} />Resumo do período (entradas, saídas e resultado)</label>
            <label className="chk"><input type="checkbox" checked={inc.cat} onChange={() => marcar('cat')} />Totais por categoria</label>
            <label className="chk"><input type="checkbox" checked={inc.lan} onChange={() => marcar('lan')} />Lista de lançamentos</label>
          </fieldset>
          <p className="mx-note">
            <Info className="i s20" aria-hidden="true" />
            <span>{fmt === 'xls' ? 'No Excel, cada parte vira uma aba da planilha, com os valores prontos para somar.' : <>Na janela de impressão, escolha <b>Salvar como PDF</b>.</>}</span>
          </p>
        </div>
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn pri" disabled={nada} onClick={exportar}><Download className="i s18" aria-hidden="true" />{fmt === 'pdf' ? 'Baixar PDF' : 'Baixar Excel'}</button>
        </div>
      </Modal>

      {open && fmt === 'pdf' && !nada && typeof document !== 'undefined' && createPortal(
        <div className="rl-print" aria-hidden="true">
          <style>{'@page{size:A4 portrait;margin:14mm 14mm 12mm}'}</style>
          <RelatorioDoc d={dados} inc={inc} geradoEm={geradoEm} />
        </div>,
        document.body,
      )}
    </>
  );
}
