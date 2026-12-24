"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Calendar, ChevronRight, Plus } from "lucide-react";

import { MobileSearch, MobileShell, MobileTitle, normalizar } from "@/app/components/mobile/MobileParts";
import { SortMenu, apiMessage } from "@/app/components/ui/PageParts";
import { Modal, ViewRow } from "@/app/components/ui/Modal";
import api from "@/app/api/api";

interface Aviso {
  id_aviso: number;
  titulo: string;
  conteudo: string;
  data_criacao?: string;
  is_global?: 0 | 1 | boolean;
  tipo_aviso?: "matriz" | "local";
}

type Ordem = "recent" | "oldest" | "name-asc" | "name-desc" | "data";
const ORDENS: [Ordem, string][] = [["recent", "Adicionados recentemente"], ["oldest", "Adicionados antigamente"], ["name-asc", "Nome A-Z"], ["name-desc", "Nome Z-A"], ["data", "Data de criação"]];
const daMatriz = (a: Aviso) => a.tipo_aviso === "matriz" || a.is_global === true || a.is_global === 1;
const tag = (a: Aviso) => (daMatriz(a) ? { cls: "tag tag-mat", label: "Aviso da Matriz" } : { cls: "tag tag-loc", label: "Aviso Local" });
// data_criacao é DATETIME: "2026-11-17 10:00:00" ou ISO.
const dataBr = (v?: string) => { const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };

export default function AvisosMobile() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [termo, setTermo] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("recent");
  const [aberto, setAberto] = useState<Aviso | null>(null);
  const [novo, setNovo] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [conteudo, setConteudo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get(`/avisos/matriz/${sessionStorage.getItem("id_igreja")}`);
      setAvisos(Array.isArray(data) ? data : []);
    } catch {
      setAvisos([]);
    } finally {
      setCarregado(true);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const lista = useMemo(() => {
    const q = normalizar(termo);
    const filtrados = avisos.filter((a) => normalizar(`${a.titulo} ${a.conteudo} ${dataBr(a.data_criacao)}`).includes(q));
    const cmp: Record<Ordem, (a: Aviso, b: Aviso) => number> = {
      recent: (a, b) => b.id_aviso - a.id_aviso,
      oldest: (a, b) => a.id_aviso - b.id_aviso,
      "name-asc": (a, b) => a.titulo.localeCompare(b.titulo),
      "name-desc": (a, b) => b.titulo.localeCompare(a.titulo),
      data: (a, b) => String(b.data_criacao ?? "").localeCompare(String(a.data_criacao ?? "")),
    };
    return [...filtrados].sort(cmp[ordem]);
  }, [avisos, termo, ordem]);

  const abrirNovo = () => { setTitulo(""); setConteudo(""); setNovo(true); };
  const publicar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!titulo.trim() || !conteudo.trim()) return void toast.warn("Preencha o título e a mensagem.", { position: "top-center" });
    setEnviando(true);
    try {
      await api.post("/avisos", { titulo: titulo.trim(), conteudo: conteudo.trim(), is_global: false, id_matriz: null });
      setNovo(false);
      setOrdem("recent");
      toast.success("Aviso publicado!", { position: "top-center", autoClose: 1500 });
      await carregar();
    } catch (error) {
      toast.error(apiMessage(error, "Não foi possível publicar o aviso."), { position: "top-center", autoClose: 4000 });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <MobileShell aba="eventos" after={<ToastContainer />}>
      <MobileTitle titulo="Avisos" links={[{ label: "Eventos", href: "/pages/eventosMobile" }]} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 48px", gap: 8 }}>
        <MobileSearch termo={termo} onPesquisar={setTermo} placeholder="Pesquisar avisos..." titulo="Pesquisar avisos" subtitulo="Busque por título, mensagem ou data." exemplo="Ex.: Reunião, batismo, 15/11" />
        <SortMenu options={ORDENS} value={ordem} onChange={setOrdem} />
        <button type="button" className="btn-add" style={{ gridColumn: "1 / -1" }} onClick={abrirNovo}><Plus className="i s20" aria-hidden="true" />Novo Aviso</button>
      </div>

      {carregado && lista.length === 0 && <p className="card empty">{termo ? "Nenhum aviso encontrado." : "Nenhum aviso publicado."}</p>}
      {lista.map((a) => {
        const t = tag(a);
        return (
          <button key={a.id_aviso} type="button" className="xm" onClick={() => setAberto(a)}>
            <span className="xm-body">
              <span className="xm-top"><span className={t.cls}>{t.label}</span><span style={{ fontSize: 13, color: "#64748b" }}>{dataBr(a.data_criacao)}</span></span>
              <span className="xm-tit">{a.titulo}</span>
              <span className="xc-txt">{a.conteudo}</span>
            </span>
            <ChevronRight className="i xm-chev" aria-hidden="true" />
          </button>
        );
      })}

      <Modal
        open={!!aberto} onClose={() => setAberto(null)} sheet
        title={aberto ? <><span className={tag(aberto).cls}>{tag(aberto).label}</span><span style={{ display: "block", marginTop: 10 }}>{aberto.titulo}</span></> : ""}
      >
        {aberto && (
          <>
            <div className="mx-b">
              <p style={{ fontSize: 15, lineHeight: 1.55, color: "#334155", whiteSpace: "pre-wrap" }}>{aberto.conteudo}</p>
              <div className="vw"><ViewRow icon={Calendar} label="Publicado em">{dataBr(aberto.data_criacao) || "—"}</ViewRow></div>
            </div>
            <div className="mx-f"><button type="button" className="btn pri" onClick={() => setAberto(null)}>Fechar</button></div>
          </>
        )}
      </Modal>

      <Modal open={novo} onClose={() => setNovo(false)} sheet as="form" onSubmit={publicar} title="Novo aviso" subtitle="Escreva o aviso que a igreja vai ver.">
        <div className="mx-b">
          <div className="f"><label htmlFor="am-tit">Título</label><input id="am-tit" maxLength={150} placeholder="Ex.: Reunião de ceifeiros" value={titulo} onChange={(e) => setTitulo(e.target.value)} /></div>
          <div className="f"><label htmlFor="am-cont">Mensagem</label><textarea id="am-cont" maxLength={2000} placeholder="Escreva o aviso para a igreja..." value={conteudo} onChange={(e) => setConteudo(e.target.value)} /></div>
        </div>
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={() => setNovo(false)}>Cancelar</button>
          <button type="submit" className="btn pri" disabled={enviando}>Publicar</button>
        </div>
      </Modal>
    </MobileShell>
  );
}
