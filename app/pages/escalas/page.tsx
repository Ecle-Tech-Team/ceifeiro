"use client";

import React, { useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { CalendarDays, Check, Lock, MessageCircle, Plus, Search, Trash2 } from "lucide-react";

import { diaMes, diasEntre, horaCurta, iniciais, naFuncao, semana, somarDias, utc } from "@/app/components/escalas/datas";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { hojeIso } from "@/app/components/lgpd/consentimento";
import { ConfirmDialog, EditRow, Modal } from "@/app/components/ui/Modal";
import { apiMessage, PageShell } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import { displayPhone } from "@/app/utils/phone";
import api from "@/app/api/api";
import { ajuste, mudar, noToque, useDados } from "@/app/api/dados";
import { statusDe } from "@/app/api/fila";
import { rotas } from "@/app/api/rotas";
import { useMembros } from "@/app/components/shared/useMembros";

import "react-toastify/dist/ReactToastify.css";

// Escalas dos cultos: quem serve em cada função (canvas: Escalas, aba Cultos).
// Os ceifeiros confirmam ou pedem troca pelo app; aqui o pastor monta, troca e lembra quem falta.

type Status = "pend" | "ok" | "troca";
type Item = { id_item: number; funcao: string; id_membro: number; nome: string; celular: string | null; status: Status; motivo: string | null };
type Escala = { id_escala: number; titulo: string; data: string; hora: string; itens: Item[] };
type Sub = { id_membro: number; nome: string; nesta: boolean; ocupado: boolean; ultima: string | null };
type Linha = { funcao: string; id_membro: string };
type Form = { titulo: string; data: string; hora: string; itens: Linha[]; repetir: boolean };
type Filtro = "todas" | "rec" | "louvor" | "som" | "ora";

const FUNCOES = ["Recepção", "Portaria", "Louvor", "Som", "Mídia", "Intercessão", "Santa Ceia"];
const GRUPOS: Record<Exclude<Filtro, "todas">, string[]> = { rec: ["Recepção", "Portaria"], louvor: ["Louvor", "Santa Ceia"], som: ["Som", "Mídia"], ora: ["Intercessão"] };
const FILTROS: [Filtro, string][] = [["todas", "Todas"], ["rec", "Recepção e portaria"], ["louvor", "Louvor"], ["som", "Som e mídia"], ["ora", "Intercessão"]];
const CULTOS = ["Culto de domingo", "Culto de oração", "Culto de jovens", "Culto de Santa Ceia", "Escola bíblica", "Culto de ensino"];
const ST: Record<Status, [string, string]> = { ok: ["Confirmado", "tag tag-ok"], pend: ["Aguardando", "tag tag-and"], troca: ["Pediu troca", "tag tag-rec"] };

const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
const primeiroNome = (nome: string) => nome.split(/\s+/)[0];
const proximoDomingo = (hoje: string) => somarDias(hoje, (7 - utc(hoje).getUTCDay()) % 7);
const novoForm = (hoje: string): Form => ({
  titulo: "Culto de domingo", data: proximoDomingo(hoje), hora: "19:00", repetir: false,
  itens: [{ funcao: "Recepção", id_membro: "" }, { funcao: "Portaria", id_membro: "" }, { funcao: "Louvor", id_membro: "" }, { funcao: "Som", id_membro: "" }],
});
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// "livre nesse dia · serviu há 3 semanas", como no canvas.
function infoSub(s: Sub, hoje: string) {
  if (s.nesta) return "já está na escala desse culto";
  const partes = [s.ocupado ? "escalado em outro culto nesse dia" : "livre nesse dia"];
  if (!s.ultima) partes.push("ainda não serviu");
  else if (s.ultima >= hoje) partes.push(`escalado em ${brDate(s.ultima).slice(0, 5)}`);
  else {
    const d = diasEntre(s.ultima, hoje);
    partes.push(d < 7 ? `serviu há ${plural(d, "dia", "dias")}` : `serviu há ${plural(Math.floor(d / 7), "semana", "semanas")}`);
  }
  return partes.join(" · ");
}

const lembrete = (e: Escala, i: Item) =>
  `Olá, ${primeiroNome(i.nome)}! Você está na escala do ${e.titulo}, ${brDate(e.data).slice(0, 5)}, às ${horaCurta(e.hora)}, servindo ${naFuncao(i.funcao)}. Pode confirmar se vai estar lá? Deus abençoe!`;

export default function Escalas() {
  const { dados: escalas, erro: falha } = useDados<Escala[]>(rotas.escalas);
  const semAcesso = statusDe(falha) === 403;
  const erro = falha && !escalas ? apiMessage(falha, "Não foi possível carregar as escalas.") : "";
  const { membros } = useMembros();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [troca, setTroca] = useState<number | null>(null);
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [subSel, setSubSel] = useState<number | null>(null);
  const [subBusca, setSubBusca] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmarRemover, setConfirmarRemover] = useState(false);
  const [nova, setNova] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [lembrar, setLembrar] = useState<number | null>(null);
  const hoje = hojeIso();

  const todas = useMemo(() => escalas ?? [], [escalas]);
  const contar = (st: Status) => todas.reduce((n, e) => n + e.itens.filter((i) => i.status === st).length, 0);
  const nPend = contar("pend"), nTroca = contar("troca");
  const visiveis = todas
    .map((e) => ({ ...e, linhas: e.itens.filter((i) => filtro === "todas" || GRUPOS[filtro].includes(i.funcao)) }))
    .filter((e) => e.linhas.length > 0);

  const sel = useMemo(() => {
    for (const e of todas) { const i = e.itens.find((x) => x.id_item === troca); if (i) return { e, i }; }
    return null;
  }, [todas, troca]);
  const escLembrar = todas.find((e) => e.id_escala === lembrar) ?? null;

  async function abrirTroca(id_item: number) {
    setTroca(id_item); setSubs(null); setSubSel(null); setSubBusca("");
    try {
      const { data } = await api.get<Sub[]>(`/escala/item/${id_item}/substitutos`);
      setSubs(data);
      const livre = data.find((s) => !s.nesta && !s.ocupado);
      setSubSel(livre?.id_membro ?? null);
    } catch (e) {
      setSubs([]);
      toast.error(apiMessage(e, "Não foi possível carregar quem pode substituir."), toastConfig);
    }
  }

  // Busca: até 6 sugestões; com termo, procura em todos os membros.
  const termo = subBusca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const subsVisiveis = (subs ?? []).filter((s) => !termo || s.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(termo)).slice(0, 6);
  // Só vale quem está na lista visível: com a busca, o botão nunca escala alguém escondido.
  const escolhido = subsVisiveis.find((s) => s.id_membro === subSel) ?? null;

  async function acao(fn: () => Promise<void>, erroMsg: string) {
    setOcupado(true);
    try { await fn(); } catch (e) { toast.error(apiMessage(e, erroMsg), toastConfig); } finally { setOcupado(false); }
  }

  const comItem = (id: number, novo: Partial<Item>) => (l: Escala[]) => l.map((e) => ({ ...e, itens: e.itens.map((i) => (i.id_item === id ? { ...i, ...novo } : i)) }));

  const trocar = () => sel && escolhido && acao(async () => {
    await api.put(`/escala/item/${sel.i.id_item}`, { id_membro: escolhido.id_membro });
    mudar(rotas.escalas, comItem(sel.i.id_item, { id_membro: escolhido.id_membro, nome: escolhido.nome, celular: null, status: "pend", motivo: null }));
    setTroca(null);
    toast.success(`${primeiroNome(escolhido.nome)} foi escalado. Agora é só confirmar.`, toastConfig);
  }, "Não foi possível trocar a pessoa.");

  // Marca na hora; se o servidor recusar, volta ao que era.
  const confirmar = () => {
    if (!sel) return;
    const { id_item, nome } = sel.i;
    noToque({
      enviar: () => api.put(`/escala/item/${id_item}/confirmar`),
      ajustes: [ajuste(rotas.escalas, comItem(id_item, { status: "ok", motivo: null }))],
      ok: () => toast.success(`Presença de ${primeiroNome(nome)} confirmada`, toastConfig),
      falhou: (e) => toast.error(apiMessage(e, "Não foi possível confirmar."), toastConfig),
    });
    setTroca(null);
  };

  const remover = () => sel && acao(async () => {
    const { data } = await api.delete<{ escala_removida: boolean }>(`/escala/item/${sel.i.id_item}`);
    mudar<Escala[]>(rotas.escalas, (l) => l.map((e) => ({ ...e, itens: e.itens.filter((i) => i.id_item !== sel.i.id_item) })).filter((e) => e.itens.length));
    setConfirmarRemover(false); setTroca(null);
    toast.success(data.escala_removida ? "Escala removida: não sobrou ninguém nela" : "Removido da escala", toastConfig);
  }, "Não foi possível tirar da escala.");

  // Avisos na hora de montar: mesma pessoa em duas funções ou em outro culto no mesmo dia.
  function avisoLinha(l: Linha, idx: number) {
    if (!form || !l.id_membro) return "";
    const id = Number(l.id_membro);
    const outra = form.itens.find((x, j) => j !== idx && Number(x.id_membro) === id);
    if (outra) return `Também está em ${outra.funcao} nesse culto.`;
    const mesmoDia = todas.find((e) => e.data === form.data && e.itens.some((i) => i.id_membro === id && i.status !== "troca"));
    if (mesmoDia) return `Já está no ${mesmoDia.titulo} às ${horaCurta(mesmoDia.hora)} nesse dia.`;
    return "";
  }
  const duplicada = form ? form.itens.some((l, i) => l.id_membro && form.itens.some((x, j) => j !== i && x.funcao === l.funcao && x.id_membro === l.id_membro)) : false;
  const incompleta = !form || form.titulo.trim().length < 2 || !form.data || form.data < hoje || !form.hora || !form.itens.length || form.itens.some((l) => !l.id_membro) || duplicada;

  const publicar = () => form && acao(async () => {
    const { data } = await api.post<{ criadas: { id_escala: number }[] }>("/escala", {
      titulo: form.titulo, data: form.data, hora: form.hora, repetir: form.repetir ? 3 : 0,
      itens: form.itens.map((l) => ({ funcao: l.funcao, id_membro: Number(l.id_membro) })),
    });
    setNova(false);
    toast.success(data.criadas.length > 1 ? `${data.criadas.length} escalas publicadas` : "Escala publicada", toastConfig);
  }, "Não foi possível publicar a escala.");

  const setLinha = (idx: number, k: keyof Linha) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setForm((f) => f && { ...f, itens: f.itens.map((l, j) => (j === idx ? { ...l, [k]: e.target.value } : l)) });

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Escalas" }];

  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Escalas">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores montam as escalas. Os ceifeiros veem as deles no app.</p></div>
      </PageShell>
    );
  }

  const resumo = [nTroca ? plural(nTroca, "pedido de troca", "pedidos de troca") : "", `${nPend} aguardando confirmação`].filter(Boolean).join(" · ");
  const tituloTroca = sel?.i.status === "troca" ? "Pedido de troca" : "Trocar pessoa";

  return (
    <PageShell
      crumbs={crumbs}
      title="Escalas"
      subtitle="Quem serve em cada culto. Os ceifeiros confirmam ou pedem troca pelo app."
      titleAside={<button type="button" className="btn-add" disabled={!escalas} onClick={() => { setForm(novoForm(hoje)); setNova(true); }}><Plus className="i s20" aria-hidden="true" />Nova escala</button>}
      after={(
        <>
          <Modal open={!!sel} onClose={() => setTroca(null)} title={tituloTroca}
            subtitle={sel ? `${sel.i.funcao} · ${sel.e.titulo}, ${semana(sel.e.data).toLowerCase()} ${brDate(sel.e.data).slice(0, 5)}` : ""}>
            {sel && (
              <>
                <div className="mx-b">
                  <div className="pf"><span className="av" aria-hidden="true">{iniciais(sel.i.nome)}</span><div><h3 className="xc-tit">{sel.i.nome}</h3><span className={ST[sel.i.status][1]}>{ST[sel.i.status][0]}</span></div></div>
                  {sel.i.status !== "ok" && <button type="button" className="btn ghost pf-acao" disabled={ocupado} onClick={confirmar}><Check className="i s18" aria-hidden="true" />{primeiroNome(sel.i.nome)} confirmou por fora? Marcar confirmado</button>}
                  {sel.i.motivo && <p className="mx-note"><MessageCircle className="i s20" aria-hidden="true" />“{sel.i.motivo}”</p>}
                  <fieldset className="vw" style={{ margin: 0, padding: "4px 16px 8px" }}>
                    <legend className="ed-l" style={{ padding: "0 6px" }}>Quem pode substituir</legend>
                    {(subs?.length ?? 0) > 6 && (
                      <div className="search sub-busca"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Buscar membro..." aria-label="Buscar membro para substituir" value={subBusca} onChange={(e) => setSubBusca(e.target.value)} /></div>
                    )}
                    <div className="chks">
                      {subs === null && <p className="list-n" style={{ padding: "12px 0" }}>Carregando...</p>}
                      {subs !== null && !subsVisiveis.length && <p className="list-n" style={{ padding: "12px 0" }}>{subs.length ? "Ninguém com esse nome." : "Não há outros membros cadastrados."}</p>}
                      {subsVisiveis.map((s) => (
                        <label key={s.id_membro} className="chk">
                          <input type="radio" name="et-sub" checked={subSel === s.id_membro} onChange={() => setSubSel(s.id_membro)} />
                          <span><b style={{ color: "#0f172a" }}>{s.nome}</b><span className="list-n"> · {infoSub(s, hoje)}</span></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
                <div className="mx-f split">
                  <button type="button" className="btn dng-g" disabled={ocupado} onClick={() => setConfirmarRemover(true)}>Tirar da escala</button>
                  <button type="button" className="btn pri" disabled={ocupado || !escolhido} onClick={trocar}>{escolhido ? `Escalar ${primeiroNome(escolhido.nome)}` : "Escalar"}</button>
                </div>
              </>
            )}
          </Modal>

          <ConfirmDialog open={confirmarRemover && !!sel} onCancel={() => setConfirmarRemover(false)} onConfirm={remover} busy={ocupado}
            title="Tirar da escala?" confirmLabel="Tirar da escala"
            message={sel ? <><b>{sel.i.nome}</b> sai de {sel.i.funcao} no {sel.e.titulo}.{sel.e.itens.length === 1 ? " Era a única pessoa: a escala desse culto também some." : ""}</> : ""} />

          <Modal open={nova && !!form} onClose={() => setNova(false)} size="lg" title="Nova escala" subtitle="Escolha o culto e quem serve em cada função.">
            {form && (
              <>
                <div className="mx-b">
                  <div className="vw">
                    <EditRow icon={CalendarDays} label="Culto" htmlFor="en-c">
                      <input id="en-c" className="ed-in" list="en-cultos" maxLength={100} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
                      <datalist id="en-cultos">{CULTOS.map((c) => <option key={c} value={c} />)}</datalist>
                    </EditRow>
                    <EditRow icon={CalendarDays} label="Data e hora" htmlFor="en-d">
                      <div className="ed-dt">
                        <input id="en-d" className="ed-in" type="date" min={hoje} value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
                        <input className="ed-in" type="time" aria-label="Horário" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} />
                      </div>
                    </EditRow>
                  </div>
                  <div className="vw" style={{ padding: "4px 16px" }}>
                    <div className="fn-r" style={{ paddingTop: 10, borderBottom: 0 }}><span className="ed-l">Função</span><span className="ed-l">Quem serve</span><span /></div>
                    {form.itens.map((l, idx) => {
                      const aviso = avisoLinha(l, idx);
                      return (
                        <div key={idx} className="fn-r">
                          <select className="ed-in" aria-label={`Função ${idx + 1}`} value={l.funcao} onChange={setLinha(idx, "funcao")}>
                            {FUNCOES.map((f) => <option key={f}>{f}</option>)}
                          </select>
                          <select className="ed-in" aria-label={`Quem serve em ${l.funcao}`} value={l.id_membro} onChange={setLinha(idx, "id_membro")}>
                            <option value="">{membros.length ? "Escolher…" : "Nenhum membro cadastrado"}</option>
                            {membros.map((m) => <option key={m.id_membro} value={m.id_membro}>{m.nome}</option>)}
                          </select>
                          <button type="button" className="mx-x" aria-label={`Remover ${l.funcao}`} onClick={() => setForm({ ...form, itens: form.itens.filter((_, j) => j !== idx) })}><Trash2 className="i" aria-hidden="true" /></button>
                          {aviso && <p className="fn-av" role="status">{aviso}</p>}
                        </div>
                      );
                    })}
                    <button type="button" className="btn ghost" style={{ margin: "4px 0 8px", paddingLeft: 0, justifySelf: "start", alignSelf: "flex-start" }} disabled={form.itens.length >= 30}
                      onClick={() => setForm({ ...form, itens: [...form.itens, { funcao: "Mídia", id_membro: "" }] })}><Plus className="i s18" aria-hidden="true" />Adicionar função</button>
                  </div>
                  {duplicada && <p className="mx-note" role="alert">A mesma pessoa está duas vezes na mesma função.</p>}
                  <div className="chks">
                    <label className="chk"><input type="checkbox" checked={form.repetir} onChange={(e) => setForm({ ...form, repetir: e.target.checked })} />Repetir esta escala nas 3 semanas seguintes</label>
                  </div>
                  <p className="mx-note"><MessageCircle className="i s20" aria-hidden="true" />Quem usa o app vê a escala e confirma por lá. Para os outros, use “Lembrar pelo WhatsApp”.</p>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setNova(false)}>Cancelar</button>
                  <button type="button" className="btn pri" disabled={incompleta || ocupado} onClick={publicar}>{ocupado ? "Publicando..." : "Publicar escala"}</button>
                </div>
              </>
            )}
          </Modal>

          <Modal open={!!escLembrar} onClose={() => setLembrar(null)} title="Lembrar pelo WhatsApp"
            subtitle={escLembrar ? `${escLembrar.titulo} · ${semana(escLembrar.data)}, ${brDate(escLembrar.data).slice(0, 5)}` : ""}>
            {escLembrar && (
              <>
                <div className="mx-b">
                  <p className="mx-note"><MessageCircle className="i s20" aria-hidden="true" />O WhatsApp abre uma conversa por vez, com a mensagem pronta. Confira o número antes de enviar.</p>
                  <div className="vw" style={{ padding: "0 16px" }}>
                    {escLembrar.itens.filter((i) => i.status === "pend").map((i) => (
                      <div key={i.id_item} className="part">
                        <div className="mb"><span className="av" aria-hidden="true">{iniciais(i.nome)}</span><div><p className="mb-n"><span className="mb-t" style={{ color: "#0f172a", fontWeight: 800 }}>{i.nome}</span></p><p className="mb-c">{i.funcao} · {displayPhone(i.celular) || "sem celular"}</p></div></div>
                        {whatsapp(i.celular)
                          ? <a className="btn" href={`https://wa.me/${whatsapp(i.celular)}?text=${encodeURIComponent(lembrete(escLembrar, i))}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
                          : <span className="tag tag-off">Sem celular</span>}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setLembrar(null)}>Fechar</button></div>
              </>
            )}
          </Modal>
          <ToastContainer />
        </>
      )}
    >
      <div className="list-bar">
        <div className="tabs" role="tablist" aria-label="Filtrar por função">
          {FILTROS.map(([k, l]) => <button key={k} type="button" role="tab" className={filtro === k ? "on" : ""} aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>)}
        </div>
        {escalas && todas.length > 0 && <span className="list-n">{resumo}</span>}
      </div>

      {visiveis.map((e) => {
        const { dia, mes } = diaMes(e.data);
        const p = e.itens.filter((i) => i.status === "pend").length, t = e.itens.filter((i) => i.status === "troca").length;
        const pendTxt = [t ? plural(t, "pedido de troca", "pedidos de troca") : "", p ? (p === 1 ? "1 pessoa ainda não confirmou" : `${p} pessoas ainda não confirmaram`) : ""].filter(Boolean).join(" · ");
        return (
          <section key={e.id_escala} className="card esc" aria-label={`${e.titulo}, ${brDate(e.data)}`}>
            <div className="esc-h">
              <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
              <div><h2 className="lc-tit" style={{ fontSize: 18 }}>{e.titulo}</h2><p className="list-n">{semana(e.data)}, {brDate(e.data).slice(0, 5)} · {horaCurta(e.hora)}</p></div>
              {p + t === 0 && <span className="tag tag-ok">Todos confirmados</span>}
            </div>
            {e.linhas.map((r) => (
              <div key={r.id_item} className="esc-r">
                <button type="button" className="hit" aria-label={`Trocar ${r.nome} em ${r.funcao}`} onClick={() => abrirTroca(r.id_item)} />
                <span className="esc-f">{r.funcao}</span>
                <div className="mb"><span className="av" aria-hidden="true">{iniciais(r.nome)}</span><div><p className="mb-n"><span className="mb-t">{r.nome}</span></p>{r.motivo && <p className="mb-c">“{r.motivo}”</p>}</div></div>
                <span className={ST[r.status][1]}>{ST[r.status][0]}</span>
              </div>
            ))}
            {p + t > 0 && (
              <div className="esc-foot">
                <span>{pendTxt}</span>
                {p > 0 && <button type="button" className="btn" onClick={() => setLembrar(e.id_escala)}><MessageCircle className="i s18" aria-hidden="true" />Lembrar pelo WhatsApp</button>}
              </div>
            )}
          </section>
        );
      })}

      {!escalas && <p className="card empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>}
      {escalas && !todas.length && <p className="card empty">Nenhuma escala dos próximos cultos. Use “Nova escala” para montar a primeira.</p>}
      {escalas && todas.length > 0 && !visiveis.length && <p className="card empty">Ninguém escalado nessas funções.</p>}
    </PageShell>
  );
}
