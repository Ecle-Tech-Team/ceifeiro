'use client'
import { useMemo } from 'react';

import { useLista } from '@/app/api/dados';
import { rotas } from '@/app/api/rotas';
import { noRol, type Situacao } from '@/app/components/membro/ficha';
import { useSessao } from '@/app/utils/sessao';

export type NomeMembro = { id_membro: number; nome: string };

/** Quem está no rol da igreja, em ordem alfabética, para os campos de escolha. Só busca quando "ativo". */
export function useMembros(ativo = true) {
  const sessao = useSessao();
  const { lista, carregando } = useLista<NomeMembro & { situacao?: Situacao }>(ativo ? rotas.membros(sessao) : null);
  const membros = useMemo(() => lista.filter(noRol).map((m) => ({ id_membro: m.id_membro, nome: m.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [lista]);
  return { membros, carregando };
}
