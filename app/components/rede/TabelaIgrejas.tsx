'use client'
import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { brl, cents } from '@/app/utils/money';
import { pctDe } from '@/app/components/relatorio/fatias';
import type { Igreja, Total } from './consolidado';

type Coluna = { titulo: string; de: (i: Igreja) => bigint | number; total: (t: Total) => bigint | number; ver?: (v: bigint | number) => string };
const n = (titulo: string, k: 'membros' | 'congregados' | 'cadastros' | 'novos_convertidos' | 'no_app' | 'visitantes' | 'voltaram' | 'viraram_membros' | 'departamentos' | 'eventos' | 'visitas_feitas' | 'visitas_recebidas' | 'pedidos' | 'cartas'): Coluna => ({ titulo, de: (i) => i[k], total: (t) => t[k] });
const dinheiro = (v: bigint | number) => brl(BigInt(v));

const VISOES: Record<string, (rede: Total) => Coluna[]> = {
  Financeiro: (rede) => [
    { titulo: 'Entradas', de: (i) => cents(i.entradas), total: (t) => t.entradas, ver: dinheiro },
    { titulo: 'Saídas', de: (i) => cents(i.saidas), total: (t) => t.saidas, ver: dinheiro },
    { titulo: 'Resultado', de: (i) => cents(i.entradas) - cents(i.saidas), total: (t) => t.entradas - t.saidas, ver: dinheiro },
    { titulo: '% das entradas', de: (i) => pctDe(cents(i.entradas), rede.entradas), total: (t) => (t.entradas > 0n ? 100 : 0), ver: (v) => `${v}%` },
  ],
  Pessoas: () => [n('Membros', 'membros'), n('Congregados', 'congregados'), n('Cadastros', 'cadastros'), n('Novos convertidos', 'novos_convertidos'), n('No app', 'no_app'), n('Visitantes', 'visitantes'), n('Voltaram', 'voltaram'), n('Viraram membros', 'viraram_membros')],
  Atividades: () => [n('Departamentos', 'departamentos'), n('Eventos', 'eventos'), n('Visitas feitas', 'visitas_feitas'), n('Visitas recebidas', 'visitas_recebidas'), n('Pedidos', 'pedidos'), n('Cartas', 'cartas')],
};

// Uma linha por igreja, com a soma embaixo. O título da coluna ordena; o nome abre só aquela igreja.
export default function TabelaIgrejas({ igrejas, total, onAbrir }: { igrejas: Igreja[]; total: Total; onAbrir: (id: number) => void }) {
  const [visao, setVisao] = useState('Financeiro');
  const [ordem, setOrdem] = useState<{ coluna: string; sobe: boolean } | null>(null);
  const colunas = VISOES[visao](total);
  const por = colunas.find((c) => c.titulo === ordem?.coluna);
  const linhas = por ? [...igrejas].sort((a, b) => Number(BigInt(por.de(a)) - BigInt(por.de(b))) * (ordem!.sobe ? 1 : -1)) : igrejas;
  const ver = (c: Coluna, v: bigint | number) => (c.ver ? c.ver(v) : v.toLocaleString('pt-BR'));
  // Primeiro toque: do maior para o menor.
  const ordenar = (coluna: string) => setOrdem((o) => (o?.coluna !== coluna ? { coluna, sobe: false } : o.sobe ? null : { coluna, sobe: true }));

  return (
    <section className="card" style={{ padding: 22 }} aria-label="Igreja por igreja">
      <div className="sec-row">
        <h2 className="sec-t">Igreja por igreja</h2>
        <div className="tabs" role="tablist" aria-label="O que comparar">
          {Object.keys(VISOES).map((v) => <button key={v} type="button" role="tab" className={v === visao ? 'on' : ''} aria-selected={v === visao} onClick={() => { setVisao(v); setOrdem(null); }}>{v}</button>)}
        </div>
      </div>
      <div className="rr-tw" style={{ marginTop: 14 }}>
        <table className="rr-t">
          <thead>
            <tr>
              <th scope="col">Igreja</th>
              {colunas.map((c) => {
                const ativa = ordem?.coluna === c.titulo;
                return (
                  <th key={c.titulo} scope="col" className="r" aria-sort={ativa ? (ordem.sobe ? 'ascending' : 'descending') : undefined}>
                    <button type="button" onClick={() => ordenar(c.titulo)}>{c.titulo}{ativa && (ordem.sobe ? <ChevronUp className="i" aria-hidden="true" /> : <ChevronDown className="i" aria-hidden="true" />)}</button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {linhas.map((i) => (
              <tr key={i.id_igreja}>
                <th scope="row"><button type="button" onClick={() => onAbrir(i.id_igreja)}>{i.nome}</button><small>{i.matriz ? 'Matriz' : i.pastor ? `Pastor ${i.pastor}` : 'Sem pastor'}</small></th>
                {colunas.map((c) => { const v = c.de(i); return <td key={c.titulo} className={`r${v < 0 ? ' st-er' : ''}`}>{ver(c, v)}</td>; })}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Total</th>{colunas.map((c) => { const v = c.total(total); return <td key={c.titulo} className={`r${v < 0 ? ' st-er' : ''}`}>{ver(c, v)}</td>; })}</tr></tfoot>
        </table>
      </div>
    </section>
  );
}
