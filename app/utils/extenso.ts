// Valor em reais por extenso, a partir de centavos (BigInt), para recibos.
// Ex.: 35000n → "trezentos e cinquenta reais"; 123450n → "mil duzentos e trinta e quatro reais e cinquenta centavos".

const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 100) return "cem";
  const partes: string[] = [];
  const c = Math.floor(n / 100), r = n % 100;
  if (c) partes.push(CENTENAS[c]);
  if (r) partes.push(r < 20 ? UNIDADES[r] : DEZENAS[Math.floor(r / 10)] + (r % 10 ? " e " + UNIDADES[r % 10] : ""));
  return partes.join(" e ");
}

function inteiro(n: number): string {
  if (n === 0) return "zero";
  const grupos = [
    { v: Math.floor(n / 1_000_000) % 1000, nome: (v: number) => (v === 1 ? "um milhão" : `${ate999(v)} milhões`) },
    { v: Math.floor(n / 1000) % 1000, nome: (v: number) => (v === 1 ? "mil" : `${ate999(v)} mil`) },
    { v: n % 1000, nome: ate999 },
  ].filter((g) => g.v > 0);
  return grupos.map((g, i) => {
    if (i === 0) return g.nome(g.v);
    // "mil e cem", "mil e vinte", mas "mil duzentos e trinta".
    const ultimo = i === grupos.length - 1;
    return (ultimo && (g.v < 100 || g.v % 100 === 0) ? " e " : " ") + g.nome(g.v);
  }).join("");
}

export function porExtenso(centavos: bigint): string {
  const abs = centavos < 0n ? -centavos : centavos;
  const reais = Number(abs / 100n), cent = Number(abs % 100n);
  const partes: string[] = [];
  if (reais > 0 || cent === 0) {
    // "um milhão de reais", "dois milhões de reais"
    const redondo = reais >= 1_000_000 && reais % 1_000_000 === 0;
    partes.push(`${inteiro(reais)}${redondo ? " de" : ""} ${reais === 1 ? "real" : "reais"}`);
  }
  if (cent > 0) partes.push(`${ate999(cent)} ${cent === 1 ? "centavo" : "centavos"}`);
  return partes.join(" e ");
}
