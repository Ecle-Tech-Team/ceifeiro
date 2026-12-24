"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { toast, ToastContainer } from "react-toastify";
import { CircleAlert, Info, Lock, MessageCircle, Printer, QrCode, Send, Smartphone, UserMinus, Users } from "lucide-react";

import { ConfirmDialog, Modal } from "@/app/components/ui/Modal";
import { apiMessage, initials, PageShell } from "@/app/components/ui/PageParts";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { brDate } from "@/app/utils/date";
import { displayPhone } from "@/app/utils/phone";
import api from "@/app/api/api";

import "react-toastify/dist/ReactToastify.css";

// Acesso ao app do membro (canvas: Acesso ao app). O pastor confere os pedidos de quem não tinha
// convite, convida membros por WhatsApp ou QR code e pode tirar o acesso de alguém.
// O perfil no app vem do departamento (louvor com regente → Regente/Componente; o resto → Adorador).

type Status = "ativo" | "conv" | "venc" | "sem" | "semcel";
type Membro = { id_membro: number; nome: string; cod_membro: string; departamento: string | null; perfil: "adorador" | "componente" | "regente"; celular: string | null; status: Status; desde?: string; enviado_em?: string; expira_em?: string };
type Pedido = { id_pedido: number; nome: string; nascimento: string; celular: string; tipo: "membro" | "congregado" | "visitante"; criado_em: string; match: "ok" | "meio" | "nao"; id_membro: number | null; cod_membro: string | null };
type Painel = { igreja: string; k: { ativos: number; conv: number; sem: number; ped: number }; pedidos: Pedido[]; membros: Membro[] };
type Convite = { id_membro: number; nome: string; primeiro: string; celular: string; codigo: string; validade_dias?: number; reenvio_senha?: boolean };

const toastConfig = { position: "top-center" as const, autoClose: 2200, theme: "colored" as const };
const ST: Record<Status, [string, string, string]> = {
  ativo: ["tag tag-ok", "Usando o app", ""],
  conv: ["tag tag-and", "Convite enviado", "Reenviar"],
  venc: ["tag tag-rec", "Convite vencido", "Novo convite"],
  sem: ["tag tag-off", "Sem convite", "Convidar"],
  semcel: ["tag tag-off", "Sem celular", "Editar cadastro"],
};
const PF = { regente: ["tag tag-mat", "Regente"], componente: ["tag tag-loc", "Componente"], adorador: ["tag tag-dir", "Adorador"] } as const;
const TIPO = { membro: "Membro", congregado: "Congregado", visitante: "Visitante" };
const FILTROS: [string, string][] = [["todos", "Todos"], ["ativo", "No app"], ["conv", "Convidados"], ["sem", "Sem convite"]];

const codigoFmt = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;
const linkConvite = (c: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/c/${c}`;
const dias = (iso?: string) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)) : 0);
const quando = (iso: string) => {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400000);
  if (d.toDateString() === hoje.toDateString()) return `hoje, ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  if (d.toDateString() === ontem.toDateString()) return "ontem";
  return d.toLocaleDateString("pt-BR");
};
function mensagem(c: Convite, igreja: string) {
  return `A Paz, ${c.primeiro}! A ${igreja} agora tem o app Ceifeiro: agenda, avisos, hinos e sua carteirinha. Toque no link para entrar: ${linkConvite(c.codigo)}\nOu use o código ${codigoFmt(c.codigo)}. Vale por 7 dias.`;
}
function subStatus(m: Membro) {
  if (m.status === "ativo") return m.desde ? `último acesso ${quando(m.desde)}` : "";
  if (m.status === "conv") return `enviado ${m.enviado_em ? quando(m.enviado_em) : ""} · vence em ${dias(m.expira_em)} ${dias(m.expira_em) === 1 ? "dia" : "dias"}`;
  if (m.status === "venc") return m.enviado_em ? `enviado em ${brDate(m.enviado_em.slice(0, 10))}` : "";
  if (m.status === "semcel") return "complete o cadastro";
  return "";
}

