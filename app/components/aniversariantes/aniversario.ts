// Aniversariantes do mês: busca na API e as contas de data (hoje, idade, dia da semana) e o
// link para parabenizar pelo WhatsApp. Datas de nascimento são só dia (AAAA-MM-DD), sem fuso.
import api from "@/app/api/api";

export type Aniversariante = { id_membro: number; nome: string; numero: string | null; birth: string; departamento: string | null };

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

// mes: 0 a 11, como no Date.
export async function buscarAniversariantes(mes: number): Promise<Aniversariante[]> {
  const { data } = await api.get<Aniversariante[]>(`/membro/aniversariantes/${mes + 1}`);
  return Array.isArray(data) ? data : [];
}

export type Quando = "pass" | "hoje" | "prox";

export type Cartao = Aniversariante & {
  quando: Quando;
  dia: string;      // "07"
  mesCurto: string; // "DEZ"
  idade: number;    // idade que completa no ano mostrado
  sub: string;      // "Sábado · faz 22 anos"
  whatsapp: string | null;
};

const partes = (birth: string) => birth.slice(0, 10).split("-").map(Number) as [number, number, number];

// Link do WhatsApp com a mensagem pronta. Celular guardado só com dígitos (DDD + número).
export function linkWhatsApp(numero: string | null, nome: string): string | null {
  let digitos = String(numero ?? "").replace(/\D/g, "");
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
  if (!/^55\d{10,11}$/.test(digitos)) return null;
  const primeiro = nome.trim().split(/\s+/)[0];
  const texto = `A paz do Senhor, ${primeiro}! Feliz aniversário! Que Deus abençoe ricamente o seu novo ano de vida.`;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`;
}

// Monta os cartões de um mês (ano e mes 0-11) em relação a hoje.
export function cartoes(lista: Aniversariante[], ano: number, mes: number, hoje = new Date()): Cartao[] {
  const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  return lista.map((a) => {
    const [y, , d] = partes(a.birth);
    const data = new Date(ano, mes, d);
    const t = data.getTime();
    const quando: Quando = t < hojeDia ? "pass" : t === hojeDia ? "hoje" : "prox";
    const idade = ano - y;
    return {
      ...a,
      quando,
      dia: String(d).padStart(2, "0"),
      mesCurto: MESES[mes].slice(0, 3).toUpperCase(),
      idade,
      sub: quando === "hoje" ? `Faz ${idade} anos hoje` : `${SEMANA[data.getDay()]} · ${quando === "pass" ? "fez" : "faz"} ${idade} anos`,
      whatsapp: linkWhatsApp(a.numero, a.nome),
    };
  });
}

export const pessoas = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;
