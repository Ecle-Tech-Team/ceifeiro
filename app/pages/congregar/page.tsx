"use client";

import React, { useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { ArrowRight, Building2, Bus, CalendarDays, CircleUserRound, Clock, Info, Lock, MessageCircle, Plus, TextQuote, UserPlus, Users, X } from "lucide-react";

import { diaMes, horaCurta, iniciais, semana } from "@/app/components/escalas/datas";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { hojeIso } from "@/app/components/lgpd/consentimento";
import { ConfirmDialog, EditRow, Modal, ViewRow } from "@/app/components/ui/Modal";
import { apiMessage, PageShell } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import { displayPhone } from "@/app/utils/phone";
import api from "@/app/api/api";
import { ajuste, mudar, noToque, useDados } from "@/app/api/dados";
import { statusDe } from "@/app/api/fila";
import { rotas } from "@/app/api/rotas";
import { useMembros } from "@/app/components/shared/useMembros";

import "react-toastify/dist/ReactToastify.css";

// Visitas entre igrejas da rede: um departamento visita uma congregação ou recebe a visita dela
// (canvas: Escalas, aba Congregar). A igreja que recebe aceita ou sugere outra data.

type St = "aguarda" | "ok" | "sugerida" | "cancelada";
type Transp = "carro" | "van" | "onibus";
type Part = { id_part: number; id_membro: number; nome: string; celular: string | null; status: "sem" | "vai" | "nao"; lider: boolean; adicionado: boolean; refazer: boolean };
type Visita = {
  id_visita: number; dir: "vai" | "vem"; outra: string; id_departamento: number | null; dep_nome: string; data: string; hora: string; ocasiao: string;
  lider: string | null; transporte: Transp; saida: string | null; status: St; sug_data: string | null; sug_hora: string | null;
  mensagem: string | null; mensagem_de: "origem" | "destino" | null; endereco: string; vao: number; nao: number; sem: number; participantes?: Part[];
};
type Painel = { igreja: string; rede: { id_igreja: number; nome: string }[]; departamentos: { id_departamento: number; nome: string }[]; visitas: Visita[] };
type Nova = { id_departamento: string; id_destino: string; data: string; hora: string; ocasiao: string; id_lider: string; transporte: Transp; saida: string; pedir: boolean; perguntar: boolean };
type Filtro = "todas" | "vai" | "vem";

const TRANSP: Record<Transp, string> = { carro: "Carro próprio", van: "Van da igreja", onibus: "Ônibus fretado" };
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const PST: Record<Part["status"], [string, string]> = { vai: ["Vai", "tag tag-ok"], nao: ["Não vai", "tag tag-off"], sem: ["Sem resposta", "tag tag-and"] };
const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const primeiroNome = (nome: string) => nome.split(/\s+/)[0];
const ddmm = (iso: string) => brDate(iso).slice(0, 5);
const dataLonga = (v: { data: string; hora: string }) => `${semana(v.data)}, ${brDate(v.data)} · ${horaCurta(v.hora)}`;
const rota = (v: Visita) => (v.dir === "vai" ? `${v.dep_nome} → ${v.outra}` : `${v.dep_nome} de ${v.outra} → nossa igreja`);
const pedido = (v: Visita) => v.dir === "vem" && v.status === "aguarda";

function situacao(v: Visita): [string, string] {
  if (v.dir === "vai") return ({ aguarda: ["Aguardando a congregação", "tag tag-and"], ok: ["Confirmada pela congregação", "tag tag-ok"], sugerida: ["Nova data sugerida", "tag tag-off"], cancelada: ["Cancelada", "tag tag-off"] } as const)[v.status] as [string, string];
  return ({ aguarda: ["Aguardando sua resposta", "tag tag-and"], ok: ["Você aceitou", "tag tag-ok"], sugerida: ["Você sugeriu outra data", "tag tag-off"], cancelada: ["Cancelada pela igreja", "tag tag-off"] } as const)[v.status] as [string, string];
}

// Situação da visita depois de cada resposta (os outros campos vêm na releitura).
const DEPOIS: Record<string, St> = { aceitar: "ok", "aceitar-sugestao": "ok", sugerir: "sugerida", remarcar: "aguarda", cancelar: "cancelada" };

const novaVazia = (): Nova => ({ id_departamento: "", id_destino: "", data: "", hora: "19:00", ocasiao: "", id_lider: "", transporte: "van", saida: "", pedir: true, perguntar: true });

const lembrete = (v: Visita, p: Part) =>
  `Olá, ${primeiroNome(p.nome)}! Lembrete da visita do departamento ${v.dep_nome} à ${v.outra}: ${semana(v.data).toLowerCase()}, ${ddmm(v.data)}, às ${horaCurta(v.hora)} (${v.ocasiao}). Transporte: ${TRANSP[v.transporte]}${v.saida ? `, ${v.saida}` : ""}. Pode confirmar se você vai? Deus abençoe!`;

export default function Congregar() {
  const { dados: painel, erro: falha } = useDados<Painel>(rotas.visitas);
  const semAcesso = statusDe(falha) === 403;
  const erro = falha && !painel ? apiMessage(falha, "Não foi possível carregar as visitas.") : "";
  const { membros } = useMembros();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [sel, setSel] = useState<number | null>(null);
  const [nova, setNova] = useState<Nova | null>(null);
  const [data, setData] = useState<{ id: number; modo: "sugerir" | "remarcar"; data: string; hora: string; mensagem: string } | null>(null);
  const [avisar, setAvisar] = useState<number | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [novaPessoa, setNovaPessoa] = useState("");
  const hoje = hojeIso();

  const visitas = useMemo(() => painel?.visitas ?? [], [painel]);
  const pedidos = visitas.filter(pedido);
  const agendadas = visitas.filter((v) => !pedido(v) && v.status !== "cancelada");
  const lista = visitas.filter((v) => !pedido(v) && (filtro === "todas" || v.dir === filtro));
  const vd = visitas.find((v) => v.id_visita === sel) ?? null;
  const vAvisar = visitas.find((v) => v.id_visita === avisar) ?? null;
  const vData = data ? visitas.find((v) => v.id_visita === data.id) ?? null : null;
  const ultima = agendadas.at(-1);

  // Rodízio: este mês e os dois seguintes, uma linha por departamento.
  const meses = [0, 1, 2].map((n) => { const [a, m] = hoje.split("-").map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); });

  async function acao(fn: () => Promise<void>, erroMsg: string) {
    setOcupado(true);
    try { await fn(); } catch (e) { toast.error(apiMessage(e, erroMsg), toastConfig); } finally { setOcupado(false); }
  }
  const responder = (v: Visita, qual: string, corpo: object | undefined, msg: string) => acao(async () => {
    await api.put(`/visita/${v.id_visita}/${qual}`, corpo ?? {});
    mudar<Painel>(rotas.visitas, (d) => ({ ...d, visitas: d.visitas.map((x) => (x.id_visita === v.id_visita ? { ...x, status: DEPOIS[qual] } : x)) }));
    toast.success(msg, toastConfig);
  }, "Não foi possível atualizar a visita.");

  const aceitar = (v: Visita) => responder(v, "aceitar", undefined, `Visita aceita. ${v.outra} vê a confirmação no sistema.`).then(() => setSel(null));
  const aceitarSugestao = (v: Visita) => responder(v, "aceitar-sugestao", undefined, `Nova data confirmada: ${v.sug_data ? ddmm(v.sug_data) : ""}`).then(() => setSel(null));
  const confirmarCancelar = () => vd && responder(vd, "cancelar", undefined, `Visita cancelada. ${vd.outra} vê o cancelamento no sistema.`).then(() => { setCancelar(false); setSel(null); });
  const enviarData = () => data && vData && responder(vData, data.modo, { data: data.data, hora: data.hora, mensagem: data.mensagem },
    data.modo === "sugerir" ? `Sugestão enviada à ${vData.outra}` : `Visita remarcada. ${vData.outra} precisa confirmar.`).then(() => { setData(null); setSel(null); });

  const agendar = () => nova && acao(async () => {
    await api.post("/visita", {
      id_departamento: Number(nova.id_departamento), id_destino: Number(nova.id_destino), data: nova.data, hora: nova.hora, ocasiao: nova.ocasiao,
      id_lider: Number(nova.id_lider), transporte: nova.transporte, saida: nova.saida, pedir_confirmacao: nova.pedir, perguntar_app: nova.perguntar,
    });
    setNova(null);
    toast.success(nova.pedir ? "Visita agendada. O pastor da congregação vai confirmar." : "Visita agendada", toastConfig);
  }, "Não foi possível agendar a visita.");

  const novaIncompleta = !nova || !nova.id_departamento || !nova.id_destino || !nova.data || nova.data < hoje || !nova.hora || nova.ocasiao.trim().length < 2 || !nova.id_lider;
  const abrirData = (v: Visita, modo: "sugerir" | "remarcar") => setData({ id: v.id_visita, modo, data: v.sug_data ?? v.data, hora: v.sug_hora ?? v.hora, mensagem: "" });

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Congregar" }];
  const subtitle = "Quando um departamento visita outra igreja, ou recebe a visita de uma congregação.";

  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Congregar">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores agendam e respondem visitas entre igrejas.</p></div>
      </PageShell>
    );
  }

  const semRede = painel && !painel.rede.length;
  const setN = (k: keyof Nova) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setNova((n) => n && { ...n, [k]: e.target.value });
  const quemVai = (v: Visita) => (v.participantes ?? []).filter((p) => p.status !== "nao");
  const resumoPart = (v: Visita) => [v.vao === 1 ? "1 vai" : `${v.vao} vão`, v.nao ? `${v.nao} não ${v.nao === 1 ? "vai" : "vão"}` : "", v.sem ? `${v.sem} sem resposta` : ""].filter(Boolean).join(" · ");

  // Presença marcada à mão pelo pastor (para quem não tem o app), pessoas postas na lista e tiradas dela.
  const comPessoas = (v: Visita, fn: (l: Part[]) => Part[]) => ajuste<Painel>(rotas.visitas, (d) => ({
    ...d,
    visitas: d.visitas.map((x) => {
      if (x.id_visita !== v.id_visita) return x;
      const participantes = fn(x.participantes ?? []);
      const n = (st: Part["status"]) => participantes.filter((p) => p.status === st).length;
      return { ...x, participantes, vao: n("vai"), nao: n("nao"), sem: n("sem") };
    }),
  }));
  const marcarPresenca = (v: Visita, p: Part, status: Part["status"]) => noToque({
    enviar: () => api.put(`/visita/${v.id_visita}/participante/${p.id_part}`, { status }),
    ajustes: [comPessoas(v, (l) => l.map((x) => (x.id_part === p.id_part ? { ...x, status, refazer: false } : x)))],
    falhou: (e) => toast.error(apiMessage(e, "Não foi possível marcar a presença."), toastConfig),
  });
  const porNaLista = (v: Visita) => acao(async () => {
    await api.post(`/visita/${v.id_visita}/participante`, { id_membro: Number(novaPessoa) });
    const nome = membros.find((m) => m.id_membro === Number(novaPessoa))?.nome ?? "A pessoa";
    setNovaPessoa("");
    toast.success(`${primeiroNome(nome)} entrou na lista de quem vai`, toastConfig);
  }, "Não foi possível pôr a pessoa na lista.");
  const tirarDaLista = (v: Visita, p: Part) => noToque({
    exclusao: true,
    enviar: () => api.delete(`/visita/${v.id_visita}/participante/${p.id_part}`),
    ajustes: [comPessoas(v, (l) => l.filter((x) => x.id_part !== p.id_part))],
    falhou: (e) => toast.error(apiMessage(e, "Não foi possível tirar a pessoa da lista."), toastConfig),
  });
  const subPart = (p: Part) => (p.lider ? "Líder da visita" : p.refazer ? "A data mudou: perguntado de novo" : p.adicionado ? "Posto na lista à mão" : "");

  return (
    <PageShell
      crumbs={crumbs}
      title="Congregar"
      subtitle={subtitle}
      titleAside={<button type="button" className="btn-add" disabled={!painel || !!semRede} onClick={() => setNova(novaVazia())}><Plus className="i s20" aria-hidden="true" />Nova visita</button>}
      after={(
        <>
          <Modal open={!!vd && !data} onClose={() => { setSel(null); setNovaPessoa(""); }} size="lg" title={vd ? rota(vd) : ""} subtitle={vd ? dataLonga(vd) : ""}>
            {vd && (
              <>
                <div className="mx-b">
                  <span className={situacao(vd)[1]} style={{ alignSelf: "flex-start" }}>{situacao(vd)[0]}</span>
                  {vd.status === "sugerida" && vd.sug_data && vd.sug_hora && (
                    <p className="mx-note"><CalendarDays className="i s20" aria-hidden="true" />
                      {vd.dir === "vai" ? `${vd.outra} sugeriu` : "Você sugeriu"} {semana(vd.sug_data).toLowerCase()}, {ddmm(vd.sug_data)}, às {horaCurta(vd.sug_hora)}.{vd.mensagem ? ` “${vd.mensagem}”` : ""}
                    </p>
                  )}
                  {vd.dir === "vem" && vd.mensagem_de === "origem" && vd.mensagem && <p className="mx-note"><MessageCircle className="i s20" aria-hidden="true" />Recado de {vd.outra}: “{vd.mensagem}”</p>}
                  <div className="vw cols">
                    <ViewRow icon={CalendarDays} label="Ocasião">{vd.ocasiao}</ViewRow>
                    <ViewRow icon={CircleUserRound} label="Líder da visita">{vd.lider ?? "—"}</ViewRow>
                    <ViewRow icon={Bus} label="Transporte">{vd.dir === "vai" ? `${TRANSP[vd.transporte]}${vd.saida ? ` · ${vd.saida}` : ""}` : "Por conta da igreja visitante"}</ViewRow>
                    <ViewRow icon={Building2} label="Endereço">{vd.dir === "vai" ? vd.endereco || "—" : "Nossa igreja"}</ViewRow>
                  </div>
                  {vd.dir === "vem" && <p className="mx-note"><Info className="i s20" aria-hidden="true" />{vd.vao === 1 ? "1 pessoa de lá confirmou até agora que vem." : `${vd.vao} pessoas de lá confirmaram até agora que vêm.`}</p>}
                  {vd.dir === "vai" && (
                    <div>
                      <div className="sec-row" style={{ marginBottom: 4 }}><p className="ed-l">Quem vai</p><span className="list-n">{resumoPart(vd)}</span></div>
                      <div className="vw" style={{ padding: "0 16px" }}>
                        {!(vd.participantes ?? []).length && <p className="list-n" style={{ padding: "12px 0" }}>Ninguém na lista ainda.</p>}
                        {(vd.participantes ?? []).map((p) => (
                          <div key={p.id_part} className="part">
                            <div className="mb">
                              <span className="av" aria-hidden="true">{iniciais(p.nome)}</span>
                              <div><p className="mb-n"><span className="mb-t" style={{ color: "#0f172a", fontWeight: 800 }}>{p.nome}</span></p>{subPart(p) && <p className="mb-c">{subPart(p)}</p>}</div>
                            </div>
                            <div className="part-a">
                              <select className={`pres pres-${p.status}`} aria-label={`Presença de ${p.nome}`} value={p.status} onChange={(e) => marcarPresenca(vd, p, e.target.value as Part["status"])}>
                                <option value="vai">Vai</option><option value="nao">Não vai</option><option value="sem">Sem resposta</option>
                              </select>
                              {p.adicionado && !p.lider && <button type="button" className="mx-x" aria-label={`Tirar ${p.nome} da lista`} onClick={() => tirarDaLista(vd, p)}><X className="i" aria-hidden="true" /></button>}
                            </div>
                          </div>
                        ))}
                      </div>
                      {vd.status !== "cancelada" && (
                        <div className="part-add">
                          <select className="ed-in" aria-label="Pôr alguém na lista" value={novaPessoa} onChange={(e) => setNovaPessoa(e.target.value)}>
                            <option value="">Pôr mais alguém na lista…</option>
                            {membros.filter((m) => !(vd.participantes ?? []).some((p) => p.id_membro === m.id_membro)).map((m) => <option key={m.id_membro} value={m.id_membro}>{m.nome}</option>)}
                          </select>
                          <button type="button" className="btn" disabled={!novaPessoa || ocupado} onClick={() => porNaLista(vd)}><UserPlus className="i s18" aria-hidden="true" />Pôr na lista</button>
                        </div>
                      )}
                      <p className="list-n" style={{ marginTop: 8 }}>Quem não tem o app: marque aqui o que a pessoa respondeu.</p>
                    </div>
                  )}
                </div>
                {vd.dir === "vem" && vd.status === "aguarda" && (
                  <div className="mx-f"><button type="button" className="btn" disabled={ocupado} onClick={() => abrirData(vd, "sugerir")}>Sugerir outra data</button><button type="button" className="btn ok" disabled={ocupado} onClick={() => aceitar(vd)}>Aceitar visita</button></div>
                )}
                {vd.dir === "vem" && vd.status !== "aguarda" && <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setSel(null)}>Fechar</button></div>}
                {vd.dir === "vai" && (
                  <div className="mx-f split">
                    <button type="button" className="btn dng-g" disabled={ocupado} onClick={() => setCancelar(true)}>Cancelar visita</button>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      <button type="button" className="btn" disabled={ocupado} onClick={() => abrirData(vd, "remarcar")}>Remarcar</button>
                      {vd.status === "sugerida"
                        ? <button type="button" className="btn ok" disabled={ocupado} onClick={() => aceitarSugestao(vd)}>Aceitar nova data</button>
                        : <button type="button" className="btn pri" disabled={!quemVai(vd).length} onClick={() => setAvisar(vd.id_visita)}><MessageCircle className="i s18" aria-hidden="true" />Avisar quem vai</button>}
                    </div>
                  </div>
                )}
              </>
            )}
          </Modal>

          <ConfirmDialog open={cancelar && !!vd} onCancel={() => setCancelar(false)} onConfirm={confirmarCancelar} busy={ocupado}
            title="Cancelar visita?" confirmLabel="Cancelar visita"
            message={vd ? <>A visita do {vd.dep_nome} à <b>{vd.outra}</b> em {ddmm(vd.data)} será cancelada. A igreja de lá vê o cancelamento no sistema.</> : ""} />

          <Modal open={!!data && !!vData} onClose={() => setData(null)} title={data?.modo === "remarcar" ? "Remarcar visita" : "Sugerir outra data"}
            subtitle={vData ? `${rota(vData)} · ${ddmm(vData.data)}` : ""}>
            {data && vData && (
              <>
                <div className="mx-b">
                  <div className="vw">
                    <EditRow icon={CalendarDays} label="Nova data" htmlFor="vs-dt">
                      <div className="ed-dt">
                        <input id="vs-dt" className="ed-in" type="date" min={hoje} value={data.data} onChange={(e) => setData({ ...data, data: e.target.value })} />
                        <input className="ed-in" type="time" aria-label="Horário" value={data.hora} onChange={(e) => setData({ ...data, hora: e.target.value })} />
                      </div>
                    </EditRow>
                    <EditRow icon={MessageCircle} label="Mensagem" htmlFor="vs-m">
                      <textarea id="vs-m" className="ed-in" maxLength={300} placeholder={data.modo === "sugerir" ? "Ex.: nessa data teremos o culto de encerramento. Podemos receber vocês em janeiro?" : "Opcional. Ex.: mudamos por causa do congresso."} value={data.mensagem} onChange={(e) => setData({ ...data, mensagem: e.target.value })} />
                    </EditRow>
                  </div>
                  <p className="mx-note"><Info className="i s20" aria-hidden="true" />{data.modo === "sugerir" ? `${vData.outra} recebe a sugestão e confirma pelo sistema.` : `${vData.outra} precisa confirmar a nova data.`}</p>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setData(null)}>Cancelar</button>
                  <button type="button" className="btn pri" disabled={ocupado || !data.data || data.data < hoje || !data.hora} onClick={enviarData}>{data.modo === "sugerir" ? "Enviar sugestão" : "Remarcar"}</button>
                </div>
              </>
            )}
          </Modal>

          <Modal open={!!nova} onClose={() => setNova(null)} title="Nova visita" subtitle="Um departamento da sua igreja visita uma congregação.">
            {nova && painel && (
              <>
                <div className="mx-b">
                  <div className="vw">
                    <EditRow icon={Users} label="Departamento" htmlFor="vn-dep">
                      <select id="vn-dep" className="ed-in" value={nova.id_departamento} onChange={setN("id_departamento")}>
                        <option value="">{painel.departamentos.length ? "Escolher…" : "Nenhum departamento cadastrado"}</option>
                        {painel.departamentos.map((d) => <option key={d.id_departamento} value={d.id_departamento}>{d.nome}</option>)}
                      </select>
                    </EditRow>
                    <EditRow icon={Building2} label="Visitar" htmlFor="vn-ig">
                      <select id="vn-ig" className="ed-in" value={nova.id_destino} onChange={setN("id_destino")}>
                        <option value="">Escolher congregação…</option>
                        {painel.rede.map((r) => <option key={r.id_igreja} value={r.id_igreja}>{r.nome}</option>)}
                      </select>
                    </EditRow>
                    <EditRow icon={CalendarDays} label="Data e hora" htmlFor="vn-dt">
                      <div className="ed-dt">
                        <input id="vn-dt" className="ed-in" type="date" min={hoje} value={nova.data} onChange={setN("data")} />
                        <input className="ed-in" type="time" aria-label="Horário" value={nova.hora} onChange={setN("hora")} />
                      </div>
                    </EditRow>
                    <EditRow icon={TextQuote} label="Ocasião" htmlFor="vn-oc">
                      <input id="vn-oc" className="ed-in" maxLength={100} placeholder="Ex.: Culto de jovens" value={nova.ocasiao} onChange={setN("ocasiao")} />
                    </EditRow>
                    <EditRow icon={CircleUserRound} label="Líder" htmlFor="vn-ld">
                      <select id="vn-ld" className="ed-in" value={nova.id_lider} onChange={setN("id_lider")}>
                        <option value="">{membros.length ? "Escolher…" : "Nenhum membro cadastrado"}</option>
                        {membros.map((m) => <option key={m.id_membro} value={m.id_membro}>{m.nome}</option>)}
                      </select>
                    </EditRow>
                    <EditRow icon={Clock} label="Saída" htmlFor="vn-sd">
                      <input id="vn-sd" className="ed-in" maxLength={150} placeholder="Opcional. Ex.: da Sede às 18h30" value={nova.saida} onChange={setN("saida")} />
                    </EditRow>
                  </div>
                  <div>
                    <p className="ed-l" style={{ marginBottom: 10 }}>Transporte</p>
                    <div className="chips" role="radiogroup" aria-label="Transporte">
                      {(Object.keys(TRANSP) as Transp[]).map((t) => <label key={t}><input type="radio" name="vn-tr" value={t} checked={nova.transporte === t} onChange={() => setNova({ ...nova, transporte: t })} />{TRANSP[t]}</label>)}
                    </div>
                  </div>
                  <div className="chks">
                    <label className="chk"><input type="checkbox" checked={nova.pedir} onChange={(e) => setNova({ ...nova, pedir: e.target.checked })} />Pedir confirmação ao pastor da congregação</label>
                    <label className="chk"><input type="checkbox" checked={nova.perguntar} onChange={(e) => setNova({ ...nova, perguntar: e.target.checked })} />Perguntar no app quem do departamento vai</label>
                  </div>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setNova(null)}>Cancelar</button>
                  <button type="button" className="btn pri" disabled={novaIncompleta || ocupado} onClick={agendar}>{ocupado ? "Agendando..." : "Agendar visita"}</button>
                </div>
              </>
            )}
          </Modal>

          <Modal open={!!vAvisar} onClose={() => setAvisar(null)} title="Avisar quem vai" subtitle={vAvisar ? `${rota(vAvisar)} · ${ddmm(vAvisar.data)}` : ""}>
            {vAvisar && (
              <>
                <div className="mx-b">
                  <p className="mx-note"><MessageCircle className="i s20" aria-hidden="true" />O WhatsApp abre uma conversa por vez, com a mensagem pronta. Confira o número antes de enviar.</p>
                  <div className="vw" style={{ padding: "0 16px" }}>
                    {quemVai(vAvisar).map((p) => (
                      <div key={p.id_part} className="part">
                        <div className="mb"><span className="av" aria-hidden="true">{iniciais(p.nome)}</span><div><p className="mb-n"><span className="mb-t" style={{ color: "#0f172a", fontWeight: 800 }}>{p.nome}</span></p><p className="mb-c">{PST[p.status][0]} · {displayPhone(p.celular) || "sem celular"}</p></div></div>
                        {whatsapp(p.celular)
                          ? <a className="btn" href={`https://wa.me/${whatsapp(p.celular)}?text=${encodeURIComponent(lembrete(vAvisar, p))}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
                          : <span className="tag tag-off">Sem celular</span>}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setAvisar(null)}>Fechar</button></div>
              </>
            )}
          </Modal>
          <ToastContainer />
        </>
      )}
    >
      {!painel && <p className="card empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>}
      {semRede && <p className="card empty">Sua igreja ainda não tem congregações ligadas. As visitas acontecem entre a sede e as congregações dela.</p>}

      {painel && !semRede && (
        <>
          <div className="kpis">
            <div className="card kpi"><p className="kpi-l"><CalendarDays className="i" aria-hidden="true" />Próximas visitas</p><p className="kpi-v">{agendadas.length}</p><p className="kpi-s">{ultima ? `até ${MESES[Number(ultima.data.slice(5, 7)) - 1]}` : "nenhuma agendada"}</p></div>
            <div className="card kpi"><p className="kpi-l"><Clock className="i" aria-hidden="true" />Esperando as congregações</p><p className="kpi-v">{agendadas.filter((v) => v.dir === "vai" && v.status === "aguarda").length}</p><p className="kpi-s">confirmação do pastor de lá</p></div>
            <div className="card kpi res"><p className="kpi-l"><MessageCircle className="i" aria-hidden="true" />Esperando sua resposta</p><p className="kpi-v">{pedidos.length}</p><p className="kpi-s">congregações que querem vir</p></div>
          </div>

          {pedidos.map((v) => {
            const { dia, mes } = diaMes(v.data);
            return (
              <div key={v.id_visita} className="card pedido-v">
                <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
                <div>
                  <p className="ed-l">Pedido de visita</p>
                  <p className="rota" style={{ marginTop: 4 }}>{v.dep_nome} de {v.outra} quer visitar a nossa igreja</p>
                  <p className="vis-meta"><span>{dataLonga(v)}</span><span>{v.ocasiao}</span><span>{plural(v.vao, "confirmado", "confirmados")}</span>{v.lider && <span>Líder: {v.lider}</span>}</p>
                  {v.mensagem_de === "origem" && v.mensagem && <p className="vis-sug">Recado: “{v.mensagem}”</p>}
                </div>
                <div className="vis-a"><button type="button" className="btn" disabled={ocupado} onClick={() => abrirData(v, "sugerir")}>Sugerir outra data</button><button type="button" className="btn ok" disabled={ocupado} onClick={() => aceitar(v)}>Aceitar visita</button></div>
              </div>
            );
          })}

          <section className="card" aria-labelledby="rod-t" style={{ padding: "20px 20px 12px" }}>
            <div className="sec-row"><h2 id="rod-t" className="sec-t">Rodízio dos departamentos</h2><span className="list-n">Cada departamento visita uma congregação por mês</span></div>
            {!painel.departamentos.length ? (
              <p className="list-n" style={{ padding: "12px 0" }}>Cadastre os departamentos da igreja para montar o rodízio.</p>
            ) : (
              <div className="rod-w">
                <table className="rod">
                  <thead><tr><th scope="col">Departamento</th>{meses.map((m) => <th key={m} scope="col">{MESES[Number(m.slice(5, 7)) - 1].replace(/^./, (c) => c.toUpperCase())}</th>)}</tr></thead>
                  <tbody>
                    {painel.departamentos.map((d) => (
                      <tr key={d.id_departamento}>
                        <th scope="row">{d.nome}</th>
                        {meses.map((m) => {
                          const v = visitas.find((x) => x.dir === "vai" && x.status !== "cancelada" && x.id_departamento === d.id_departamento && x.data.startsWith(m));
                          return (
                            <td key={m}>
                              {v ? (
                                <button type="button" className={`rod-c${v.status === "ok" ? "" : " pend"}`} onClick={() => setSel(v.id_visita)}>
                                  {v.outra}<small>{ddmm(v.data)} · {v.status === "ok" ? "confirmada" : v.status === "sugerida" ? "nova data sugerida" : "a confirmar"}</small>
                                </button>
                              ) : (
                                <button type="button" className="rod-add" onClick={() => setNova({ ...novaVazia(), id_departamento: String(d.id_departamento) })}><Plus className="i" aria-hidden="true" />Agendar</button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="list-bar">
            <div className="tabs" role="tablist" aria-label="Filtrar visitas">
              {([["todas", "Todas"], ["vai", "Vamos visitar"], ["vem", "Vamos receber"]] as [Filtro, string][]).map(([k, l]) => <button key={k} type="button" role="tab" className={filtro === k ? "on" : ""} aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>)}
            </div>
            <span className="list-n">{plural(lista.filter((v) => v.status !== "cancelada").length, "visita agendada", "visitas agendadas")}</span>
          </div>

          {lista.map((v) => {
            const { dia, mes } = diaMes(v.data);
            const [st, cls] = situacao(v);
            return (
              <div key={v.id_visita} className="card vis">
                <button type="button" className="hit" aria-label={`Ver visita ${rota(v)}`} onClick={() => setSel(v.id_visita)} />
                <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
                <div className="vis-m">
                  <p className="rota"><span className="tag tag-dir">{v.dir === "vai" ? "Vamos" : "Recebemos"}</span>{v.dir === "vai" ? v.dep_nome : `${v.dep_nome} de ${v.outra}`}<ArrowRight className="i" aria-hidden="true" />{v.dir === "vai" ? v.outra : "Nossa igreja"}</p>
                  <p className="vis-meta">
                    <span><CalendarDays className="i" aria-hidden="true" />{v.ocasiao} · {horaCurta(v.hora)}</span>
                    {v.lider && <span><CircleUserRound className="i" aria-hidden="true" />Líder: {v.lider}</span>}
                    <span><Users className="i" aria-hidden="true" />{plural(v.vao, "confirmado", "confirmados")}</span>
                    {v.dir === "vai" && <span><Bus className="i" aria-hidden="true" />{TRANSP[v.transporte]}</span>}
                  </p>
                </div>
                <div className="vis-a"><span className={cls}>{st}</span></div>
              </div>
            );
          })}
          {!lista.length && <p className="card empty">{filtro === "vem" ? "Nenhuma visita para receber." : filtro === "vai" ? "Nenhuma visita agendada. Use “Nova visita” ou o rodízio." : "Nenhuma visita agendada. Use “Nova visita” ou o rodízio."}</p>}
        </>
      )}
    </PageShell>
  );
}
