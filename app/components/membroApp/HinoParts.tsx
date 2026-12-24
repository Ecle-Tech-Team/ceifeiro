'use client'
import React from 'react';
import { BookOpen, ChevronRight, Heart, Lock, Music } from 'lucide-react';

import { Hino, HinoResumo, NOME_HINARIO, Parte, TONS, acorde, marcaHino, nomesPartes, subHino } from './appApi';

// Peças das telas de hinos do app do membro (canvas: Adoração › Hinário e Hino).

export function ListaHinos({ hinos, onAbrir, onFav, vazio }: { hinos: HinoResumo[]; onAbrir: (h: HinoResumo) => void; onFav?: (h: HinoResumo) => void; vazio?: string }) {
  if (!hinos.length) return <p className="list-n" style={{ textAlign: 'center' }}>{vazio ?? 'Nenhum hino encontrado.'}</p>;
  return (
    <div className="card ad-list">
      {hinos.map((h) => (
        <div key={`${h.hinario}:${h.numero}`} className="ad-li" style={{ paddingRight: onFav ? 6 : undefined }}>
          <button type="button" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'none', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }} onClick={() => onAbrir(h)}>
            <span className="ic" style={{ font: '800 13px var(--font-nunito),sans-serif' }}>{marcaHino(h)}</span>
            <span>{h.titulo}{h.categoria ? <small>{h.categoria}</small> : <small>{subHino(h)}</small>}</span>
          </button>
          {onFav
            ? <button type="button" className={h.fav ? 'ap-heart on' : 'ap-heart'} aria-label={h.fav ? `Remover ${h.titulo} dos favoritos` : `Favoritar ${h.titulo}`} aria-pressed={!!h.fav} onClick={() => onFav(h)}><Heart className="i" style={{ width: 22, height: 22 }} aria-hidden="true" /></button>
            : <ChevronRight className="chev" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

// Cabeçalho do hino: número, título, tom e autor.
export function CabecaHino({ h, tom }: { h: Pick<Hino, 'hinario' | 'numero' | 'titulo' | 'autor'>; tom?: number | null }) {
  return (
    <div>
      <p className="list-n">{h.hinario === 'geral' ? NOME_HINARIO.geral : `${NOME_HINARIO[h.hinario]} · nº ${h.numero}`}</p>
      <h1 className="mtitle" style={{ fontSize: 28 }}>{h.titulo}</h1>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {tom != null && <span className="tag tag-loc">Tom do grupo: {TONS[tom]}</span>}
        {h.autor && <span className="tag tag-off">{h.autor}</span>}
      </div>
    </div>
  );
}

// Letra: só com liberação (domínio público ou licença). Sem ela, o membro canta pelo hinário impresso.
export function LetraHino({ h, fonte = 17 }: { h: Pick<Hino, 'hinario' | 'numero' | 'letra' | 'liberacao'>; fonte?: number }) {
  if (!h.letra || !h.liberacao) {
    return (
      <div className="card hn-lock">
        <div className="hn-lock-h"><span className="ic"><Lock className="i" aria-hidden="true" /></span><div><b>Letra protegida</b><p>A letra aparece aqui quando estiver em domínio público ou a igreja tiver licença. Por enquanto, cante pelo hinário.</p></div></div>
        <div className="hn-ref"><BookOpen className="i" aria-hidden="true" /><span>{h.hinario === 'geral' ? 'Hinos Cristãos' : NOME_HINARIO[h.hinario]}{h.hinario !== 'geral' && <b>nº {h.numero}</b>}</span></div>
      </div>
    );
  }
  return (
    <div className="card ma-letra" style={{ fontSize: fonte }}>
      <div className="sec-row" style={{ marginBottom: 10 }}><p className="ed-l">Letra</p><span className="tag tag-ok">{h.liberacao.base === 'dp' ? 'Domínio público' : 'Licença da igreja'}</span></div>
      {h.letra.map((p, i) => <p key={i} className={p.k === 'coro' ? 'co' : ''}>{p.linhas.join('\n')}</p>)}
      {h.liberacao.credito && <p className="list-n" style={{ fontSize: 13 }}>{h.liberacao.credito}</p>}
    </div>
  );
}

// Estrutura: do grupo (com cifra) ou a do hinário (estrofes e coro).
export function EstruturaHino({ partes, tom, titulo, acao }: { partes: Parte[]; tom: number | null; titulo: string; acao?: React.ReactNode }) {
  const nomes = nomesPartes(partes);
  const comCifra = tom != null && partes.some((p) => p.c?.length);
  return (
    <section className="card" aria-label={titulo}>
      <div className="sec-row"><h2 className="ed-l">{titulo}</h2>{acao}</div>
      {partes.map((p, i) => (
        <div key={i} className="hn-sec">
          <span className="hn-n">{nomes[i]}{p.obs ? <small>{p.obs}</small> : null}</span>
          {comCifra && p.c?.length ? <span className="hn-ch">{p.c.map((g) => acorde(tom as number, g)).join('  ')}</span> : null}
        </div>
      ))}
    </section>
  );
}

export function SemHinario() {
  return <p className="mx-note"><Music className="i s20" aria-hidden="true" /><span>O hinário está fora do ar agora. Tente de novo em instantes.</span></p>;
}
