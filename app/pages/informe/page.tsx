"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast, ToastContainer } from "react-toastify";
import { ArrowDownLeft, ChevronLeft, ChevronRight, Clock, Download, Hash, Info, Lock, MessageCircle, Phone, Send, Users } from "lucide-react";

import { InformeDoc, hojeBr, type Contribuinte, type DadosInformes } from "@/app/components/informe/Informe";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { ConfirmDialog, Modal, ViewRow } from "@/app/components/ui/Modal";
import { registrarAtividade } from "@/app/components/lgpd/Atividades";
import { apiMessage, initials, PageShell } from "@/app/components/ui/PageParts";
import { brl, cents } from "@/app/utils/money";
import { displayPhone } from "@/app/utils/phone";
import api from "@/app/api/api";

import "react-toastify/dist/ReactToastify.css";

// Informe anual de contribuições: um documento por contribuinte com tudo o que ele entregou no ano (canvas: InformeAnual).
// O envio é pelo WhatsApp do próprio celular: o sistema abre a conversa com a mensagem pronta e registra a data do envio.

type Filtro = "todos" | "nao" | "env";
type Situacao = "parcial" | "env" | "alterado" | "semcel" | "nao";

const COLS = "minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 1fr) minmax(0, 1fr)";
const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
// Ano corrente no calendário de Brasília, o mesmo que a API usa para liberar o envio.
const ANO_ATUAL = Number(new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(new Date()));
const vezes = (n: number) => `${n} ${n === 1 ? "contribuição" : "contribuições"}`;
const diaMes = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const primeiroNome = (nome: string) => nome.split(/\s+/)[0];
const nomeArquivo = (t: string) => t.replace(/[\\/:*?"<>|]+/g, "");

// Enviado só vale se o total não mudou depois (lançamento editado, novo ou apagado).
const enviado = (c: Contribuinte) => !!c.enviado_em && c.total_enviado != null && cents(c.total_enviado) === cents(c.total);

function situacao(c: Contribuinte, parcial: boolean): Situacao {
  if (parcial) return "parcial";
  if (enviado(c)) return "env";
  if (c.enviado_em) return "alterado";
  return whatsapp(c.celular) ? "nao" : "semcel";
}

function tagSituacao(c: Contribuinte, parcial: boolean): [string, string] {
  const s = situacao(c, parcial);
  if (s === "parcial") return ["Parcial", "tag tag-off"];
  if (s === "env") return [`Enviado em ${diaMes(c.enviado_em!)}`, "tag tag-ok"];
  if (s === "alterado") return ["Alterado após envio", "tag tag-and"];
  if (s === "semcel") return ["Sem celular", "tag tag-rec"];
  return ["Não enviado", "tag tag-and"];
}

function textoWhatsapp(d: DadosInformes, c: Contribuinte) {
  return `Olá, ${primeiroNome(c.nome)}! Segue o seu informe de contribuições de ${d.ano} (${d.igreja}): total de ${brl(cents(c.total))} em ${vezes(c.quantidade)}. Obrigado pela fidelidade. Deus abençoe!`;
}

export default function InformeAnual() {
  const [ano, setAno] = useState(ANO_ATUAL - 1);
  const [dados, setDados] = useState<DadosInformes | null>(null);
  const [erro, setErro] = useState("");
  const [semAcesso, setSemAcesso] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [sel, setSel] = useState<number | null>(null);
  // Envio para todos: primeiro confirma (fila null); depois abre um WhatsApp por vez.
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [envio, setEnvio] = useState<{ reenviar: boolean; fila: Contribuinte[] | null; i: number } | null>(null);
  const [imprimir, setImprimir] = useState<Contribuinte[]>([]);

  const parcial = ano >= ANO_ATUAL;

  const carregar = useCallback(async (a: number) => {
    setDados(null); setErro("");
    try {
      const { data } = await api.get<DadosInformes>(`/financas/informes/${a}`);
      setDados(data);
    } catch (e) {
      if ((e as { response?: { status?: number } })?.response?.status === 403) setSemAcesso(true);
      else setErro(apiMessage(e, "Não foi possível carregar os informes."));
    }
  }, []);

  useEffect(() => { void carregar(ano); }, [ano, carregar]);

  const todos = useMemo(() => dados?.contribuintes ?? [], [dados]);
  const lista = todos.filter((c) => filtro === "todos" || (filtro === "env" ? enviado(c) : !enviado(c)));
  const atual = todos.find((c) => c.id_membro === sel) ?? null;
  const total = todos.reduce((t, c) => t + cents(c.total), 0n);
  const nEnv = todos.filter(enviado).length;
  const nNao = todos.filter((c) => !enviado(c) && whatsapp(c.celular)).length;
  const nSemCel = todos.filter((c) => !whatsapp(c.celular)).length;
  const vaoReceber = todos.filter((c) => whatsapp(c.celular) && (envio?.reenviar || !enviado(c)));

  function marcarEnviado(c: Contribuinte) {
    if (!dados) return;
    window.open(`https://wa.me/${whatsapp(c.celular)}?text=${encodeURIComponent(textoWhatsapp(dados, c))}`, "_blank", "noopener,noreferrer");
    api.post<{ enviado_em: string; total_enviado: string }>(`/financas/informes/${dados.ano}/${c.id_membro}/envio`)
      .then(({ data }) => setDados((d) => d && { ...d, contribuintes: d.contribuintes.map((x) => (x.id_membro === c.id_membro ? { ...x, ...data } : x)) }))
      .catch((e) => toast.error(apiMessage(e, "Não foi possível registrar o envio."), toastConfig));
  }

  function enviarUm() {
    if (!atual) return;
    marcarEnviado(atual);
    toast.success(`Informe enviado para ${primeiroNome(atual.nome)}`, toastConfig);
  }

  function proximoEnvio() {
    if (!envio?.fila) return;
    marcarEnviado(envio.fila[envio.i]);
    const i = envio.i + 1;
    if (i < envio.fila.length) { setEnvio({ ...envio, i }); return; }
    toast.success(`${envio.fila.length} ${envio.fila.length === 1 ? "informe enviado" : "informes enviados"}`, toastConfig);
    setEnvio(null);
  }

  // O título da página vira o nome sugerido do PDF.
  function baixar(quais: Contribuinte[]) {
    if (!dados || !quais.length) return;
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; setImprimir([]); window.removeEventListener("afterprint", restaurar); };
    window.addEventListener("afterprint", restaurar);
    document.title = nomeArquivo(quais.length === 1 ? `informe-${dados.ano}-${quais[0].nome}` : `informes-${dados.ano}-${dados.igreja}`);
    setImprimir(quais);
    registrarAtividade("informes.baixar", `ano ${dados.ano}, ${quais.length} ${quais.length === 1 ? "informe" : "informes"}`);
    setTimeout(() => window.print(), 50);
  }

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Financeiro", href: "/pages/financeiro" }, { label: "Informe anual" }];

  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Informe anual">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores acessam o financeiro da igreja.</p></div>
      </PageShell>
    );
  }

  const [stTxt] = atual ? tagSituacao(atual, parcial) : [""];
  const fila = envio?.fila;
  const daVez = fila?.[envio!.i];

  return (
    <PageShell
      crumbs={crumbs}
      title="Informe anual"
      subtitle="Um documento por contribuinte com tudo o que ele entregou no ano."
      titleAside={(
        <div className="ano-nav">
          <button type="button" className="btn-icon" aria-label="Ano anterior" disabled={ano <= 2000} onClick={() => { setAno(ano - 1); setFiltro("todos"); }}><ChevronLeft className="i s20" aria-hidden="true" /></button>
          <b aria-live="polite">{ano}</b>
          <button type="button" className="btn-icon" aria-label="Próximo ano" disabled={ano >= ANO_ATUAL} onClick={() => { setAno(ano + 1); setFiltro("todos"); }}><ChevronRight className="i s20" aria-hidden="true" /></button>
        </div>
      )}
      after={(
        <>
          <Modal open={!!atual && !!dados} onClose={() => setSel(null)} size="lg" title={`Informe ${ano}`} subtitle={atual ? [atual.nome, atual.cod_membro].filter(Boolean).join(" · ") : ""}>
            {atual && dados && (
              <>
                <div className="mx-b">
                  <div className="cart-g">
                    <div className="doc"><div className="doc-in doc-z" style={{ width: 334, height: 472 }}><div style={{ width: 794, height: 1123, transform: "scale(0.42)" }}><InformeDoc d={dados} c={atual} parcial={parcial} /></div></div></div>
                    <div className="vw">
                      <ViewRow icon={ArrowDownLeft} label="Total no ano">{brl(cents(atual.total))}</ViewRow>
                      <ViewRow icon={Hash} label="Contribuições">{vezes(atual.quantidade)}</ViewRow>
                      <ViewRow icon={Phone} label="Celular">{displayPhone(atual.celular) || "Não cadastrado"}</ViewRow>
                      <ViewRow icon={Send} label="Situação">{stTxt}</ViewRow>
                    </div>
                  </div>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn" disabled={!whatsapp(atual.celular) || parcial} onClick={() => setConfirmarEnvio(true)}><MessageCircle className="i s18" aria-hidden="true" />Enviar no WhatsApp</button>
                  <button type="button" className="btn pri" onClick={() => baixar([atual])}><Download className="i s18" aria-hidden="true" />Baixar PDF</button>
                </div>
              </>
            )}
          </Modal>

          <ConfirmDialog open={confirmarEnvio && !!atual} onCancel={() => setConfirmarEnvio(false)} onConfirm={() => { setConfirmarEnvio(false); enviarUm(); }}
            title="Confira o número" tone="info" icon={MessageCircle} confirmLabel="Abrir WhatsApp"
            message={<>O informe vai para <b>{displayPhone(atual?.celular ?? null)}</b> com o total do ano. Envie só se esse número for de {atual?.nome}.</>} />

          <Modal open={!!envio} onClose={() => setEnvio(null)} title={`Enviar informes de ${ano}`} subtitle="Cada contribuinte recebe só o próprio informe, pelo WhatsApp.">
            {envio && !fila && (
              <>
                <div className="mx-b">
                  <div className="sum">
                    <div className="ok"><small>Vão receber</small><b>{vaoReceber.length}</b></div>
                    <div><small>Já receberam</small><b>{nEnv}</b></div>
                    <div className="er"><small>Sem celular</small><b>{nSemCel}</b></div>
                  </div>
                  <label className="chk"><input type="checkbox" checked={envio.reenviar} onChange={() => setEnvio({ ...envio, reenviar: !envio.reenviar })} />Enviar de novo para quem já recebeu</label>
                  <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Quem não tem celular cadastrado fica de fora. Baixe o PDF e entregue impresso.</span></p>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setEnvio(null)}>Cancelar</button>
                  <button type="button" className="btn pri" disabled={!vaoReceber.length} onClick={() => setEnvio({ ...envio, fila: vaoReceber, i: 0 })}>Enviar {vaoReceber.length} {vaoReceber.length === 1 ? "informe" : "informes"}</button>
                </div>
              </>
            )}
            {fila && daVez && (
              <>
                <div className="mx-b">
                  <p className="ie-pos" aria-live="polite">Informe {envio!.i + 1} de {fila.length}</p>
                  <div className="mb">
                    <span className="av" aria-hidden="true">{initials(daVez.nome)}</span>
                    <div><p className="mb-n"><span className="mb-t">{daVez.nome}</span></p><p className="mb-c">{displayPhone(daVez.celular)} · {brl(cents(daVez.total))}</p></div>
                  </div>
                  <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>O WhatsApp abre com a mensagem pronta. Envie por lá e volte aqui para o próximo.</span></p>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setEnvio(null)}>Parar</button>
                  <button type="button" className="btn pri" onClick={proximoEnvio}><MessageCircle className="i s18" aria-hidden="true" />Abrir WhatsApp de {primeiroNome(daVez.nome)}</button>
                </div>
              </>
            )}
          </Modal>
          <ToastContainer />

          {dados && imprimir.length > 0 && typeof document !== "undefined" && createPortal(
            <div className="ia-print" aria-hidden="true">
              <style>{"@page{size:A4 portrait;margin:0}"}</style>
              {imprimir.map((c) => <InformeDoc key={c.id_membro} d={dados} c={c} parcial={parcial} />)}
            </div>,
            document.body,
          )}
        </>
      )}
    >
      {parcial && (
        <p className="mx-note" style={{ fontSize: 15 }}><Clock className="i s20" aria-hidden="true" /><span>{ano} ainda não terminou. Os valores são parciais e os informes ficam completos em 01/01/{ano + 1}.</span></p>
      )}

      <div className="kpis">
        <div className="card kpi"><p className="kpi-l"><Users className="i" aria-hidden="true" />Contribuintes</p><p className="kpi-v">{dados ? todos.length : "—"}</p><p className="kpi-s">com pelo menos uma contribuição</p></div>
        <div className="card kpi ent"><p className="kpi-l"><ArrowDownLeft className="i" aria-hidden="true" />Total identificado</p><p className="kpi-v">{dados ? brl(total) : "—"}</p><p className="kpi-s">{dados ? (parcial ? `até ${hojeBr().slice(0, 5)} · ${brl(cents(dados.sem_contribuinte))} sem contribuinte` : `${brl(cents(dados.sem_contribuinte))} sem contribuinte ficam de fora`) : " "}</p></div>
        <div className="card kpi res"><p className="kpi-l"><Send className="i" aria-hidden="true" />Informes enviados</p><p className="kpi-v">{parcial || !dados ? "—" : `${nEnv} de ${todos.length}`}</p><p className="kpi-s">{parcial ? "disponível em janeiro" : `${nNao} não ${nNao === 1 ? "enviado" : "enviados"} · ${nSemCel} sem celular`}</p></div>
      </div>

      <div className="list-bar">
        <div className="tabs" role="tablist" aria-label="Filtrar informes">
          {([["todos", "Todos"], ["nao", "Não enviados"], ["env", "Enviados"]] as [Filtro, string][]).map(([k, l]) => (
            <button key={k} type="button" role="tab" className={filtro === k ? "on" : ""} aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button type="button" className="btn" disabled={!todos.length} onClick={() => baixar(todos)}><Download className="i s18" aria-hidden="true" />Baixar todos (PDF)</button>
          <button type="button" className="btn pri" disabled={parcial || !todos.length} onClick={() => setEnvio({ reenviar: false, fila: null, i: 0 })}><MessageCircle className="i s18" aria-hidden="true" />{parcial ? "Envio liberado em janeiro" : "Enviar para todos"}</button>
        </div>
      </div>

      <div className="tbl-wrap lite">
        <div className="dt">
          <div className="dt-h" style={{ gridTemplateColumns: COLS }}><span>Contribuinte</span><span>Contribuições</span><span>Situação</span><span>Total no ano</span></div>
          {lista.map((c) => {
            const [st, tag] = tagSituacao(c, parcial);
            return (
              <div key={c.id_membro} className="dt-r" style={{ gridTemplateColumns: COLS }}>
                <button type="button" className="hit" aria-label={`Ver informe de ${c.nome}`} onClick={() => setSel(c.id_membro)} />
                <div className="c-mb" data-label="Contribuinte"><div className="mb"><span className="av" aria-hidden="true">{initials(c.nome)}</span><div><p className="mb-n"><span className="mb-t">{c.nome}</span></p><p className="mb-c">{c.cod_membro}</p></div></div></div>
                <span className="c-niv" data-label="Contribuições">{vezes(c.quantidade)}</span>
                <span className="c-dep" data-label="Situação"><span className={tag}>{st}</span></span>
                <span className="c-tel" data-label="Total no ano" style={{ fontWeight: 800, color: "#0f172a" }}>{brl(cents(c.total))}</span>
              </div>
            );
          })}
          {!dados && <p className="empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>}
          {dados && !todos.length && <p className="empty">Nenhuma entrada de {ano} tem contribuinte informado. Informe o contribuinte nos lançamentos do Financeiro para gerar os informes.</p>}
          {dados && todos.length > 0 && !lista.length && <p className="empty">Nenhum informe neste filtro.</p>}
        </div>
      </div>
    </PageShell>
  );
}
