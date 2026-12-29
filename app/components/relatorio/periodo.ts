// Períodos dos relatórios, no calendário de quem está usando.
export type Per = 'mes' | 'ant' | 'ano' | 'doze' | 'custom';

export const PERIODOS: Record<Per, string> = { mes: 'Este mês', ant: 'Mês passado', ano: 'Este ano', doze: '12 meses', custom: 'Personalizado' };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Primeiro e último dia, sempre em meses inteiros. "12 meses" termina no mês atual. */
export function periodo(per: Exclude<Per, 'custom'>, hoje = new Date()): [string, string] {
  const dia = (meses: number, d: number) => iso(new Date(hoje.getFullYear(), hoje.getMonth() + meses, d));
  if (per === 'mes') return [dia(0, 1), dia(1, 0)];
  if (per === 'ant') return [dia(-1, 1), dia(0, 0)];
  if (per === 'doze') return [dia(-11, 1), dia(1, 0)];
  return [`${hoje.getFullYear()}-01-01`, `${hoje.getFullYear()}-12-31`];
}
