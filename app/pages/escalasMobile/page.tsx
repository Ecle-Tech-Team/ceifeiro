"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast, ToastContainer } from "react-toastify";
import { CalendarDays, ChevronLeft, Info } from "lucide-react";

import { MobileShell } from "@/app/components/mobile/MobileParts";
import { diaMes, horaCurta, naFuncao, semana } from "@/app/components/escalas/datas";
import { Modal } from "@/app/components/ui/Modal";
import { apiMessage } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import api from "@/app/api/api";

import "react-toastify/dist/ReactToastify.css";

// Minhas escalas: o obreiro confirma ou pede troca (canvas: Minhas escalas).
// O usuário é ligado ao membro pelo código de membro, na mesma igreja.

type Status = "pend" | "ok" | "troca";
type Item = { id_item: number; funcao: string; status: Status; motivo: string | null; titulo: string; data: string; hora: string };
type Presenca = "sem" | "vai" | "nao";
type Visita = { id_part: number; status: Presenca; refazer: boolean; situacao: "aguarda" | "ok" | "sugerida"; dep_nome: string; data: string; hora: string; ocasiao: string; transporte: "carro" | "van" | "onibus"; saida: string | null; destino: string; responder_ate: string };
type Dados = { vinculado: boolean; cod_membro: string | null; itens: Item[]; visitas?: Visita[] };

const ST: Record<Status, [string, string]> = { ok: ["Confirmado", "tag tag-ok"], pend: ["Aguardando você", "tag tag-and"], troca: ["Troca pedida", "tag tag-rec"] };
const VST: Record<Presenca, [string, string]> = { vai: ["Você vai", "tag tag-ok"], nao: ["Você não vai", "tag tag-off"], sem: ["", "tag tag-and"] };
// Situação da visita entre as igrejas, para o obreiro saber se a data ainda pode mudar.
const SIT: Record<Visita["situacao"], string> = { aguarda: "Esperando a congregação confirmar a data", ok: "Data confirmada pela congregação", sugerida: "A congregação sugeriu outra data: pode mudar" };
const TRANSP = { carro: "Carro próprio", van: "Van da igreja", onibus: "Ônibus fretado" };
const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };

