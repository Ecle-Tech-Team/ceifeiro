"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast, ToastContainer } from "react-toastify";
import { Building2, CalendarDays, Clock, Download, Hash, Lock, MessageCircle, Plus, TextQuote, UserRound } from "lucide-react";

import { CartaDoc, nomeTipo, TIPOS, type Carta, type Igreja, type Tipo } from "@/app/components/carta/Carta";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { hojeIso } from "@/app/components/lgpd/consentimento";
import { ConfirmDialog, EditRow, Modal, ViewRow } from "@/app/components/ui/Modal";
import { apiMessage, PageShell } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import { displayPhone } from "@/app/utils/phone";
import api from "@/app/api/api";

import "react-toastify/dist/ReactToastify.css";

// Cartas de recomendação, mudança e apresentação, com número e validade (canvas: Cartas).
// O número sai da API na emissão; a prévia mostra o próximo número esperado.

type Filtro = "todas" | Tipo;
type Membro = { id_membro: number; nome: string };
type Form = { tipo: Tipo; id_membro: string; destino: string; dias: string; obs: string };
type Dados = Igreja & { cartas: Carta[] };

const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
const vazio = (): Form => ({ tipo: "rec", id_membro: "", destino: "", dias: "30", obs: "" });
const primeiroNome = (nome: string) => nome.split(/\s+/)[0];
const nomeArquivo = (t: string) => t.replace(/[\\/:*?"<>|]+/g, "-");

const dia = (iso: string) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
const somarDias = (iso: string, n: number) => new Date(dia(iso) + n * 86400000).toISOString().slice(0, 10);

// Situação da validade no calendário de Brasília.
function validade(c: Carta, hoje: string): [string, string] {
  const falta = Math.round((dia(c.validade) - dia(hoje)) / 86400000);
  if (falta < 0) return ["Vencida", "tag tag-off"];
  if (falta === 0) return ["Vence hoje", "tag tag-and"];
  if (falta <= 3) return [`Vence em ${falta} ${falta === 1 ? "dia" : "dias"}`, "tag tag-and"];
  return [`Válida até ${brDate(c.validade).slice(0, 5)}`, "tag tag-ok"];
}

// "17/11" no ano corrente; com o ano quando é de outro ano.
const emitidaEm = (iso: string, hoje: string) => (iso.slice(0, 4) === hoje.slice(0, 4) ? brDate(iso).slice(0, 5) : brDate(iso));

function textoWhatsapp(c: Carta) {
  return `Olá, ${primeiroNome(c.nome)}! Segue a sua carta de ${nomeTipo(c.tipo).toLowerCase()} Nº ${c.num} para a ${c.destino}, válida até ${brDate(c.validade)}. Deus abençoe!`;
}

export default function Cartas() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [semAcesso, setSemAcesso] = useState(false);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [modal, setModal] = useState<null | "nova" | "previa" | "doc">(null);
  const [form, setForm] = useState<Form>(vazio);
  const [sel, setSel] = useState<number | null>(null);
  const [emitindo, setEmitindo] = useState(false);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [imprimir, setImprimir] = useState<Carta | null>(null);
  const [assinante, setAssinante] = useState<string | null>(null);
  const hoje = hojeIso();

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const { data } = await api.get<Dados>("/carta");
      setDados(data);
    } catch (e) {
      if ((e as { response?: { status?: number } })?.response?.status === 403) setSemAcesso(true);
      else setErro(apiMessage(e, "Não foi possível carregar as cartas."));
    }
  }, []);

  useEffect(() => {
    void carregar();
    setAssinante(sessionStorage.getItem("nome"));
    const igreja = sessionStorage.getItem("id_igreja");
    if (igreja) {
      api.get(`/membro/igreja/${igreja}`)
        .then(({ data }) => setMembros((Array.isArray(data) ? data : []).map((m: Membro) => ({ id_membro: m.id_membro, nome: m.nome })).sort((a: Membro, b: Membro) => a.nome.localeCompare(b.nome, "pt-BR"))))
        .catch(() => setMembros([]));
    }
  }, [carregar]);

  const todas = useMemo(() => dados?.cartas ?? [], [dados]);
  const lista = todas.filter((c) => filtro === "todas" || c.tipo === filtro);
  const atual = todas.find((c) => c.id_carta === sel) ?? null;

  // Prévia: próximo número do ano (a API confirma na emissão).
  const ano = hoje.slice(0, 4);
  const proximo = todas.filter((c) => c.num.startsWith(`${ano}/`)).reduce((n, c) => Math.max(n, Number(c.num.split("/")[1])), 0) + 1;
  const nomeMembro = membros.find((m) => String(m.id_membro) === form.id_membro)?.nome ?? "";
  const previa = {
    num: `${ano}/${String(proximo).padStart(3, "0")}`, tipo: form.tipo, nome: nomeMembro, destino: form.destino.replace(/\s+/g, " ").trim(),
    observacao: form.obs.trim() || null, emitida_em: hoje, validade: somarDias(hoje, Number(form.dias)), emitida_por: assinante,
  };
  const incompleta = !form.id_membro || previa.destino.length < 2;
  const doc = modal === "previa" ? previa : atual;

  async function emitir() {
    setEmitindo(true);
    try {
      const { data } = await api.post<Carta>("/carta", { tipo: form.tipo, id_membro: Number(form.id_membro), destino: previa.destino, observacao: previa.observacao, dias: Number(form.dias) });
      setDados((d) => d && { ...d, cartas: [data, ...d.cartas] });
      setSel(data.id_carta);
      setModal("doc");
      setFiltro("todas");
      toast.success(`Carta ${data.num} emitida`, toastConfig);
    } catch (e) {
      toast.error(apiMessage(e, "Não foi possível emitir a carta."), toastConfig);
    } finally { setEmitindo(false); }
  }

  function enviar() {
    if (!atual) return;
    window.open(`https://wa.me/${whatsapp(atual.celular)}?text=${encodeURIComponent(textoWhatsapp(atual))}`, "_blank", "noopener,noreferrer");
    toast.success(`Carta pronta para enviar a ${primeiroNome(atual.nome)}`, toastConfig);
  }

  // O título da página vira o nome sugerido do PDF.
  function baixar(c: Carta) {
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; setImprimir(null); window.removeEventListener("afterprint", restaurar); };
    window.addEventListener("afterprint", restaurar);
    document.title = nomeArquivo(`carta-${c.num}-${c.nome}`);
    setImprimir(c);
    setTimeout(() => window.print(), 50);
  }

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Cartas" }];

  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Cartas">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores emitem cartas da igreja.</p></div>
      </PageShell>
    );
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <PageShell
      crumbs={crumbs}
      title="Cartas"
      subtitle="Cartas de recomendação, mudança e apresentação, com número e validade."
      titleAside={<button type="button" className="btn-add" disabled={!dados} onClick={() => { setForm(vazio()); setModal("nova"); }}><Plus className="i s20" aria-hidden="true" />Nova carta</button>}
      after={(
        <>
          <Modal open={modal === "nova"} onClose={() => setModal(null)} title="Nova carta" subtitle="Preencha e confira a prévia antes de emitir.">
            <div className="mx-b">
              <div className="chips" role="radiogroup" aria-label="Tipo de carta">
                {TIPOS.map(([k, l]) => <label key={k}><input type="radio" name="cn-tp" value={k} checked={form.tipo === k} onChange={() => setForm((f) => ({ ...f, tipo: k }))} />{l}</label>)}
              </div>
              <div className="vw">
                <EditRow icon={UserRound} label="Membro" htmlFor="cn-m">
                  <select id="cn-m" className="ed-in" value={form.id_membro} onChange={set("id_membro")}>
                    <option value="">{membros.length ? "Escolher membro…" : "Nenhum membro cadastrado"}</option>
                    {membros.map((m) => <option key={m.id_membro} value={m.id_membro}>{m.nome}</option>)}
                  </select>
                </EditRow>
                <EditRow icon={Building2} label="Para a igreja" htmlFor="cn-d">
                  <input id="cn-d" className="ed-in" placeholder="Nome da igreja que vai receber" maxLength={150} value={form.destino} onChange={set("destino")} />
                </EditRow>
                <EditRow icon={CalendarDays} label="Validade" htmlFor="cn-v">
                  <select id="cn-v" className="ed-in" value={form.dias} onChange={set("dias")}>
                    <option value="30">30 dias</option><option value="60">60 dias</option><option value="90">90 dias</option>
                  </select>
                </EditRow>
                <EditRow icon={TextQuote} label="Observação" htmlFor="cn-o">
                  <textarea id="cn-o" className="ed-in" placeholder="Opcional. Aparece na carta." maxLength={500} value={form.obs} onChange={set("obs")} />
                </EditRow>
              </div>
            </div>
            <div className="mx-f">
              <button type="button" className="btn ghost" onClick={() => setModal(null)}>Cancelar</button>
              <button type="button" className="btn pri" disabled={incompleta} onClick={() => setModal("previa")}>Ver prévia</button>
            </div>
          </Modal>

          <Modal open={(modal === "previa" || modal === "doc") && !!doc && !!dados} onClose={() => setModal(null)} size="lg"
            title={modal === "previa" ? "Prévia da carta" : `Carta Nº ${doc?.num ?? ""}`} subtitle={doc ? `${nomeTipo(doc.tipo)} · ${doc.nome}` : ""}>
            {doc && dados && (
              <>
                <div className="mx-b">
                  <div className="cart-g">
                    <div className="doc"><div className="doc-in doc-z" style={{ width: 334, height: 472 }}><div style={{ width: 794, height: 1123, transform: "scale(0.42)" }}><CartaDoc ig={dados} c={doc} /></div></div></div>
                    <div className="vw">
                      <ViewRow icon={Hash} label="Número">{modal === "previa" ? `${doc.num} (previsto)` : doc.num}</ViewRow>
                      <ViewRow icon={Building2} label="Para">{doc.destino}</ViewRow>
                      <ViewRow icon={CalendarDays} label="Emitida">{brDate(doc.emitida_em)}</ViewRow>
                      <ViewRow icon={Clock} label="Validade">{brDate(doc.validade)}</ViewRow>
                    </div>
                  </div>
                </div>
                {modal === "previa" ? (
                  <div className="mx-f">
                    <button type="button" className="btn ghost" onClick={() => setModal("nova")}>Voltar e editar</button>
                    <button type="button" className="btn pri" disabled={emitindo} onClick={emitir}>{emitindo ? "Emitindo..." : "Emitir carta"}</button>
                  </div>
                ) : atual && (
                  <div className="mx-f">
                    <button type="button" className="btn" disabled={!whatsapp(atual.celular)} title={whatsapp(atual.celular) ? undefined : "Membro sem celular cadastrado"} onClick={() => setConfirmarEnvio(true)}><MessageCircle className="i s18" aria-hidden="true" />Enviar no WhatsApp</button>
                    <button type="button" className="btn pri" onClick={() => baixar(atual)}><Download className="i s18" aria-hidden="true" />Baixar PDF</button>
                  </div>
                )}
              </>
            )}
          </Modal>

          <ConfirmDialog open={confirmarEnvio && !!atual} onCancel={() => setConfirmarEnvio(false)} onConfirm={() => { setConfirmarEnvio(false); enviar(); }}
            title="Confira o número" tone="info" icon={MessageCircle} confirmLabel="Abrir WhatsApp"
            message={<>A carta vai para <b>{displayPhone(atual?.celular ?? null)}</b>. Envie só se esse número for de {atual?.nome}.</>} />
          <ToastContainer />

          {dados && imprimir && typeof document !== "undefined" && createPortal(
            <div className="ia-print" aria-hidden="true">
              <style>{"@page{size:A4 portrait;margin:0}"}</style>
              <CartaDoc ig={dados} c={imprimir} />
            </div>,
            document.body,
          )}
        </>
      )}
    >
      <div className="list-bar">
        <div className="tabs" role="tablist" aria-label="Filtrar por tipo">
          {([["todas", "Todas"], ...TIPOS] as [Filtro, string][]).map(([k, l]) => (
            <button key={k} type="button" role="tab" className={filtro === k ? "on" : ""} aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
          ))}
        </div>
        <span className="list-n">{lista.length} {lista.length === 1 ? "carta" : "cartas"}</span>
      </div>

      {lista.length > 0 && (
        <div className="cards">
          {lista.map((c) => {
            const [vTxt, vCls] = validade(c, hoje);
            return (
              <div key={c.id_carta} className="card cr-card">
                <button type="button" className="hit" aria-label={`Abrir carta de ${c.nome}`} onClick={() => { setSel(c.id_carta); setModal("doc"); }} />
                <div className="lc-top"><span className="tag tag-loc">{nomeTipo(c.tipo)}</span><span className="lc-cod">Nº {c.num}</span></div>
                <h2 className="lc-tit">{c.nome}</h2>
                <p className="lc-big">Para {c.destino}</p>
                <div className="lc-foot row"><span className="xc-meta">Emitida em {emitidaEm(c.emitida_em, hoje)}</span><span className={vCls}>{vTxt}</span></div>
              </div>
            );
          })}
        </div>
      )}
      {!dados && <p className="card empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>}
      {dados && !todas.length && <p className="card empty">Nenhuma carta emitida ainda. Use “Nova carta” para emitir a primeira.</p>}
      {dados && todas.length > 0 && !lista.length && <p className="card empty">Nenhuma carta deste tipo.</p>}
    </PageShell>
  );
}
