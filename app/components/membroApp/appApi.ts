import axios from 'axios';

// Cliente da API do app do membro (/app). Sessão própria (cookie ceifeiro_app): um 401 aqui manda
// para a tela de entrar do app, nunca para o login do Ceifeiro.
export const appApi = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333'}/app`,
  withCredentials: true,
});

export type Perfil = 'adorador' | 'componente' | 'regente';
export type Hinario = 'harpa' | 'ccb' | 'geral';

export type Eu = {
  nome: string; primeiro: string; cod_membro: string; igreja: string; cidade: string | null;
  perfil: Perfil; departamento: string | null; hinario: 'harpa' | 'ccb'; notificacoes: boolean;
};

export type HinoResumo = { hinario: Hinario; numero: number; titulo: string; autor: string | null; fav?: boolean; categoria?: string | null; indisponivel?: boolean };

export type Parte = { k: TipoParte; obs?: string; c?: number[] };
export type TipoParte = 'intro' | 'estrofe' | 'coro' | 'ponte' | 'inter' | 'final';

export type Hino = HinoResumo & {
  partes: { k: TipoParte }[];
  letra: { k: TipoParte; linhas: string[] }[] | null;
  liberacao: { base: 'dp' | 'licenca'; credito: string | null } | null;
  fav: boolean;
  grupo: null | { categoria: string | null; tom: number | null; bpm: number | null; compasso: string | null; nota: string | null; partes: Parte[] | null; atualizado_em: string | null; atualizado_por: string | null };
  playlists: { id_playlist: number; nome: string }[];
};

export type EventoGrupo = {
  id: number; tipo: 'ensaio' | 'apresentacao'; titulo: string; data: string; hora: string; local: string; descricao: string | null;
  pedir_presenca: boolean; na_igreja: boolean; repertorio: HinoResumo[]; vao: number; nao_vao: number; minha: 'vai' | 'nao' | null;
};

export type ItemIgreja = { tipo: 'evento' | 'apresentacao'; id: number; titulo: string; data: string; hora: string | null; local: string | null; origem: 'matriz' | 'local' | 'grupo'; descricao?: string | null; dep_nome?: string };
export type Aviso = { id: number; titulo: string; conteudo: string; criado_em: string; origem: 'matriz' | 'local' };

export const NOME_HINARIO: Record<Hinario, string> = { harpa: 'Harpa Cristã', ccb: 'Hinário 5 CCB', geral: 'Hinos Cristãos' };
export const CATEGORIAS = ['Ceia', 'Batismo', 'Natal', 'Missões', 'Família', 'Páscoa', 'Louvor'];

export function mensagem(error: unknown, padrao: string) {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (data && typeof data === 'object' && 'message' in data && typeof (data as { message: unknown }).message === 'string') return (data as { message: string }).message;
  return padrao;
}
export const status = (error: unknown) => (error as { response?: { status?: number } })?.response?.status;

// ---- Datas (texto AAAA-MM-DD, sem fuso) ----
const MESES_C = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const diaMes = (iso: string) => ({ dia: iso.slice(8, 10), mes: MESES_C[Number(iso.slice(5, 7)) - 1] });
export function quando(iso: string, hora?: string | null) {
  const [a, m, d] = iso.split('-').map(Number);
  const sem = DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
  const h = hora ? ` · ${hora.slice(0, 2)}h${hora.slice(3, 5) === '00' ? '' : hora.slice(3, 5)}` : '';
  return `${sem}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}${h}`;
}
export const dataBr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

// ---- Cifra: graus do campo harmônico maior, transpostos para o tom do grupo (canvas) ----
export const TONS = ['Dó', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];
const NOTAS_S = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTAS_B = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const GRAUS: [number, string, string][] = [[0, '', 'I'], [2, 'm', 'ii'], [4, 'm', 'iii'], [5, '', 'IV'], [7, '', 'V'], [9, 'm', 'vi'], [7, '7', 'V7'], [0, '7', 'I7']];
export const acorde = (tom: number, g: number) => ([1, 3, 5, 8, 10].includes(tom) ? NOTAS_B : NOTAS_S)[(tom + GRAUS[g][0]) % 12] + GRAUS[g][1];
export const TIPOS: Record<TipoParte, string> = { intro: 'Introdução', estrofe: 'Estrofe', coro: 'Coro', ponte: 'Ponte', inter: 'Interlúdio', final: 'Final' };
export function nomesPartes(ps: { k: TipoParte }[]) { let n = 0; return ps.map((x) => (x.k === 'estrofe' ? `Estrofe ${++n}` : TIPOS[x.k])); }

export const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const marcaHino = (h: HinoResumo) => (h.hinario === 'geral' ? '♪' : String(h.numero));
export const subHino = (h: HinoResumo) => (h.hinario === 'geral' ? (h.autor || 'Hinos Cristãos') : `${NOME_HINARIO[h.hinario]} · nº ${h.numero}`);
