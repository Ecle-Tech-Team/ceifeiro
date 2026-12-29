'use client'
import React, { useState } from 'react';

import { brDate } from '@/app/utils/date';
import { PERIODOS, periodo, type Per } from './periodo';

export function usePeriodo(inicial: Exclude<Per, 'custom'>) {
  const [per, setPer] = useState<Per>(inicial);
  const [[de, ate], setDatas] = useState(() => periodo(inicial));
  return {
    per, de, ate, nome: PERIODOS[per],
    escolher: (p: Per) => { setPer(p); if (p !== 'custom') setDatas(periodo(p)); },
    setDe: (v: string) => setDatas([v, ate]),
    setAte: (v: string) => setDatas([de, v]),
  };
}

// Escolha do período: atalhos ou as duas datas. "children" entra na mesma linha (outros filtros).
export function FiltroPeriodo({ opcoes, p, children }: { opcoes: Per[]; p: ReturnType<typeof usePeriodo>; children?: React.ReactNode }) {
  return (
    <div className="per">
      <div className="tabs" role="tablist" aria-label="Período" style={{ background: '#EFEADF' }}>
        {opcoes.map((k) => <button key={k} type="button" role="tab" className={p.per === k ? 'on' : ''} aria-selected={p.per === k} onClick={() => p.escolher(k)}>{PERIODOS[k]}</button>)}
      </div>
      {p.per === 'custom' ? (
        <div className="per-d">
          <label htmlFor="rp-de">De</label><input id="rp-de" className="ed-in" type="date" value={p.de} onChange={(e) => p.setDe(e.target.value)} />
          <label htmlFor="rp-ate">Até</label><input id="rp-ate" className="ed-in" type="date" value={p.ate} min={p.de || undefined} onChange={(e) => p.setAte(e.target.value)} />
        </div>
      ) : (
        <span className="list-n">{brDate(p.de)} – {brDate(p.ate)}</span>
      )}
      {children}
    </div>
  );
}
