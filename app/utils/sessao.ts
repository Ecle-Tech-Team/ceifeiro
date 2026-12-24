'use client'
import { useSyncExternalStore } from 'react';

// Quem está usando, como o login guardou no sessionStorage. Lido já na primeira pintura: ao trocar
// de tela, menu e títulos aparecem prontos, sem piscar vazios.
export type Sessao = { id_user: string; nome: string; cargo: string; id_igreja: string; id_matriz: string; email: string };

const CAMPOS = ['id_user', 'nome', 'cargo', 'id_igreja', 'id_matriz', 'email'] as const;
let chave = '';
let atual: Sessao | null = null;

export function lerSessao(): Sessao | null {
  if (typeof window === 'undefined') return null;
  let valores: string[];
  try { valores = CAMPOS.map((c) => sessionStorage.getItem(c) ?? ''); } catch { valores = CAMPOS.map(() => ''); }
  // "null" e "undefined" em texto: o login grava o que a API mandou (ex.: igreja sem matriz).
  valores = valores.map((v) => (v === 'null' || v === 'undefined' ? '' : v));
  const nova = JSON.stringify(valores);
  if (nova !== chave || !atual) {
    chave = nova;
    atual = Object.fromEntries(CAMPOS.map((c, i) => [c, valores[i]])) as Sessao;
  }
  return atual;
}

const semAvisos = () => () => {};

/** null só no HTML que vem do servidor; no navegador, os campos que faltam são "". */
export const useSessao = () => useSyncExternalStore(semAvisos, lerSessao, () => null);

// O cookie da sessão é um só para todas as abas. Quando uma sai da conta ou entra com outra, as
// demais não podem continuar com os dados (nem com os envios parados) da pessoa anterior.
const CANAL = 'ceifeiro:conta';

/** Avisa as outras abas de quem é a sessão agora ("" = ninguém). */
export function avisarAbas(id_user: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  const canal = new BroadcastChannel(CANAL);
  canal.postMessage(id_user);
  canal.close();
}

/** Chama "aoTrocar" quando a sessão deste navegador deixa de ser a desta aba. */
export function ouvirAbas(aoTrocar: () => void) {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const canal = new BroadcastChannel(CANAL);
  canal.onmessage = ({ data }) => { const eu = lerSessao()?.id_user; if (eu && data !== eu) aoTrocar(); };
  return () => canal.close();
}

export const ehPastor = (s: Sessao | null) => s?.cargo === 'Pastor' || s?.cargo === 'Pastor Matriz';
export const ehDaMatriz = (s: Sessao | null) => s?.cargo === 'Pastor Matriz' || s?.cargo === 'Ceifeiro Matriz';