export default function MinhasEscalas() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [troca, setTroca] = useState<Item | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const { data } = await api.get<Dados>("/escala/minhas");
      setDados(data);
    } catch (e) {
      setErro(apiMessage(e, "Não foi possível carregar as suas escalas."));
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  async function responder(item: Item, acao: "ok" | "troca", texto?: string) {
    setOcupado(true);
    try {
      const { data } = await api.put<{ status: Status; motivo: string | null }>(`/escala/minhas/${item.id_item}`, { acao, motivo: texto });
      setDados((d) => d && { ...d, itens: d.itens.map((x) => (x.id_item === item.id_item ? { ...x, status: data.status, motivo: data.motivo } : x)) });
      setTroca(null);
      toast.success(acao === "ok" ? "Presença confirmada" : "Pedido enviado ao pastor", toastConfig);
    } catch (e) {
      toast.error(apiMessage(e, "Não foi possível enviar a resposta."), toastConfig);
    } finally { setOcupado(false); }
  }

  async function responderVisita(v: Visita, acao: "vai" | "nao") {
    setOcupado(true);
    try {
      await api.put(`/escala/minhas/visita/${v.id_part}`, { acao });
      setDados((d) => d && { ...d, visitas: (d.visitas ?? []).map((x) => (x.id_part === v.id_part ? { ...x, status: acao } : x)) });
      setDados((d) => d && { ...d, visitas: (d.visitas ?? []).map((x) => (x.id_part === v.id_part ? { ...x, refazer: false } : x)) });
      toast.success(acao === "vai" ? "Você entrou na lista de quem vai" : "Avisamos o líder que você não vai", toastConfig);
    } catch (e) {
      toast.error(apiMessage(e, "Não foi possível enviar a resposta."), toastConfig);
    } finally { setOcupado(false); }
  }

  // Cultos e visitas numa lista só, por data.
  type Linha = { chave: string; data: string; hora: string; culto?: Item; visita?: Visita };
  const linhas: Linha[] = [
    ...(dados?.itens ?? []).map((e) => ({ chave: `c${e.id_item}`, data: e.data, hora: e.hora, culto: e })),
    ...(dados?.visitas ?? []).map((v) => ({ chave: `v${v.id_part}`, data: v.data, hora: v.hora, visita: v })),
  ].sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));

  const enviarTroca = (event: React.FormEvent) => { event.preventDefault(); if (troca) void responder(troca, "troca", motivo); };

  return (
    <MobileShell aba="nenhum" after={(
      <>
        <Modal open={!!troca} onClose={() => setTroca(null)} sheet as="form" onSubmit={enviarTroca} title="Pedir troca"
          subtitle={troca ? `${troca.funcao} · ${troca.titulo}, ${brDate(troca.data).slice(0, 5)}` : ""}>
          <div className="mx-b">
            <label className="ed-l" htmlFor="mt-m">Motivo</label>
            <textarea id="mt-m" className="ed-in" style={{ marginTop: -8 }} placeholder="Ex.: vou viajar nesse fim de semana" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <p className="mx-note"><Info className="i s20" aria-hidden="true" />O pastor recebe o pedido e escolhe quem vai no seu lugar.</p>
          </div>
          <div className="mx-f">
            <button type="button" className="btn ghost" onClick={() => setTroca(null)}>Cancelar</button>
            <button type="submit" className="btn pri" disabled={ocupado || motivo.trim().length < 3}>{ocupado ? "Enviando..." : "Enviar pedido"}</button>
          </div>
        </Modal>
        <ToastContainer />
      </>
    )}>
      <Link href="/pages/inicioMobile" className="crumb" style={{ fontSize: 15 }}><ChevronLeft className="i s18" aria-hidden="true" />Início</Link>
      <h1 className="mtitle">Minhas escalas</h1>

      {!dados && <p className="card empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>}
      {dados && !dados.vinculado && (
        <p className="card empty">Seu usuário ainda não está ligado a um membro. Peça ao pastor para cadastrar você em Membros com o código <b>{dados.cod_membro || "do seu usuário"}</b>.</p>
      )}
      {dados?.vinculado && !linhas.length && <p className="card empty">Você não está em nenhuma escala dos próximos cultos.</p>}

      {linhas.map((l) => {
        if (l.visita) {
          const v = l.visita;
          const { dia, mes } = diaMes(v.data);
          const [st, cls] = v.status === "sem" ? [`Responda até ${brDate(v.responder_ate).slice(0, 5)}`, VST.sem[1]] : VST[v.status];
          return (
            <div key={l.chave} className="card me-card">
              <div className="me-h">
                <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
                <div>
                  <p className="bd-n" style={{ fontSize: 16 }}>Visita à {v.destino}</p>
                  <p className="list-n">{semana(v.data)}, {brDate(v.data).slice(0, 5)} · {horaCurta(v.hora)} · {v.ocasiao}</p>
                  <p className="list-n">{TRANSP[v.transporte]}{v.saida ? ` · ${v.saida}` : ""}</p>
                </div>
              </div>
              {v.refazer
                ? <p className="me-aviso"><CalendarDays className="i" aria-hidden="true" />A data mudou para {semana(v.data).toLowerCase()}, {brDate(v.data).slice(0, 5)}, às {horaCurta(v.hora)}. Responda de novo.</p>
                : <p className={`me-sit${v.situacao === "ok" ? " ok" : ""}`}>{SIT[v.situacao]}</p>}
              <div className="me-f">
                <span>Visita do departamento <b>{v.dep_nome}</b></span>
                <span className={cls}>{st}</span>
              </div>
              {v.status === "sem" ? (
                <div className="me-a">
                  <button type="button" className="btn" disabled={ocupado} onClick={() => responderVisita(v, "nao")}>Não vou</button>
                  <button type="button" className="btn pri" disabled={ocupado} onClick={() => responderVisita(v, "vai")}>Vou</button>
                </div>
              ) : (
                <button type="button" className="btn ghost" style={{ alignSelf: "flex-start", paddingLeft: 0 }} disabled={ocupado}
                  onClick={() => responderVisita(v, v.status === "vai" ? "nao" : "vai")}>{v.status === "vai" ? "Não vou mais" : "Mudei de ideia, vou"}</button>
              )}
            </div>
          );
        }
        const e = l.culto!;
        const { dia, mes } = diaMes(e.data);
        return (
          <div key={l.chave} className="card me-card">
            <div className="me-h">
              <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
              <div>
                <p className="bd-n" style={{ fontSize: 16 }}>{e.titulo}</p>
                <p className="list-n">{semana(e.data)}, {brDate(e.data).slice(0, 5)} · {horaCurta(e.hora)}</p>
              </div>
            </div>
            <div className="me-f">
              <span>Você serve {naFuncao(e.funcao).slice(0, 2)} <b>{e.funcao}</b></span>
              <span className={ST[e.status][1]}>{ST[e.status][0]}</span>
            </div>
            {e.status === "troca" && e.motivo && <p className="list-n">Seu motivo: “{e.motivo}”</p>}
            {e.status === "pend" && (
              <div className="me-a">
                <button type="button" className="btn" disabled={ocupado} onClick={() => { setMotivo(""); setTroca(e); }}>Pedir troca</button>
                <button type="button" className="btn pri" disabled={ocupado} onClick={() => responder(e, "ok")}>Confirmar</button>
              </div>
            )}
            {e.status === "ok" && (
              <button type="button" className="btn ghost" style={{ alignSelf: "flex-start", paddingLeft: 0 }} disabled={ocupado} onClick={() => { setMotivo(""); setTroca(e); }}>Não vou poder ir</button>
            )}
          </div>
        );
      })}
    </MobileShell>
  );
}
