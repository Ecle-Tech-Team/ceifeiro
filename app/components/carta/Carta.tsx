'use client'
import React from 'react';

import { brDate } from '@/app/utils/date';

// Carta de recomendação, mudança ou apresentação (folha A4, 794 × 1123 px), como no canvas (Carta).
// Sai pela impressão do navegador ("Salvar como PDF"), como o recibo e o informe.

export type Tipo = 'rec' | 'mud' | 'apr';

export type Carta = {
  id_carta: number;
  num: string;
  tipo: Tipo;
  id_membro: number;
  nome: string;
  celular: string | null;
  destino: string;
  observacao: string | null;
  emitida_em: string; // AAAA-MM-DD
  validade: string;   // AAAA-MM-DD
  emitida_por: string | null;
};

export type Igreja = { igreja: string; cnpj: string | null; endereco: string | null; bairro: string | null; cidade: string | null };

export const TIPOS: [Tipo, string][] = [['rec', 'Recomendação'], ['mud', 'Mudança'], ['apr', 'Apresentação']];
export const nomeTipo = (t: Tipo) => TIPOS.find(([k]) => k === t)?.[1] ?? t;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const dataExtenso = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };

// Texto de cada tipo: [título, antes do nome, depois do nome, fecho].
function texto(tipo: Tipo, destino: string): [string, string, string, string] {
  if (tipo === 'mud') return ['CARTA DE MUDANÇA', 'Comunicamos que o(a) irmão(ã)',
    ', membro desta igreja, está se mudando e passa a congregar com vocês. Esteve em plena comunhão conosco até esta data e, ao ser recebido(a), deixa o rol de membros desta igreja.',
    'Pedimos que nos confirmem o recebimento. Com votos de paz.'];
  if (tipo === 'apr') return ['CARTA DE APRESENTAÇÃO', 'Apresentamos o(a) irmão(ã)',
    ', membro desta igreja em plena comunhão, que deseja participar das atividades de vocês por um período.',
    'Agradecemos a acolhida. Com votos de paz.'];
  return ['CARTA DE RECOMENDAÇÃO', `Recomendamos aos irmãos da ${destino} o(a) irmão(ã)`,
    ', membro desta igreja em plena comunhão, que estará entre vocês. Pedimos que seja recebido(a) no Senhor, como convém aos santos (Romanos 16:2).',
    'Sem mais, despedimo-nos com votos de paz.'];
}

export function CartaDoc({ ig, c }: { ig: Igreja; c: Omit<Carta, 'id_carta' | 'id_membro' | 'celular'> }) {
  const [titulo, antes, depois, fecho] = texto(c.tipo, c.destino);
  const local = [ig.endereco, ig.bairro].filter(Boolean).join(', ');
  return (
    <article className="cp" aria-label={`${titulo.toLowerCase()} de ${c.nome}`}>
      <header className="cp-top">
        <p className="cp-igr">{ig.igreja}</p>
        <p className="cp-sub">{[ig.cnpj && `CNPJ ${ig.cnpj}`, local].filter(Boolean).join(' · ')}</p>
      </header>

      <div className="cp-tit">
        <h1>{titulo}</h1>
        <p>Nº {c.num}</p>
      </div>

      <div className="cp-txt">
        <p>À <b>{c.destino}</b>,</p>
        <p>Graça e paz da parte de Deus, nosso Pai, e do Senhor Jesus Cristo.</p>
        <p>{antes} <b>{c.nome}</b>{depois}</p>
        {c.observacao && <p>{c.observacao}</p>}
        <p>{fecho}</p>
      </div>

      <p className="cp-data">{ig.cidade ? `${ig.cidade}, ` : ''}{dataExtenso(c.emitida_em)}.</p>

      <div className="cp-ass">
        <div><b>{c.emitida_por || ' '}</b><span>Pastor</span></div>
        <div><b> </b><span>Secretaria</span></div>
      </div>

      <footer className="cp-rod">
        <span>Válida até {brDate(c.validade)} · Confira o número {c.num} com a secretaria</span>
        <span>Emitida pelo Ceifeiro</span>
      </footer>
    </article>
  );
}
