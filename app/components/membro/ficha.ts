// Ficha do membro na igreja: vínculo, batismo, cargo ministerial e situação no rol. As regras são
// conferidas de novo na API (helpers/fichaMembro.js). Sem React, para o teste rodar direto no Node.

export type Vinculo = 'membro' | 'congregado';
export type Situacao = 'ativo' | 'afastado' | 'transferido' | 'desligado' | 'falecido';
/** Como a ficha fica no formulário: datas e cargo vazios são "". */
export type Ficha = { vinculo: Vinculo; batismo: string; cargo: string; consagrado_em: string; situacao: Situacao; situacao_em: string };
/** Como a API devolve. */
export type FichaMembro = { vinculo?: Vinculo; batismo?: string | null; cargo?: string | null; consagrado_em?: string | null; situacao?: Situacao; situacao_em?: string | null };

export const VINCULOS: [Vinculo, string][] = [['membro', 'Membro'], ['congregado', 'Congregado']];
export const SITUACOES: [Situacao, string][] = [['ativo', 'Ativo'], ['afastado', 'Afastado'], ['transferido', 'Transferido'], ['desligado', 'Desligado'], ['falecido', 'Falecido']];
export const CARGOS: [string, string][] = [['auxiliar', 'Auxiliar'], ['cooperador', 'Cooperador'], ['cooperadora', 'Cooperadora'], ['diacono', 'Diácono'], ['diaconisa', 'Diaconisa'],
  ['presbitero', 'Presbítero'], ['evangelista', 'Evangelista'], ['missionario', 'Missionário'], ['missionaria', 'Missionária'], ['pastor', 'Pastor'], ['pastora', 'Pastora']];

const nome = (lista: [string, string][]) => (k?: string | null) => (k ? lista.find(([c]) => c === k)?.[1] ?? k : '');
export const nomeVinculo = nome(VINCULOS);
export const nomeSituacao = nome(SITUACOES);
export const nomeCargo = nome(CARGOS);

/** No rol: ativo ou afastado. Os outros ficam guardados, fora das listas e dos totais. */
export const noRol = (m: { situacao?: Situacao }) => !m.situacao || m.situacao === 'ativo' || m.situacao === 'afastado';
export const temCredencial = (m: FichaMembro) => !!m.cargo && (m.situacao ?? 'ativo') === 'ativo';

export const fichaVazia = (vinculo: Vinculo = 'membro'): Ficha => ({ vinculo, batismo: '', cargo: '', consagrado_em: '', situacao: 'ativo', situacao_em: '' });
export const fichaDe = (m: FichaMembro): Ficha => ({
  vinculo: m.vinculo ?? 'membro', batismo: m.batismo ?? '', cargo: m.cargo ?? '', consagrado_em: m.consagrado_em ?? '', situacao: m.situacao ?? 'ativo', situacao_em: m.situacao_em ?? '',
});

/** O que vai para a API: congregado não tem batismo nem cargo, e sem cargo não há consagração. */
export function dadosDaFicha(f: Ficha, hoje: string) {
  const membro = f.vinculo === 'membro';
  const cargo = (membro && f.cargo) || null;
  return {
    vinculo: f.vinculo, batismo: (membro && f.batismo) || null, cargo, consagrado_em: (cargo && f.consagrado_em) || null,
    situacao: f.situacao, situacao_em: f.situacao === 'ativo' ? null : f.situacao_em || hoje,
  };
}

const chave = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Quem já está cadastrado com o mesmo nome (sem acento e caixa) e o mesmo nascimento. */
export function acharDuplicado<T extends { nome: string; birth: string }>(membros: T[], nomeDigitado: string, nascimento: string): T | undefined {
  const alvo = chave(nomeDigitado);
  return alvo && nascimento ? membros.find((m) => String(m.birth).slice(0, 10) === nascimento && chave(m.nome) === alvo) : undefined;
}

export type Duplicado = { id_membro: number; nome: string; cod_membro: string; situacao?: Situacao };
/** A API recusou por já existir a pessoa (409 MEMBRO_DUPLICADO): devolve quem é. */
export const duplicadoDe = (erro: unknown): Duplicado | null => {
  const data = (erro as { response?: { data?: { code?: string; duplicado?: Duplicado } } })?.response?.data;
  return data?.code === 'MEMBRO_DUPLICADO' ? data.duplicado ?? null : null;
};
