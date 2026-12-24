'use client'
// O que as telas já buscaram fica na memória desta aba: ao voltar a uma tela, ela abre com o que
// já tinha e se atualiza por trás. Nada vai para o disco, e tudo é apagado ao sair da conta.
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { fila, statusDe } from './fila';

export type Foto<T> = {
  dados: T | undefined;
  erro: unknown;
  /** Ainda não há nada para mostrar: nem dados, nem erro. */
  carregando: boolean;
};

type Ajuste = { id: number; fn: (dados: never) => unknown };
type Entrada = {
  tem: boolean;
  dados: unknown;
  erro: unknown;
  em: number;
  epoca: number;
  carga: Promise<void> | null;
  /** Toques ainda não confirmados pelo servidor, aplicados por cima dos dados. */
  ajustes: Ajuste[];
  foto: Foto<unknown>;
  ouvintes: Set<() => void>;
};

/** Por quanto tempo (ms) uma tela reabre sem perguntar de novo ao servidor. Salvar algo zera isso. */
const FRESCO = 15_000;
/** O que não está em nenhuma tela aberta sai da memória depois disto (LGPD: guardar só o necessário). */
const GUARDADO = 5 * 60_000;
const FRESCO_POR_URL: Record<string, number> = { '/assinatura': 60_000 };
const CARREGANDO: Foto<never> = { dados: undefined, erro: null, carregando: true };
const NADA: Foto<never> = { dados: undefined, erro: null, carregando: false };

type Buscar = (url: string) => Promise<{ data: unknown }>;
let buscar: Buscar = () => Promise.reject(new Error('Cliente da API não configurado'));
/** O api.js se registra aqui (evita a importação circular). */
export const usarCliente = (fn: Buscar) => { buscar = fn; };

const entradas = new Map<string, Entrada>();
let geracao = 0; // muda ao sair da conta: respostas da sessão anterior são ignoradas
let epoca = 0;   // muda a cada gravação: leituras começadas antes dela não valem mais
let ultimoAjuste = 0;

function entrada(url: string): Entrada {
  let e = entradas.get(url);
  if (!e) {
    e = { tem: false, dados: undefined, erro: null, em: 0, epoca: -1, carga: null, ajustes: [], foto: CARREGANDO, ouvintes: new Set() };
    entradas.set(url, e);
  }
  return e;
}

function publicar(e: Entrada) {
  const dados = e.tem ? e.ajustes.reduce((d, a) => a.fn(d as never), e.dados) : undefined;
  if (e.foto.dados !== dados || e.foto.erro !== e.erro || e.foto.carregando !== (!e.tem && !e.erro)) {
    e.foto = { dados, erro: e.erro, carregando: !e.tem && !e.erro };
    e.ouvintes.forEach((o) => o());
  }
}

const fresca = (url: string, e: Entrada) => e.epoca === epoca && Date.now() - e.em < (FRESCO_POR_URL[url] ?? FRESCO);

function carregar(url: string): Promise<void> {
  const e = entrada(url);
  if (e.carga) return e.carga;
  const minha = geracao;
  const ler = async () => {
    for (let vez = 1; ; vez += 1) {
      const inicio = epoca;
      try {
        const { data } = await buscar(url);
        if (minha !== geracao) return;
        // Algo foi salvo enquanto a resposta vinha: ela pode ser de antes. Lê de novo.
        if (inicio !== epoca && vez < 10) continue;
        // Mesmo conteúdo: mantém o objeto, e a tela nem redesenha.
        if (!e.tem || JSON.stringify(data) !== JSON.stringify(e.dados)) e.dados = data;
        e.tem = true;
        e.erro = null;
      } catch (erro) {
        if (minha !== geracao) return;
        // 403 e 404 são respostas ("não pode", "não há nada"): o que estava guardado não vale mais.
        // Nos outros casos (sem rede, erro no servidor) a tela continua com o que já tinha.
        if ([403, 404].includes(statusDe(erro) ?? 0)) {
          // Podia ver e não pode mais: o cargo mudou. O resto que foi guardado também não vale.
          if (e.tem && statusDe(erro) === 403) soltarForaDaTela();
          e.tem = false;
          e.dados = undefined;
        }
        e.erro = erro;
      }
      e.em = Date.now();
      e.epoca = inicio;
      return;
    }
  };
  const carga = ler().finally(() => {
    if (e.carga === carga) e.carga = null;
    if (minha === geracao) publicar(e);
  });
  e.carga = carga;
  return carga;
}

/** Busca se ainda não tem, ou se o que tem já passou do prazo. */
export function garantir(url: string): Promise<void> {
  const e = entrada(url);
  const respondida = e.erro ? [403, 404].includes(statusDe(e.erro) ?? 0) : e.tem;
  return respondida && fresca(url, e) ? Promise.resolve() : carregar(url);
}

/** Lê de novo agora. Sem url: tudo o que está na tela. */
export function atualizar(url?: string | null): Promise<unknown> {
  if (url) return carregar(url);
  return Promise.all([...entradas].filter(([, e]) => e.ouvintes.size).map(([u]) => carregar(u)));
}

