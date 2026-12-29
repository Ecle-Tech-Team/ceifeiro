'use client'
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Info } from 'lucide-react';

import { Modal } from '@/app/components/ui/Modal';
import { baixar, gerarPlanilha, type Aba } from '@/app/components/importacao/planilha';
import { brDate } from '@/app/utils/date';
import logo from '@/public/marca/svg/ceifeiro-logo.svg';

// Exportar um relatório, escolhendo as partes:
// - PDF pela impressão do navegador ("Salvar como PDF"), em A4;
// - Excel (.xlsx) com uma aba por parte, valores como números para somar e filtrar.

const logoSrc = typeof logo === 'string' ? logo : (logo as { src: string }).src;

function agora() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Folha A4 com o cabeçalho e o rodapé dos relatórios.
export function Folha({ igreja, titulo, de, ate, emitidoPor, geradoEm, children }: { igreja: string; titulo: string; de: string; ate: string; emitidoPor: string; geradoEm: string; children: React.ReactNode }) {
  return (
    <article className="rl">
      <header className="rl-top">
        <div><p className="rl-igr">{igreja}</p><h1>{titulo}</h1></div>
        <div className="rl-per"><p>Período</p><b>{brDate(de)} a {brDate(ate)}</b></div>
      </header>
      {children}
      <footer className="rl-rod">
        <span>Gerado em {geradoEm}{emitidoPor ? ` por ${emitidoPor}` : ''}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} alt="Ceifeiro" />
      </footer>
    </article>
  );
}

export function DialogoExportar<K extends string>({ open, onClose, subtitulo, partes, arquivo, registrar, abas, folha }: {
  open: boolean; onClose: () => void; subtitulo: string; partes: [K, string][]; arquivo: string;
  registrar: (formato: 'Excel' | 'PDF') => void;
  abas: (inc: Record<K, boolean>) => Aba[];
  folha: (inc: Record<K, boolean>, geradoEm: string) => React.ReactNode;
}) {
  const [fmt, setFmt] = useState<'pdf' | 'xls'>('pdf');
  const [fora, setFora] = useState<K[]>([]);
  const [geradoEm, setGeradoEm] = useState(agora);
  const inc = Object.fromEntries(partes.map(([k]) => [k, !fora.includes(k)])) as Record<K, boolean>;
  const nada = partes.every(([k]) => !inc[k]);

  function exportar() {
    if (nada) return;
    registrar(fmt === 'xls' ? 'Excel' : 'PDF');
    if (fmt === 'xls') {
      baixar(gerarPlanilha(abas(inc)), `${arquivo}.xlsx`);
      onClose();
      return;
    }
    setGeradoEm(agora());
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = arquivo;
    // Espera o React pôr a hora nova no documento antes de abrir a impressão.
    setTimeout(() => window.print(), 50);
  }

  const marcar = (k: K) => setFora((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
  return (
    <>
      <Modal open={open} onClose={onClose} title="Exportar relatório" subtitle={subtitulo}>
        <div className="mx-b">
          <div className="fmts" role="radiogroup" aria-label="Formato">
            <label className="fmt"><input type="radio" name="ex-fmt" value="pdf" checked={fmt === 'pdf'} onChange={() => setFmt('pdf')} /><span className="ftp pdf" aria-hidden="true">PDF</span><span><b>PDF</b><small>Para imprimir ou enviar</small></span></label>
            <label className="fmt"><input type="radio" name="ex-fmt" value="xls" checked={fmt === 'xls'} onChange={() => setFmt('xls')} /><span className="ftp xls" aria-hidden="true">XLS</span><span><b>Excel</b><small>Para editar e somar</small></span></label>
          </div>
          <fieldset className="vw inc">
            <legend className="ed-l">O que incluir</legend>
            {partes.map(([k, rotulo]) => <label key={k} className="chk"><input type="checkbox" checked={inc[k]} onChange={() => marcar(k)} />{rotulo}</label>)}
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
          {folha(inc, geradoEm)}
        </div>,
        document.body,
      )}
    </>
  );
}
