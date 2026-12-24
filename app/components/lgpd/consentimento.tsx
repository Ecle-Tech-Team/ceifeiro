"use client";

import React from "react";
import { CalendarCheck, ShieldCheck, UserRound } from "lucide-react";
import { EditRow } from "@/app/components/ui/Modal";
import { brDate } from "@/app/utils/date";
import { gerarPlanilha, baixar } from "@/app/components/importacao/planilha";

// Consentimento do titular (LGPD art. 11) e responsável pelo menor de 12 anos (art. 14).
export type Forma = "assinado" | "verbal" | "online";
export const FORMAS: [Forma, string][] = [["assinado", "Assinado"], ["verbal", "Verbal"], ["online", "Online"]];
const NOMES: Record<string, string> = { assinado: "Ficha assinada", verbal: "Verbal", online: "Online", importacao: "Declarado na importação" };
export const IDADE_RESPONSAVEL = 12;

// Hoje no calendário de Brasília (AAAA-MM-DD).
export function hojeIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function idade(birth?: string | null) {
  if (!birth) return null;
  const [a, m, d] = birth.slice(0, 10).split("-").map(Number);
  const [ra, rm, rd] = hojeIso().split("-").map(Number);
  if (!a || !m || !d) return null;
  return ra - a - (rm < m || (rm === m && rd < d) ? 1 : 0);
}

export const menorDeIdade = (birth?: string | null) => (idade(birth) ?? 99) < IDADE_RESPONSAVEL;

export function textoConsentimento(em?: string | null, forma?: string | null) {
  if (!em || !forma) return null;
  return `${NOMES[forma] ?? forma} em ${brDate(em)}`;
}

// Campos do formulário: forma (chips) e data, em linhas separadas. Data começa em hoje.
export function CamposConsentimento({ id, forma, em, onForma, onEm, importado }: {
  id: string; forma: string; em: string; onForma: (f: Forma) => void; onEm: (v: string) => void; importado?: boolean;
}) {
  return (
    <>
      <EditRow icon={ShieldCheck} label="Consentimento" labelId={`${id}-l`}>
        <div className="cons">
          <div className="chips" role="radiogroup" aria-labelledby={`${id}-l`}>
            {FORMAS.map(([v, rotulo]) => (
              <label key={v}><input type="radio" name={id} value={v} checked={forma === v} onChange={() => onForma(v)} />{rotulo}</label>
            ))}
          </div>
          {importado && forma === "" && <small className="cons-h">Declarado pela igreja na importação. Escolha uma forma para atualizar.</small>}
        </div>
      </EditRow>
      <EditRow icon={CalendarCheck} label="Consentiu em" htmlFor={`${id}-d`}>
        <input id={`${id}-d`} className="ed-in" type="date" max={hojeIso()} value={em} onChange={(e) => onEm(e.target.value)} />
      </EditRow>
    </>
  );
}

export function CampoResponsavel({ id, valor, onChange }: { id: string; valor: string; onChange: (v: string) => void }) {
  return (
    <EditRow icon={UserRound} label="Responsável" htmlFor={id}>
      <input id={id} className="ed-in" placeholder={`Quem autorizou (menor de ${IDADE_RESPONSAVEL} anos)`} maxLength={150} value={valor} onChange={(e) => onChange(e.target.value)} />
    </EditRow>
  );
}

// Planilha com tudo o que a igreja guarda sobre o membro (pedido de acesso do titular).
type Dados = {
  membro: Record<string, string | null>;
  contribuicoes: { data: string; categoria: string; valor: string | number; descricao: string | null }[];
  visitantes_convidados: { nome: string; data_visita: string | null }[];
  informes_enviados: { ano: number; enviado_em: string; total: string | number }[];
};
export function baixarDadosMembro(d: Dados) {
  const m = d.membro;
  const cadastro: [string, string][] = [
    ["Igreja", m.igreja ?? ""], ["Nome", m.nome ?? ""], ["Código", m.cod_membro ?? ""], ["Celular", m.numero ?? ""],
    ["Nascimento", m.birth ? brDate(m.birth) : ""], ["Novo convertido", m.novo_convertido ?? ""], ["Departamento", m.departamento ?? ""],
    ["Responsável", m.responsavel ?? ""], ["Consentimento", textoConsentimento(m.consentimento_em, m.consentimento_forma) ?? "Sem registro"],
    ["Gerado em", brDate(hojeIso())],
  ];
  const blob = gerarPlanilha([
    { nome: "Cadastro", titulos: ["Campo", "Valor"], linhas: cadastro, larguras: [22, 50], colunasTexto: [1] },
    { nome: "Contribuições", titulos: ["Data", "Categoria", "Valor", "Descrição"], larguras: [12, 22, 14, 40],
      linhas: d.contribuicoes.map((c) => [{ data: c.data }, c.categoria, { reais: Number(c.valor) }, c.descricao ?? ""]) },
    { nome: "Visitantes convidados", titulos: ["Nome", "Data da visita"], larguras: [36, 16],
      linhas: d.visitantes_convidados.map((v) => [v.nome, v.data_visita ? { data: v.data_visita } : ""]) },
    { nome: "Informes enviados", titulos: ["Ano", "Enviado em", "Total"], larguras: [8, 14, 14],
      linhas: d.informes_enviados.map((i) => [i.ano, { data: i.enviado_em.slice(0, 10) }, { reais: Number(i.total) }]) },
  ]);
  baixar(blob, `Dados de ${m.nome ?? "membro"}.xlsx`);
}
