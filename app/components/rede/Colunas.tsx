'use client'
import React, { useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';

import { nomeMes, nomeMesAno } from './consolidado';

type Serie = { nome: string; cor: 'ent' | 'sai' | 'vis' | 'cad'; valores: number[] };

// Topo do eixo num número redondo cuja metade também é redonda (a linha do meio).
function topo(maior: number, minimo: number) {
  if (maior <= minimo) return minimo;
  const base = 10 ** Math.floor(Math.log10(maior));
  return [1, 2, 4, 6, 10].map((n) => n * base).find((n) => n >= maior)!;
}

// Colunas por mês, uma por série. Cada mês mostra os valores ao passar o mouse, tocar ou focar com
// o teclado, e o botão troca o gráfico por uma tabela.
export default function Colunas({ titulo, meses, series, formato, eixo, minimo }: {
  titulo: string; meses: string[]; series: Serie[]; formato: (v: number) => string; eixo: (v: number) => string; minimo: number;
}) {
  const [tabela, setTabela] = useState(false);
  const max = topo(Math.max(...series.flatMap((s) => s.valores)), minimo);
  const Icone = tabela ? ChartColumn : Table2;
  return (
    <section className="card" style={{ padding: 22 }} aria-label={titulo}>
      <div className="sec-row">
        <h2 className="sec-t">{titulo}</h2>
        <button type="button" className="btn gf-tr" onClick={() => setTabela((v) => !v)}><Icone className="i s18" aria-hidden="true" />{tabela ? 'Ver gráfico' : 'Ver tabela'}</button>
      </div>
      {tabela ? (
        <div className="rr-tw" style={{ marginTop: 14 }}>
          <table className="rr-t">
            <thead><tr><th scope="col">Mês</th>{series.map((s) => <th key={s.nome} scope="col" className="r">{s.nome}</th>)}</tr></thead>
            <tbody>{meses.map((m, i) => <tr key={m}><th scope="row">{nomeMesAno(m)}</th>{series.map((s) => <td key={s.nome} className="r">{formato(s.valores[i])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="gf-leg">{series.map((s) => <span key={s.nome}><i className={`gf-${s.cor}`} aria-hidden="true" />{s.nome}</span>)}</p>
          <div className={`gf${meses.length > 6 ? ' muitos' : ''}`}>
            <div className="gf-y" aria-hidden="true">{[max, max / 2, 0].map((v) => <span key={v}>{eixo(v)}</span>)}</div>
            <div className="gf-p">
              {meses.map((m, i) => (
                <div key={m} className={`gf-m${i < meses.length / 3 ? ' ini' : i >= (meses.length * 2) / 3 ? ' fim' : ''}`} role="img" tabIndex={0}
                  aria-label={`${nomeMesAno(m)}: ${series.map((s) => `${s.nome} ${formato(s.valores[i])}`).join(', ')}`}>
                  <div className="gf-b">{series.map((s) => <i key={s.nome} className={`gf-${s.cor}`} style={{ height: `${(s.valores[i] / max) * 100}%` }} />)}</div>
                  <span className="gf-x">{nomeMes(m)}{(i === 0 || m.endsWith('-01')) && <small>{m.slice(0, 4)}</small>}</span>
                  <div className="gf-d"><b>{nomeMesAno(m)}</b>{series.map((s) => <span key={s.nome}><i className={`gf-${s.cor}`} />{s.nome}<strong>{formato(s.valores[i])}</strong></span>)}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
