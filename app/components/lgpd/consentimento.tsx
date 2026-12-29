"use client";

import React from "react";
import { CalendarCheck, ShieldCheck, UserRound } from "lucide-react";
import { EditRow } from "@/app/components/ui/Modal";
import { brDate } from "@/app/utils/date";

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
