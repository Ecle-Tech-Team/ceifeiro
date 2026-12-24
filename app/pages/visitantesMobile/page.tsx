"use client";
import React, { useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Plus, Trash2, UserRound } from "lucide-react";

import { MobileShell, MobileTitle } from "@/app/components/mobile/MobileParts";
import { apiMessage, Carregando } from "@/app/components/ui/PageParts";
import { ConfirmDialog } from "@/app/components/ui/Modal";
import { NovoVisitante } from "@/app/components/visitantes/NovoVisitante";
import { brDate } from "@/app/utils/date";
import api from "@/app/api/api";
import { ajuste, noToque, useLista } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";
import { useSessao } from "@/app/utils/sessao";

interface Visitante {
  id_visitante: number;
  nome: string;
  cristao?: "Sim" | "Não" | null;
  data_visita: string;
  congregacao?: string | null;
}

export default function VisitantesMobile() {
  const url = rotas.visitantes(useSessao());
  const { lista: visitantes, carregando } = useLista<Visitante>(url); // 404 = ainda não há visitantes
  const [novo, setNovo] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<Visitante | null>(null);

  // Visitas mais recentes primeiro.
  const lista = useMemo(() => [...visitantes].sort((a, b) => String(b.data_visita).localeCompare(String(a.data_visita)) || b.id_visitante - a.id_visitante), [visitantes]);

  const abrirNovo = () => setNovo(true);

  // Some da lista na hora; se o servidor recusar, volta com o motivo.
  const excluir = () => {
    if (!paraExcluir) return;
    const id = paraExcluir.id_visitante;
    noToque({
      exclusao: true,
      enviar: () => api.delete(`/visitante/${id}`),
      ajustes: [ajuste<Visitante[]>(url, (l) => l.filter((x) => x.id_visitante !== id))],
      ok: () => toast.success("Visitante removido.", { position: "top-center", autoClose: 1500 }),
      falhou: (e) => toast.error(apiMessage(e, "Não foi possível remover o visitante."), { position: "top-center", autoClose: 4000 }),
    });
    setParaExcluir(null);
  };

  return (
    <MobileShell aba="visitantes" after={<ToastContainer />}>
      <MobileTitle titulo="Visitantes" />
      <button type="button" className="btn-add" onClick={abrirNovo}><Plus className="i s20" aria-hidden="true" />Novo Visitante</button>

      {carregando ? <Carregando /> : lista.length === 0 ? (
        <p className="card empty">Nenhum visitante registrado ainda.</p>
      ) : (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {lista.map((v) => (
            <div key={v.id_visitante} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderBottom: "1px solid #f1f5f9" }}>
              <span style={{ display: "grid", placeItems: "center", width: 40, height: 40, flexShrink: 0, borderRadius: 12, background: "#EAF2EE", color: "#2D6A4F" }}><UserRound className="i" aria-hidden="true" /></span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h4 className="t1" style={{ fontSize: 17, color: "#000", lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.nome}</h4>
                <p style={{ fontSize: 14, color: "#000", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.congregacao || (v.cristao === "Sim" ? "Cristão" : "Não frequenta igreja")}</p>
              </div>
              <span style={{ fontSize: 15, color: "#000" }}>{brDate(v.data_visita).slice(0, 5)}</span>
              <button type="button" className="btn-icon" aria-label={`Excluir ${v.nome}`} onClick={() => setParaExcluir(v)}><Trash2 className="i s18" aria-hidden="true" /></button>
            </div>
          ))}
        </div>
      )}

      <NovoVisitante open={novo} onClose={() => setNovo(false)} sheet />
      <ConfirmDialog open={!!paraExcluir} onCancel={() => setParaExcluir(null)} onConfirm={excluir} title="Excluir visitante?"
        message={<>“{paraExcluir?.nome}” será apagado do sistema. Essa ação não pode ser desfeita.</>} />
    </MobileShell>
  );
}
