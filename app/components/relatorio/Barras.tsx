import React from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';

import { brl } from '@/app/utils/money';
import type { Fatia } from './fatias';

export type Barra = { nome: string; valor: string; pct: number };

// Lista de barras horizontais: nome, valor e a fatia de cada um.
export function Barras({ titulo, icone: Icone, tom, itens, vazio }: { titulo: string; icone: React.ElementType; tom: 'in' | 'out' | 'box'; itens: Barra[]; vazio: string }) {
  return (
    <section className="card" style={{ padding: 22 }} aria-label={titulo}>
      <h2 className="sec-t"><span className={`fx-ico ${tom}`} aria-hidden="true"><Icone className="i" /></span>{titulo}</h2>
      <div style={{ marginTop: 8 }}>
        {itens.length === 0 && <p className="list-n" style={{ padding: '14px 0' }}>{vazio}</p>}
        {itens.map((c) => (
          <div key={c.nome} className="cat">
            <div className="cat-h"><span>{c.nome}</span><span><b>{c.valor}</b><span className="cat-p">{c.pct}%</span></span></div>
            <div className={`bar${tom === 'out' ? ' neg' : tom === 'box' ? ' mar' : ''}`} aria-hidden="true"><i style={{ width: `${c.pct}%` }} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Categorias({ tipo, itens }: { tipo: 'Entrada' | 'Saída'; itens: Fatia[] }) {
  const entrada = tipo === 'Entrada';
  return (
    <Barras
      titulo={entrada ? 'Entradas por categoria' : 'Saídas por categoria'}
      icone={entrada ? ArrowDownLeft : ArrowUpRight}
      tom={entrada ? 'in' : 'out'}
      itens={itens.map((c) => ({ nome: c.nome, valor: brl(c.v), pct: c.pct }))}
      vazio={entrada ? 'Nenhuma entrada no período.' : 'Nenhuma saída no período.'}
    />
  );
}
