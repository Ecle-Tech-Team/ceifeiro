"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Calendar, ChevronRight, Clock, MapPin } from "lucide-react";

import { MobileSearch, MobileShell, MobileTitle, normalizar } from "@/app/components/mobile/MobileParts";
import { SortMenu } from "@/app/components/ui/PageParts";
import { Modal, ViewRow } from "@/app/components/ui/Modal";
import { brDate, dateTile, whenLong, whenShort } from "@/app/utils/date";
import api from "@/app/api/api";

interface Evento {
  id_evento: number;
  nome: string;
  data_inicio: string;
  horario_inicio: string;
  data_fim: string;
  horario_fim: string;
  local: string;
  is_global?: 0 | 1 | boolean;
  tipo_evento?: "matriz" | "local";
}

type Ordem = "recent" | "oldest" | "name-asc" | "name-desc";
const ORDENS: [Ordem, string][] = [["recent", "Adicionados recentemente"], ["oldest", "Adicionados antigamente"], ["name-asc", "Nome A-Z"], ["name-desc", "Nome Z-A"]];
const daMatriz = (e: Evento) => e.tipo_evento === "matriz" || e.is_global === true || e.is_global === 1;
const tag = (e: Evento) => (daMatriz(e) ? { cls: "tag tag-mat", label: "Evento da Matriz" } : { cls: "tag tag-loc", label: "Evento Local" });

export default function EventosMobile() {
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [termo, setTermo] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("recent");
  const [aberto, setAberto] = useState<Evento | null>(null);

  useEffect(() => {
    const igreja = sessionStorage.getItem("id_igreja");
    api.get(`/evento/matriz/${igreja}`)
      .then(({ data }) => setEventos(Array.isArray(data) ? data : []))
      .catch(() => setEventos([]))
      .finally(() => setCarregado(true));
  }, []);

  const lista = useMemo(() => {
    const q = normalizar(termo);
    const filtrados = eventos.filter((e) => normalizar(`${e.nome} ${e.local} ${brDate(e.data_inicio)}`).includes(q));
    const cmp: Record<Ordem, (a: Evento, b: Evento) => number> = {
      recent: (a, b) => b.id_evento - a.id_evento,
      oldest: (a, b) => a.id_evento - b.id_evento,
      "name-asc": (a, b) => a.nome.localeCompare(b.nome),
      "name-desc": (a, b) => b.nome.localeCompare(a.nome),
    };
    return [...filtrados].sort(cmp[ordem]);
  }, [eventos, termo, ordem]);

  return (
    <MobileShell aba="eventos">
      <MobileTitle titulo="Eventos" links={[{ label: "Avisos", href: "/pages/avisosMobile" }]} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 48px", gap: 8 }}>
        <MobileSearch termo={termo} onPesquisar={setTermo} placeholder="Pesquisar eventos..." titulo="Pesquisar eventos" subtitulo="Busque por nome, local ou data." exemplo="Ex.: Culto, Templo Sede, 23/11" />
        <SortMenu options={ORDENS} value={ordem} onChange={setOrdem} />
      </div>

      {carregado && lista.length === 0 && <p className="card empty">{termo ? "Nenhum evento encontrado." : "Nenhum evento cadastrado."}</p>}
      {lista.map((e) => {
        const d = dateTile(e.data_inicio);
        const t = tag(e);
        return (
          <button key={e.id_evento} type="button" className="xm" onClick={() => setAberto(e)}>
            <span className="dtile"><b>{d.dia}</b><small>{d.mes}</small></span>
            <span className="xm-body">
              <span className={t.cls}>{t.label}</span>
              <span className="xm-tit">{e.nome}</span>
              <span className="xc-meta"><Clock className="i" aria-hidden="true" /><span>{whenShort(e.data_inicio, e.horario_inicio, e.data_fim, e.horario_fim)}</span></span>
              <span className="xc-meta"><MapPin className="i" aria-hidden="true" /><span>{e.local}</span></span>
            </span>
            <ChevronRight className="i xm-chev" aria-hidden="true" />
          </button>
        );
      })}

      <Modal
        open={!!aberto} onClose={() => setAberto(null)} sheet
        title={aberto ? <><span className={tag(aberto).cls}>{tag(aberto).label}</span><span style={{ display: "block", marginTop: 10 }}>{aberto.nome}</span></> : ""}
      >
        {aberto && (
          <>
            <div className="mx-b">
              <div className="vw">
                <ViewRow icon={Calendar} label="Quando">{whenLong(aberto.data_inicio, aberto.horario_inicio, aberto.data_fim, aberto.horario_fim)}</ViewRow>
                <ViewRow icon={MapPin} label="Local">{aberto.local}</ViewRow>
              </div>
            </div>
            <div className="mx-f"><button type="button" className="btn pri" onClick={() => setAberto(null)}>Fechar</button></div>
          </>
        )}
      </Modal>
    </MobileShell>
  );
}