export default function AcessoApp() {
  const [dados, setDados] = useState<Painel | null>(null);
  const [erro, setErro] = useState("");
  const [semAcesso, setSemAcesso] = useState(false);
  const [filtro, setFiltro] = useState("todos");
  const [ocupado, setOcupado] = useState(false);
  // Convite de uma pessoa: escolher o canal, gerar e mandar.
  const [alvo, setAlvo] = useState<Membro | Pedido | null>(null);
  const [canal, setCanal] = useState<"whats" | "qr">("whats");
  const [convite, setConvite] = useState<Convite | null>(null);
  const [qr, setQr] = useState("");
  // Lote: um WhatsApp por vez (o WhatsApp não manda em lote).
  const [lote, setLote] = useState<null | { etapa: "confirmar" } | { etapa: "enviar"; lista: Convite[]; i: number }>(null);
  const [recusa, setRecusa] = useState<{ p: Pedido; msg: string } | null>(null);
  const [trocaCel, setTrocaCel] = useState<Pedido | null>(null);
  const [revogar, setRevogar] = useState<Membro | null>(null);

  const carregar = useCallback(() => {
    api.get<Painel>("/acesso").then(({ data }) => { setDados(data); setErro(""); }).catch((e) => {
      if ((e as { response?: { status?: number } })?.response?.status === 403) setSemAcesso(true);
      else setErro(apiMessage(e, "Não foi possível carregar o acesso ao app."));
    });
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    if (!convite) { setQr(""); return; }
    QRCode.toDataURL(linkConvite(convite.codigo), { margin: 1, width: 320, color: { dark: "#0f172a", light: "#ffffff" } }).then(setQr).catch(() => setQr(""));
  }, [convite]);

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Membros", href: "/pages/membros" }, { label: "Acesso ao app" }];
  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Acesso ao app">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores convidam membros para o app.</p></div>
      </PageShell>
    );
  }

  function abrirWhats(c: Convite) {
    window.open(`https://wa.me/${whatsapp(c.celular)}?text=${encodeURIComponent(mensagem(c, dados?.igreja ?? "igreja"))}`, "_blank", "noopener,noreferrer");
  }

  async function gerar() {
    if (!alvo) return;
    setOcupado(true);
    try {
      const pedido = "id_pedido" in alvo;
      const { data } = pedido
        ? await api.post<Convite>(`/acesso/pedido/${alvo.id_pedido}/aprovar`, { atualizar_celular: alvo.match === "meio" })
        : await api.post<Convite>(`/acesso/convite/${alvo.id_membro}`);
      setConvite(data);
      if (canal === "whats") { abrirWhats(data); toast.success(pedido ? `${data.primeiro} recebeu o código para criar a senha` : "Convite pronto no WhatsApp", toastConfig); fechar(); }
      carregar();
    } catch (e) { toast.error(apiMessage(e, "Não foi possível gerar o convite."), toastConfig); } finally { setOcupado(false); }
  }
  function fechar() { setAlvo(null); setConvite(null); setCanal("whats"); }

  async function iniciarLote() {
    setOcupado(true);
    try {
      const { data } = await api.post<{ convites: Convite[] }>("/acesso/convites");
      carregar();
      if (!data.convites.length) { setLote(null); toast.info("Ninguém para convidar agora.", toastConfig); return; }
      setLote({ etapa: "enviar", lista: data.convites, i: 0 });
    } catch (e) { toast.error(apiMessage(e, "Não foi possível gerar os convites."), toastConfig); } finally { setOcupado(false); }
  }

  async function confirmarRecusa() {
    if (!recusa) return;
    setOcupado(true);
    try { await api.post(`/acesso/pedido/${recusa.p.id_pedido}/recusar`, { mensagem: recusa.msg }); setRecusa(null); carregar(); toast.success("Pedido recusado. A pessoa vê a mensagem no app.", toastConfig); }
    catch (e) { toast.error(apiMessage(e, "Não foi possível recusar."), toastConfig); } finally { setOcupado(false); }
  }

  async function confirmarRevogar() {
    if (!revogar) return;
    setOcupado(true);
    try { await api.delete(`/acesso/conta/${revogar.id_membro}`); setRevogar(null); carregar(); toast.success("Acesso retirado", toastConfig); }
    catch (e) { toast.error(apiMessage(e, "Não foi possível tirar o acesso."), toastConfig); } finally { setOcupado(false); }
  }

  const linhas = (dados?.membros ?? []).filter((m) => filtro === "todos" || (filtro === "conv" ? m.status === "conv" || m.status === "venc" : filtro === "sem" ? m.status === "sem" || m.status === "semcel" : m.status === filtro));
  const nLote = (dados?.membros ?? []).filter((m) => m.status === "sem" || m.status === "venc").length;
  const nSemCel = (dados?.membros ?? []).filter((m) => m.status === "semcel").length;
  const loteAtual = lote?.etapa === "enviar" ? lote.lista[lote.i] : null;
  const alvoPedido = alvo && "id_pedido" in alvo ? alvo : null;

  return (
    <PageShell
      crumbs={crumbs}
      title="Acesso ao app"
      subtitle="Convide os membros e confira quem pediu acesso pelo app. O perfil de cada um vem do departamento."
      titleAside={<button type="button" className="btn-add" disabled={!dados || !nLote} onClick={() => setLote({ etapa: "confirmar" })}><Send className="i s20" aria-hidden="true" />Convidar membros</button>}
      after={<ToastContainer />}
    >
      {erro && <p className="mx-note er" role="alert"><CircleAlert className="i s20" aria-hidden="true" /><span>{erro}</span></p>}
      {dados && (
        <div className="chips" aria-label="Resumo">
          <span className="tag tag-ok">{dados.k.ativos} no app</span>
          <span className="tag tag-and">{dados.k.conv} com convite</span>
          <span className="tag tag-off">{dados.k.sem} sem convite</span>
        </div>
      )}

      {dados && (dados.pedidos.length ? (
        <section aria-labelledby="aa-ped" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="sec-h"><h2 id="aa-ped" className="sec-t">Pedidos de acesso <span className="tag tag-and">{dados.pedidos.length} para conferir</span></h2></div>
          <div className="card aa-peds">
            {dados.pedidos.map((p) => (
              <div key={p.id_pedido} className="aa-ped">
                <div className="mb"><span className="av" aria-hidden="true">{initials(p.nome)}</span><div><p className="mb-n"><span className="mb-t">{p.nome}</span><span className="tag tag-off">{TIPO[p.tipo]}</span></p><p className="mb-c">nasc. {brDate(p.nascimento)} · {displayPhone(p.celular)} · {quando(p.criado_em)}</p></div></div>
                <div className={`aa-match ${p.match}`}>
                  {p.match === "ok" ? `Cadastro encontrado: ${p.cod_membro}, mesma data de nascimento` : p.match === "meio" ? `Cadastro encontrado (${p.cod_membro}), mas o celular é outro` : "Sem cadastro com esse nome e nascimento"}
                </div>
                <div className="aa-act">
                  <button type="button" className="btn" onClick={() => setRecusa({ p, msg: "Procure a secretaria depois do culto de domingo para fazer seu cadastro." })}>Recusar</button>
                  {p.match === "nao"
                    ? <a className="btn pri" href="/pages/membros">Cadastrar membro</a>
                    : <button type="button" className="btn pri" onClick={() => (p.match === "meio" ? setTrocaCel(p) : (setCanal("whats"), setAlvo(p)))}>Aprovar</button>}
                </div>
              </div>
            ))}
          </div>
          {dados.pedidos.some((p) => p.match === "nao") && <p className="list-n"><Info className="i s18" aria-hidden="true" style={{ verticalAlign: -3 }} /> Depois de cadastrar a pessoa em Membros (mesmo nome e nascimento), o pedido aparece aqui com o cadastro encontrado.</p>}
        </section>
      ) : (
        <div className="card empty">
          <div style={{ display: "grid", placeItems: "center", width: 64, height: 64, margin: "0 auto 12px", borderRadius: 999, background: "#EAF2EE", color: "#2D6A4F" }}><Smartphone className="i s32" aria-hidden="true" /></div>
          <h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Nenhum pedido para conferir</h3>
          <p style={{ marginTop: 6 }}>Quando alguém pedir acesso pelo app, o pedido aparece aqui.</p>
        </div>
      ))}

      {dados && (
        <section aria-labelledby="aa-mb" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="sec-h" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 id="aa-mb" className="sec-t">Membros</h2>
            <div className="chips" role="radiogroup" aria-label="Filtrar membros">{FILTROS.map(([k, t]) => <label key={k}><input type="radio" name="aa-f" checked={filtro === k} onChange={() => setFiltro(k)} />{t}</label>)}</div>
          </div>
          <div className="card aa-peds">
            {linhas.map((m) => (
              <div key={m.id_membro} className="aa-ped">
                <div className="mb"><span className="av" aria-hidden="true">{initials(m.nome)}</span><div><p className="mb-n"><span className="mb-t">{m.nome}</span><span className={PF[m.perfil][0]}>{PF[m.perfil][1]}</span></p><p className="mb-c">{m.cod_membro} · {m.departamento ?? "Sem departamento"}</p></div></div>
                <div className="aa-st"><span className={ST[m.status][0]}>{ST[m.status][1]}</span>{subStatus(m) && <small>{subStatus(m)}</small>}</div>
                <div className="aa-act">
                  {m.status === "ativo" && <button type="button" className="btn" onClick={() => setRevogar(m)}><UserMinus className="i s18" aria-hidden="true" />Tirar acesso</button>}
                  {m.status === "semcel" && <a className="btn" href="/pages/membros">Editar cadastro</a>}
                  {(m.status === "conv" || m.status === "venc" || m.status === "sem") && <button type="button" className="btn pri" onClick={() => { setCanal("whats"); setAlvo(m); }}>{ST[m.status][2]}</button>}
                </div>
              </div>
            ))}
            {!linhas.length && <p className="list-n" style={{ padding: 16 }}>Ninguém neste filtro.</p>}
          </div>
        </section>
      )}

      {/* Convite de uma pessoa */}
      <Modal open={!!alvo} onClose={fechar} title={alvoPedido ? `Aprovar ${alvoPedido.nome.split(" ")[0]}` : alvo ? `Convidar ${alvo.nome}` : ""} subtitle={alvo ? (alvoPedido ? `${alvoPedido.cod_membro} · ${TIPO[alvoPedido.tipo]}` : `${(alvo as Membro).cod_membro} · ${(alvo as Membro).departamento ?? "Sem departamento"} · perfil ${PF[(alvo as Membro).perfil][1]}`) : undefined}>
        {alvo && (
          <>
            <div className="mx-b">
              <div><p className="ed-l" style={{ marginBottom: 8 }}>Como enviar</p>
                <div className="chips" role="radiogroup" aria-label="Como enviar">
                  <label><input type="radio" name="aa-cn" checked={canal === "whats"} onChange={() => { setCanal("whats"); setConvite(null); }} />WhatsApp</label>
                  <label><input type="radio" name="aa-cn" checked={canal === "qr"} onChange={() => setCanal("qr")} />QR code</label>
                </div>
              </div>
              {canal === "whats" ? (
                <>
                  <div><p className="ed-l" style={{ marginBottom: 8 }}>Mensagem para {displayPhone(alvoPedido ? alvoPedido.celular : (alvo as Membro).celular)}</p>
                    <div className="aa-msg">A Paz, {alvo.nome.split(" ")[0]}! A {dados?.igreja} agora tem o app Ceifeiro: agenda, avisos, hinos e sua carteirinha. Toque no link para entrar: {typeof window !== "undefined" ? window.location.host : ""}/c/<b>código</b><br />Ou use o código de 6 letras. Vale por 7 dias.</div>
                  </div>
                  <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Confira o número antes. O código é gerado ao enviar; um convite anterior deixa de valer.</span></p>
                </>
              ) : convite ? (
                <div className="aa-qr">
                  <div className="aa-qrbox img">{qr ? <img src={qr} alt={`QR code do convite de ${convite.primeiro}`} /> : null}</div>
                  <div><b>Mostre na tela ou imprima</b><p className="list-n">{convite.primeiro} aponta a câmera do celular e o convite abre no app. Código: <span style={{ fontWeight: 800, color: "#0f172a", whiteSpace: "nowrap" }}>{codigoFmt(convite.codigo)}</span>. Vale por 7 dias.</p></div>
                </div>
              ) : <p className="mx-note"><QrCode className="i s20" aria-hidden="true" /><span>O QR code leva para o link do convite. Gere e mostre na tela ou imprima para entregar.</span></p>}
              <p className="mx-note"><Lock className="i s20" aria-hidden="true" /><span>No primeiro acesso, o app pede a data de nascimento do cadastro. Assim, só a própria pessoa usa o convite.</span></p>
            </div>
            <div className="mx-f">
              <button type="button" className="btn ghost" onClick={fechar}>{convite ? "Fechar" : "Cancelar"}</button>
              {canal === "whats" && <button type="button" className="btn pri" disabled={ocupado} onClick={gerar}><MessageCircle className="i s18" aria-hidden="true" />Enviar pelo WhatsApp</button>}
              {canal === "qr" && !convite && <button type="button" className="btn pri" disabled={ocupado} onClick={gerar}><QrCode className="i s18" aria-hidden="true" />Gerar QR code</button>}
              {canal === "qr" && convite && <button type="button" className="btn pri" disabled={!qr} onClick={() => window.print()}><Printer className="i s18" aria-hidden="true" />Imprimir</button>}
            </div>
          </>
        )}
      </Modal>

      {/* Lote */}
      <Modal open={!!lote} onClose={() => setLote(null)} title="Convidar membros" subtitle={lote?.etapa === "enviar" ? `Convite ${lote.i + 1} de ${lote.lista.length}` : `${nLote} membros sem convite ou com convite vencido.${nSemCel ? ` Os ${nSemCel} sem celular ficam de fora.` : ""}`}>
        {lote?.etapa === "confirmar" && (
          <>
            <div className="mx-b">
              <p className="mx-note"><Users className="i s20" aria-hidden="true" /><span>O sistema gera um código para cada um. Depois, abre o WhatsApp de uma pessoa por vez com a mensagem pronta: o WhatsApp não manda mensagens em lote.</span></p>
            </div>
            <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setLote(null)}>Cancelar</button><button type="button" className="btn pri" disabled={ocupado} onClick={iniciarLote}>Gerar {nLote} convites</button></div>
          </>
        )}
        {lote?.etapa === "enviar" && loteAtual && (
          <>
            <div className="mx-b">
              <div className="mb"><span className="av" aria-hidden="true">{initials(loteAtual.nome)}</span><div><p className="mb-n"><span className="mb-t">{loteAtual.nome}</span></p><p className="mb-c">{displayPhone(loteAtual.celular)} · código {codigoFmt(loteAtual.codigo)}</p></div></div>
              <div className="aa-msg" style={{ whiteSpace: "pre-line" }}>{mensagem(loteAtual, dados?.igreja ?? "")}</div>
            </div>
            <div className="mx-f">
              <button type="button" className="btn ghost" onClick={() => setLote(lote.i + 1 < lote.lista.length ? { ...lote, i: lote.i + 1 } : null)}>{lote.i + 1 < lote.lista.length ? "Pular" : "Concluir"}</button>
              <button type="button" className="btn pri" onClick={() => { abrirWhats(loteAtual); if (lote.i + 1 < lote.lista.length) setLote({ ...lote, i: lote.i + 1 }); else { setLote(null); toast.success(`${lote.lista.length} convites gerados`, toastConfig); } }}><MessageCircle className="i s18" aria-hidden="true" />Abrir WhatsApp de {loteAtual.primeiro}</button>
            </div>
          </>
        )}
      </Modal>

      {/* Recusa */}
      <Modal open={!!recusa} onClose={() => setRecusa(null)} title={recusa ? `Recusar pedido de ${recusa.p.nome.split(" ")[0]}?` : ""} subtitle="A pessoa vê esta mensagem no app.">
        {recusa && (
          <>
            <div className="mx-b">
              <label className="ed-l" htmlFor="aa-rm">Mensagem para {recusa.p.nome.split(" ")[0]}</label>
              <textarea id="aa-rm" className="ed-in hn-ta" rows={3} maxLength={300} value={recusa.msg} onChange={(e) => setRecusa({ ...recusa, msg: e.target.value })} />
            </div>
            <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setRecusa(null)}>Cancelar</button><button type="button" className="btn dng" disabled={ocupado || recusa.msg.trim().length < 5} onClick={confirmarRecusa}>Recusar pedido</button></div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={!!trocaCel}
        onCancel={() => setTrocaCel(null)}
        onConfirm={() => { const p = trocaCel; setTrocaCel(null); if (p) { setCanal("whats"); setAlvo(p); } }}
        title="O celular é outro"
        message={trocaCel ? `O cadastro ${trocaCel.cod_membro} tem outro celular. Aprovar troca o celular do cadastro para ${displayPhone(trocaCel.celular)}, e é nele que ${trocaCel.nome.split(" ")[0]} vai entrar no app.` : ""}
        confirmLabel="Trocar e continuar"
        tone="info"
        icon={Smartphone}
      />
      <ConfirmDialog
        open={!!revogar}
        onCancel={() => setRevogar(null)}
        onConfirm={confirmarRevogar}
        busy={ocupado}
        title={revogar ? `Tirar o acesso de ${revogar.nome.split(" ")[0]}?` : ""}
        message="A pessoa sai do app na hora. Para voltar, precisa de um convite novo."
        confirmLabel="Tirar acesso"
        icon={UserMinus}
      />

      {typeof document !== "undefined" && convite && canal === "qr" && qr && createPortal(
        <div className="ia-print" aria-hidden="true">
          <style>{"@page{size:A4 portrait;margin:20mm}"}</style>
          <div style={{ fontFamily: "var(--font-nunito),sans-serif", textAlign: "center", color: "#0f172a" }}>
            <h1 style={{ font: "700 22pt var(--font-poppins),sans-serif", margin: "0 0 4mm" }}>{dados?.igreja}</h1>
            <p style={{ font: "700 14pt var(--font-nunito),sans-serif", margin: "0 0 10mm", color: "#475569" }}>Convite para o app Ceifeiro · {convite.nome}</p>
            <img src={qr} alt="" style={{ width: "90mm", height: "90mm" }} />
            <p style={{ font: "700 13pt var(--font-nunito),sans-serif", margin: "8mm 0 2mm" }}>Aponte a câmera do celular para o código acima.</p>
            <p style={{ font: "700 12pt var(--font-nunito),sans-serif", color: "#475569" }}>Ou abra o app e digite o código <b style={{ fontSize: "16pt", color: "#0f172a" }}>{codigoFmt(convite.codigo)}</b>. Vale por 7 dias.</p>
          </div>
        </div>, document.body)}
    </PageShell>
  );
}
