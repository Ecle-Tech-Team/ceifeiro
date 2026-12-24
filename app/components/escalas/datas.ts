// Datas das escalas (AAAA-MM-DD, sem fuso) no formato do canvas.
const MES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const SEM = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

export const utc = (iso: string) => { const [a, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
export const somarDias = (iso: string, n: number) => new Date(utc(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
export const diasEntre = (de: string, ate: string) => Math.round((utc(ate).getTime() - utc(de).getTime()) / 86400000);
// "19:00" → "19h"; "19:30" → "19h30".
export const horaCurta = (hora: string) => { const [h, m] = hora.split(":"); return `${Number(h)}h${m === "00" ? "" : m}`; };
export const semana = (iso: string) => SEM[utc(iso).getUTCDay()];
export const diaMes = (iso: string) => ({ dia: iso.slice(8, 10), mes: MES[Number(iso.slice(5, 7)) - 1] });
export const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
// "na Portaria", "no Som": artigo de cada função da escala.
const MASCULINAS = ["Louvor", "Som"];
export const naFuncao = (funcao: string) => `${MASCULINAS.includes(funcao) ? "no" : "na"} ${funcao}`;
