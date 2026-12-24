'use client'
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Search } from 'lucide-react';

import { appApi, Hino, Hinario, HinoResumo, NOME_HINARIO, mensagem } from './appApi';
import { CabecaHino, EstruturaHino, LetraHino, ListaHinos } from './HinoParts';

// Hinário sem login (enquanto o pedido de acesso não sai): lista, busca e o hino aberto.
export default function HinosVisitante({ onVoltar }: { onVoltar: () => void }) {
  const [hinario, setHinario] = useState<Hinario>('harpa');
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<HinoResumo[] | null>(null);
  const [erro, setErro] = useState('');
  const [hino, setHino] = useState<Hino | null>(null);

  useEffect(() => {
    let ativo = true;
    setErro('');
    const id = setTimeout(() => {
      appApi.get<HinoResumo[]>(`/publico/hinos/${hinario}`, { params: q.trim() ? { q: q.trim() } : {} })
        .then(({ data }) => { if (ativo) setLista(data); })
        .catch((e) => { if (ativo) { setLista([]); setErro(mensagem(e, 'O hinário está fora do ar agora.')); } });
    }, q ? 250 : 0);
    return () => { ativo = false; clearTimeout(id); };
  }, [hinario, q]);

  async function abrir(h: HinoResumo) {
    try { const { data } = await appApi.get<Hino>(`/publico/hinos/${h.hinario}/${h.numero}`); setHino(data); }
    catch (e) { setErro(mensagem(e, 'Não foi possível abrir o hino.')); }
  }

  return (
    <div className="ma">
      <div className="phone-body sem-nav">
        {hino ? (
          <>
            <button type="button" className="ad-back" onClick={() => setHino(null)}><ChevronLeft className="i s18" aria-hidden="true" />{NOME_HINARIO[hinario]}</button>
            <CabecaHino h={hino} />
            <LetraHino h={hino} />
            <EstruturaHino partes={hino.partes} tom={null} titulo="Estrutura" />
          </>
        ) : (
          <>
            <button type="button" className="ad-back" onClick={onVoltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Hinos</h1>
            <div className="seg" role="radiogroup" aria-label="Hinário">
              {(['harpa', 'ccb', 'geral'] as Hinario[]).map((k) => (
                <label key={k}><input type="radio" name="hv-h" checked={hinario === k} onChange={() => { setHinario(k); setLista(null); }} />{k === 'geral' ? 'Hinos Cristãos' : k === 'ccb' ? 'CCB' : 'Harpa'}</label>
              ))}
            </div>
            <div><div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Buscar pelo número ou título..." aria-label="Buscar hino" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
            {erro && <p className="mx-note er" role="alert">{erro}</p>}
            {lista ? <ListaHinos hinos={lista} onAbrir={abrir} /> : <p className="ma-carreg">Carregando...</p>}
          </>
        )}
      </div>
    </div>
  );
}
