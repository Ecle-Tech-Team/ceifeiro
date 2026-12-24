'use client'
import React from 'react';

import { brl, cents } from '@/app/utils/money';
import logo from '@/public/marca/svg/ceifeiro-logo.svg';

// Informe anual de contribuições (folha A4, 794 × 1123 px), como no canvas (InformePDF).
// Sai pela impressão do navegador ("Salvar como PDF"), como o recibo e o relatório.

export type Contribuinte = {
  id_membro: number;
  nome: string;
  cod_membro: string | null;
  celular: string | null;
  total: string;
  quantidade: number;
  meses: { dizimos: string; ofertas: string }[]; // janeiro a dezembro
  enviado_em: string | null; // ISO em UTC
  total_enviado: string | null; // total do informe quando foi enviado
};

export type DadosInformes = {
  ano: number;
  igreja: string;
  cnpj: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  sem_contribuinte: string;
  emitido_por: string | null;
  contribuintes: Contribuinte[];
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const logoSrc = typeof logo === 'string' ? logo : (logo as { src: string }).src;
const valor = (c: bigint) => (c ? brl(c) : '—');

export const hojeBr = () => new Date().toLocaleDateString('pt-BR');
const hojeExtenso = () => { const d = new Date(); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };

export function InformeDoc({ d, c, parcial }: { d: DadosInformes; c: Contribuinte; parcial: boolean }) {
  const meses = c.meses.map((m) => ({ dz: cents(m.dizimos), of: cents(m.ofertas) }));
  const totDz = meses.reduce((t, m) => t + m.dz, 0n);
  const totOf = meses.reduce((t, m) => t + m.of, 0n);
  const local = [d.endereco, d.bairro].filter(Boolean).join(', ');
  return (
    <article className="ip" aria-label={`Informe de contribuições ${d.ano} de ${c.nome}`}>
      <header className="ip-top">
        <div>
          <p className="ip-igr">{d.igreja}</p>
          <h1>Informe anual de contribuições</h1>
          <p className="ip-sub">{[d.cnpj && `CNPJ ${d.cnpj}`, local].filter(Boolean).join(' · ')}</p>
        </div>
        <p className="ip-ano">{d.ano}</p>
      </header>

      <section className="ip-mem" aria-label="Contribuinte">
        <div><p className="ip-l">Contribuinte</p><p className="ip-nome">{c.nome}</p>{c.cod_membro && <p className="ip-cod">Código {c.cod_membro}</p>}</div>
        <div className="r"><p className="ip-l">Total no ano</p><p className="ip-tot">{brl(cents(c.total))}</p></div>
      </section>

      <section aria-label="Contribuições por mês">
        <div className="ip-t">
          <div className="ip-h"><span>Mês</span><span className="r">Dízimos</span><span className="r">Ofertas</span><span className="r">Total</span></div>
          {meses.map((m, i) => (
            <div key={i} className="ip-r"><span className="m">{MESES[i][0].toUpperCase() + MESES[i].slice(1)}</span><span className="r">{valor(m.dz)}</span><span className="r">{valor(m.of)}</span><span className="r t">{valor(m.dz + m.of)}</span></div>
          ))}
          <div className="ip-f"><span>Total</span><span className="r">{valor(totDz)}</span><span className="r">{valor(totOf)}</span><span className="r">{brl(cents(c.total))}</span></div>
        </div>
      </section>

      <p className="ip-txt">
        Declaramos que as contribuições acima foram recebidas e registradas pela tesouraria desta igreja no ano de {d.ano}.
        {parcial ? ` Ano em andamento: valores parciais até ${hojeBr()}.` : ''}
      </p>

      <div className="ip-base">
        <p>{d.cidade ? `${d.cidade}, ` : ''}{hojeExtenso()}.</p>
        <div className="ip-ass"><b>{d.emitido_por || ' '}</b><span>Tesouraria</span></div>
      </div>
      <footer className="ip-rod">
        <span>Gerado pelo Ceifeiro a partir dos lançamentos com contribuinte identificado</span>
        <img src={logoSrc} alt="Ceifeiro" />
      </footer>
    </article>
  );
}
