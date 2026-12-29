export type Fatia = { nome: string; v: bigint; pct: number };

/** Quanto "parte" é de "todo", em % inteiro (0 quando não há todo). */
export const pctDe = (parte: bigint | number, todo: bigint | number) => (Number(todo) > 0 ? Math.round((Number(parte) / Number(todo)) * 100) : 0);

/** Soma por nome (centavos), da maior fatia para a menor. */
export function fatias(itens: Iterable<readonly [string, bigint]>): Fatia[] {
  const mapa = new Map<string, bigint>();
  for (const [nome, v] of itens) mapa.set(nome, (mapa.get(nome) ?? 0n) + v);
  const total = [...mapa.values()].reduce((a, b) => a + b, 0n);
  return [...mapa].sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0)).map(([nome, v]) => ({ nome, v, pct: pctDe(v, total) }));
}
