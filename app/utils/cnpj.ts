// CNPJ: desde julho de 2026 os 12 primeiros caracteres podem ter letras; os 2 dígitos finais são
// sempre números. A API confere de novo (helpers/cnpj.js); aqui é só para avisar antes de enviar.
const limpar = (v: string | null | undefined) => String(v ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

// 12345678000190 -> 12.345.678/0001-90 (aceita digitação parcial).
export function mascaraCnpj(v: string): string {
  const c = limpar(v).slice(0, 14);
  return [c.slice(0, 2), c.slice(2, 5) && `.${c.slice(2, 5)}`, c.slice(5, 8) && `.${c.slice(5, 8)}`, c.slice(8, 12) && `/${c.slice(8, 12)}`, c.slice(12) && `-${c.slice(12)}`].join('');
}

function digito(base: string) {
  let soma = 0;
  for (let i = base.length - 1, peso = 2; i >= 0; i -= 1, peso = peso === 9 ? 2 : peso + 1) soma += (base.charCodeAt(i) - 48) * peso;
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** O que há de errado com o CNPJ digitado, ou "" se está certo. */
export function erroCnpj(v: string | null | undefined): string {
  const c = limpar(v);
  if (!c) return 'Informe o CNPJ.';
  if (c.length !== 14) return 'O CNPJ tem 14 caracteres.';
  const base = c.slice(0, 12), d1 = digito(base);
  return /^[0-9A-Z]{12}\d{2}$/.test(c) && !/^(.)\1{13}$/.test(c) && c.endsWith(`${d1}${digito(base + d1)}`) ? '' : 'CNPJ inválido. Confira os números.';
}

export const mesmoCnpj = (a: string | null | undefined, b: string | null | undefined) => limpar(a) === limpar(b);

/** A mensagem da API quando o problema é o CNPJ (ex.: já cadastrado); senão, "". */
export function recusaDeCnpj(error: unknown): string {
  const data = (error as { response?: { data?: { code?: string; message?: string } } })?.response?.data;
  return data?.code === 'CNPJ' ? data.message ?? 'CNPJ recusado.' : '';
}