let agendada: ReturnType<typeof setTimeout> | undefined;
/** Algo mudou no servidor: o que está guardado venceu, e a tela aberta se atualiza uma vez no fim. */
export function gravou() {
  epoca += 1;
  clearTimeout(agendada);
  const rodar = () => {
    const { pendentes, parada } = fila.ver();
    if (pendentes && !parada) { agendada = setTimeout(rodar, 150); return; }
    void atualizar();
  };
  agendada = setTimeout(rodar, 60);
}

/** Muda o que está guardado depois que o servidor confirmou (a releitura vem em seguida). */
export function mudar<T>(url: string | null | undefined, fn: (dados: T) => T) {
  const e = url ? entradas.get(url) : undefined;
  if (!e?.tem) return;
  e.dados = fn(e.dados as T);
  publicar(e);
}

/** Um ajuste para noToque(). A função pode rodar mais de uma vez sobre os mesmos dados. */
export const ajuste = <T,>(url: string | null | undefined, fn: (dados: T) => T) => ({ url, fn: fn as (dados: never) => unknown });

/**
 * O resultado aparece no toque e o envio vai para a fila. Se o servidor recusar, a tela volta ao
 * que era e "falhou" explica; se a pessoa descartar, só volta.
 */
export function noToque({ enviar, exclusao, ajustes, ok, falhou }: {
  enviar: () => Promise<unknown>; exclusao?: boolean; ajustes: ReturnType<typeof ajuste>[];
  ok?: (resposta: unknown) => void; falhou?: (erro: unknown) => void;
}) {
  const id = (ultimoAjuste += 1);
  const minha = geracao;
  const alvos = ajustes.filter((a) => a.url).map((a) => ({ e: entrada(a.url!), fn: a.fn }));
  for (const { e, fn } of alvos) { e.ajustes = [...e.ajustes, { id, fn }]; publicar(e); }
  const tirar = (confirmado: boolean) => {
    for (const { e, fn } of alvos) {
      e.ajustes = e.ajustes.filter((a) => a.id !== id);
      if (confirmado && e.tem) e.dados = fn(e.dados as never);
      publicar(e);
    }
  };
  fila.incluir({
    enviar,
    exclusao,
    ok: (resposta) => { if (minha !== geracao) return; tirar(true); ok?.(resposta); },
    falhou: (erro) => { if (minha !== geracao) return; tirar(false); if (erro) falhou?.(erro); },
  });
}

/** Sair da conta (ou sessão expirada): nada da sessão anterior pode aparecer para a próxima. */
export function esquecerTudo() {
  geracao += 1;
  clearTimeout(agendada);
  fila.descartar();
  for (const [url, e] of entradas) {
    if (!e.ouvintes.size) { entradas.delete(url); continue; }
    Object.assign(e, { tem: false, dados: undefined, erro: null, em: 0, epoca: -1, carga: null, ajustes: [] });
    publicar(e);
  }
}

/** Tira da memória o que nenhuma tela aberta usa: tudo, ou só o que passou do prazo. */
export function soltarForaDaTela(idade = 0) {
  for (const [url, e] of entradas) {
    if (!e.ouvintes.size && !e.carga && !e.ajustes.length && Date.now() - e.em >= idade) entradas.delete(url);
  }
}
export const soltarAntigos = () => soltarForaDaTela(GUARDADO);

/** Traz antes do toque o que a próxima tela vai pedir, duas leituras por vez. */
export async function adiantar(urls: (string | null | undefined)[]) {
  const espera = [...new Set(urls)].filter((u): u is string => !!u && !entrada(u).tem && !entrada(u).erro);
  const um = async () => { for (let u = espera.shift(); u; u = espera.shift()) await garantir(u); };
  await Promise.all([um(), um()]);
}

/**
 * Dados de uma url da API. undefined: ainda não dá para saber a url (conta como carregando);
 * null: não há o que buscar.
 */
export function useDados<T>(url: string | null | undefined): Foto<T> {
  const ouvir = useCallback((o: () => void) => {
    if (!url) return () => {};
    const e = entrada(url);
    e.ouvintes.add(o);
    return () => { e.ouvintes.delete(o); };
  }, [url]);
  const foto = useSyncExternalStore(
    ouvir,
    () => (url ? entrada(url).foto : url === null ? NADA : CARREGANDO) as Foto<T>,
    () => CARREGANDO as Foto<T>,
  );
  useEffect(() => { if (url) void garantir(url); }, [url]);
  return foto;
}

const VAZIA: never[] = [];

/** Para as rotas que devolvem só um número. null: ainda não veio, ou não deu para ler. */
export function useTotal(url: string | null | undefined): number | null {
  const { dados } = useDados<unknown>(url);
  const n = Number(dados);
  return dados === undefined || !Number.isFinite(n) ? null : n;
}

/** Leitura fora de uma tela (ex.: ao abrir um modal), aproveitando o que já está guardado. */
export async function obter<T>(url: string): Promise<T> {
  await garantir(url);
  const e = entrada(url);
  if (!e.tem) throw e.erro;
  return e.foto.dados as T;
}

/** Para as rotas que devolvem lista. 404 = nada cadastrado ainda. */
export function useLista<T>(url: string | null | undefined): { lista: T[]; erro: unknown; carregando: boolean } {
  const { dados, erro, carregando } = useDados<T[]>(url);
  return { lista: Array.isArray(dados) ? dados : VAZIA, erro: dados || statusDe(erro) === 404 ? null : erro, carregando };
}
