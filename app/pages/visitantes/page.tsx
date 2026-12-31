"use client";

import React, { useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { AlertCircle, Cake, CalendarDays, Check, Hash, MessageCircle, Phone, Plus, RotateCcw, UserPlus, UserRound, Users } from "lucide-react";

import { NovoVisitante } from "@/app/components/visitantes/NovoVisitante";
import { CampoResponsavel, CamposConsentimento, hojeIso, menorDeIdade, type Forma } from "@/app/components/lgpd/consentimento";
import { whatsapp } from "@/app/components/recibo/Recibo";
import { AvisoDuplicado, CampoVinculo } from "@/app/components/membro/CamposFicha";
import { dadosDaFicha, duplicadoDe, fichaVazia, type Duplicado, type Vinculo } from "@/app/components/membro/ficha";
import { EditRow, Modal, ViewRow } from "@/app/components/ui/Modal";
import { apiMessage, PageShell, SearchBox } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import { displayPhone, formatPhone, isValidPhone } from "@/app/utils/phone";
import api from "@/app/api/api";
import { mudar, useDados } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";

import "react-toastify/dist/ReactToastify.css";

// Acompanhamento de visitantes, da primeira visita até virar membro (canvas: Visitantes).

type Etapa = "prim" | "cont" | "volt" | "memb";
type TipoContato = "ligacao" | "whatsapp" | "visita" | "voltou" | "membro";
type Contato = { id_contato: number; tipo: TipoContato; nota: string | null; data: string; autor: string | null };
type Visitante = {
  id_visitante: number; nome: string; celular: string | null; cristao: "Sim" | "Não" | null; congregacao: string | null;
  data_visita: string; etapa: Etapa; membro_em: string | null; id_membro_criado: number | null; convidado_por: string | null; contatos: Contato[];
};

const ETAPAS: [Etapa, string][] = [["prim", "Primeira visita"], ["cont", "Contato feito"], ["volt", "Voltou"], ["memb", "Virou membro"]];
const NOME_ETAPA = Object.fromEntries(ETAPAS) as Record<Etapa, string>;
const TIPOS: [Exclude<TipoContato, "voltou" | "membro">, string][] = [["ligacao", "Ligação"], ["whatsapp", "WhatsApp"], ["visita", "Visita"]];
const NOME_TIPO: Record<string, string> = Object.fromEntries(TIPOS);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const PRAZO_CONTATO = 7; // dias sem contato depois da primeira visita
const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };

const dia = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split("-").map(Number); return Date.UTC(a, m - 1, d); };
const diasDesde = (iso: string, hoje: string) => Math.round((dia(hoje) - dia(iso)) / 86400000);
const primeiroNome = (nome: string) => nome.split(/\s+/)[0];
const ddmm = (iso: string) => brDate(iso).slice(0, 5);
const semContato = (v: Visitante, hoje: string) => (v.etapa === "prim" ? diasDesde(v.data_visita, hoje) : -1);

function historico(v: Visitante) {
  const itens = [...v.contatos].reverse().map((c) => {
    if (c.tipo === "voltou") return { k: c.id_contato, t: "Voltou", quando: `${ddmm(c.data)} · registrado por ${c.autor ?? "usuário removido"}`, nota: c.nota };
    if (c.tipo === "membro") return { k: c.id_contato, t: "Virou membro", quando: `${ddmm(c.data)} · cadastrado por ${c.autor ?? "usuário removido"}`, nota: c.nota };
    return { k: c.id_contato, t: `${NOME_TIPO[c.tipo]} · ${c.autor ?? "usuário removido"}`, quando: ddmm(c.data), nota: c.nota };
  });
  return [...itens, { k: 0, t: "Primeira visita", quando: `${brDate(v.data_visita)}${v.convidado_por ? ` · convidado por ${v.convidado_por}` : ""}`, nota: null }];
}

const responsavel = (v: Visitante) => [...v.contatos].reverse().find((c) => c.autor)?.autor ?? "Ninguém ainda";

type FormMembro = { vinculo: Vinculo; cod: string; nome: string; tel: string; nasc: string; novo: "Sim" | "Não"; forma: Forma | ""; em: string; resp: string };

export default function Visitantes() {
  const { dados: lista, erro: falha } = useDados<Visitante[]>(rotas.acompanhamento);
  const erro = falha ? apiMessage(falha, "Não foi possível carregar os visitantes.") : "";
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<number | null>(null);
  const [novo, setNovo] = useState(false);
  const [contato, setContato] = useState<{ tipo: Exclude<TipoContato, "voltou" | "membro">; nota: string; voltou: boolean } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [membro, setMembro] = useState<FormMembro | null>(null);
  const [duplicado, setDuplicado] = useState<Duplicado | null>(null);
  const hoje = hojeIso();

  const todos = useMemo(() => lista ?? [], [lista]);
  const filtrados = todos.filter((v) => v.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const atual = todos.find((v) => v.id_visitante === sel) ?? null;
  const atrasados = todos.filter((v) => semContato(v, hoje) >= PRAZO_CONTATO);
  const mes = hoje.slice(0, 7);
  const nMes = todos.filter((v) => v.data_visita.slice(0, 7) === mes).length;
  const nVoltaram = todos.filter((v) => v.etapa === "volt").length;
  const nMembros = todos.filter((v) => v.etapa === "memb" && v.membro_em?.slice(0, 4) === hoje.slice(0, 4)).length;

  const fechar = () => { setSel(null); setContato(null); };
  const trocar = (v: Visitante) => mudar<Visitante[]>(rotas.acompanhamento, (l) => l.map((x) => (x.id_visitante === v.id_visitante ? v : x)));

  async function salvarContato() {
    if (!atual || !contato) return;
    setSalvando(true);
    try {
      const { data } = await api.post<Visitante>(`/visitante/${atual.id_visitante}/contato`, { tipo: contato.tipo, nota: contato.nota.trim() || null, voltou: contato.voltou });
      trocar(data);
      setContato(null);
      toast.success("Contato registrado", toastConfig);
    } catch (e) {
      toast.error(apiMessage(e, "Não foi possível registrar o contato."), toastConfig);
    } finally { setSalvando(false); }
  }

  function abrirMembro() {
    if (!atual) return;
    setDuplicado(null);
    // Quem ainda não é cristão entra como congregado: o batismo vem depois.
    setMembro({ vinculo: atual.cristao === "Sim" ? "membro" : "congregado", cod: "", nome: atual.nome, tel: formatPhone(atual.celular), nasc: "", novo: atual.cristao === "Sim" ? "Não" : "Sim", forma: "", em: hoje, resp: "" });
  }

  async function salvarMembro(event?: React.FormEvent) {
    event?.preventDefault();
    if (!atual || !membro) return;
    const aviso = (m: string) => void toast.warn(m, toastConfig);
    if (!membro.nome.trim() || !membro.nasc) return aviso("Preencha nome e nascimento.");
    if (membro.tel.trim() && !isValidPhone(membro.tel)) return aviso("Celular inválido. Use DDD + número, por exemplo (11) 98765-4321.");
    if (!membro.forma || !membro.em) return aviso("Registre como a pessoa consentiu com o uso dos dados como membro.");
    if (menorDeIdade(membro.nasc) && !membro.resp.trim()) return aviso("Menor de 12 anos: informe o responsável que autorizou.");
    setSalvando(true);
    try {
      await api.post("/membro", {
        cod_membro: membro.cod.trim(), nome: membro.nome.trim(), numero: membro.tel.trim(), birth: membro.nasc, novo_convertido: membro.novo, id_departamento: null,
        consentimento_em: membro.em, consentimento_forma: membro.forma, responsavel: membro.resp.trim() || null, id_visitante: atual.id_visitante,
        ...dadosDaFicha(fichaVazia(membro.vinculo), hoje), confirmar_duplicado: !!duplicado,
      });
      setMembro(null);
      toast.success(`${primeiroNome(membro.nome)} agora está em Membros`, toastConfig);
    } catch (e) {
      const igual = duplicadoDe(e);
      if (igual) { setDuplicado(igual); return; }
      toast.error(apiMessage(e, "Não foi possível cadastrar o membro."), toastConfig);
    } finally { setSalvando(false); }
  }

  const alerta = atrasados.length === 1
    ? `${atrasados[0].nome} visitou há ${semContato(atrasados[0], hoje)} dias e ainda não recebeu contato.`
    : `${atrasados.length} visitantes estão há mais de uma semana sem contato.`;
  const campoM = (k: keyof FormMembro) => (e: React.ChangeEvent<HTMLInputElement>) => { if (k === "nome" || k === "nasc") setDuplicado(null); setMembro((m) => m && { ...m, [k]: k === "tel" ? formatPhone(e.target.value) : e.target.value }); };

  return (
    <PageShell
      crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Visitantes" }]}
      title="Visitantes"
      subtitle="Acompanhe cada visitante da primeira visita até virar membro."
      after={(
        <>
          <NovoVisitante open={novo} onClose={() => setNovo(false)} />

          <Modal open={!!atual && !membro} onClose={fechar} size="lg" title={atual?.nome ?? ""} subtitle={atual ? `${NOME_ETAPA[atual.etapa]} · visitou em ${ddmm(atual.data_visita)}` : ""}>
            {atual && (
              <>
                <div className="mx-b">
                  <div className="vw cols">
                    <ViewRow icon={Phone} label="Celular">{displayPhone(atual.celular) || "Não informado"}</ViewRow>
                    <ViewRow icon={UserRound} label="Convidado por">{atual.convidado_por ?? "Veio sozinho"}</ViewRow>
                    <ViewRow icon={CalendarDays} label="Primeira visita">{brDate(atual.data_visita)}</ViewRow>
                    <ViewRow icon={Users} label="Responsável">{responsavel(atual)}</ViewRow>
                  </div>

                  {contato && (
                    <div className="vw vc-form">
                      <p className="ed-l" id="vc-l" style={{ paddingTop: 10 }}>Registrar contato</p>
                      <div className="chips" role="radiogroup" aria-labelledby="vc-l">
                        {TIPOS.map(([k, l]) => <label key={k}><input type="radio" name="vc-t" value={k} checked={contato.tipo === k} onChange={() => setContato({ ...contato, tipo: k })} />{l}</label>)}
                      </div>
                      <label className="sr" htmlFor="vc-n">O que conversaram</label>
                      <textarea id="vc-n" className="ed-in" maxLength={500} placeholder="O que conversaram? Pretende voltar?" value={contato.nota} onChange={(e) => setContato({ ...contato, nota: e.target.value })} />
                      <label className="chk"><input type="checkbox" checked={contato.voltou} onChange={() => setContato({ ...contato, voltou: !contato.voltou })} />Voltou à igreja</label>
                    </div>
                  )}

                  <div>
                    <p className="ed-l" style={{ marginBottom: 12 }}>Histórico</p>
                    <ol className="tl">
                      {historico(atual).map((h) => <li key={h.k}><b>{h.t}</b><small>{h.quando}</small>{h.nota && <p>{h.nota}</p>}</li>)}
                    </ol>
                  </div>
                </div>
                {contato ? (
                  <div className="mx-f">
                    <button type="button" className="btn ghost" onClick={() => setContato(null)}>Cancelar</button>
                    <button type="button" className="btn pri" disabled={salvando} onClick={salvarContato}>{salvando ? "Salvando..." : "Salvar contato"}</button>
                  </div>
                ) : atual.etapa !== "memb" && (
                  <div className="mx-f split">
                    {atual.etapa === "volt" && <button type="button" className="btn" onClick={abrirMembro}><UserPlus className="i s18" aria-hidden="true" />Cadastrar como membro</button>}
                    {whatsapp(atual.celular) && <a className="btn ghost" href={`https://wa.me/${whatsapp(atual.celular)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="i s18" aria-hidden="true" />Abrir WhatsApp</a>}
                    <button type="button" className="btn pri" style={{ marginLeft: "auto" }} onClick={() => setContato({ tipo: "ligacao", nota: "", voltou: false })}><Plus className="i s18" aria-hidden="true" />Registrar contato</button>
                  </div>
                )}
              </>
            )}
          </Modal>

          <Modal open={!!membro} onClose={() => setMembro(null)} as="form" onSubmit={salvarMembro} title="Cadastrar como membro" subtitle={atual ? `${atual.nome} sai de Visitantes e entra em Membros.` : ""}>
            {membro && (
              <>
                <div className="mx-b">
                  <label className="sr" htmlFor="vm-nome">Nome</label>
                  <input id="vm-nome" className="ed-tit" maxLength={150} value={membro.nome} onChange={campoM("nome")} />
                  <div className="vw">
                    <CampoVinculo id="vm" ficha={fichaVazia(membro.vinculo)} onChange={({ vinculo }) => vinculo && setMembro({ ...membro, vinculo })} />
                    <EditRow icon={Hash} label="Código" htmlFor="vm-cod"><input id="vm-cod" className="ed-in" maxLength={16} placeholder="Automático, se ficar em branco" value={membro.cod} onChange={campoM("cod")} /></EditRow>
                    <EditRow icon={Phone} label="Celular" htmlFor="vm-tel"><input id="vm-tel" className="ed-in" type="tel" inputMode="tel" value={membro.tel} onChange={campoM("tel")} /></EditRow>
                    <EditRow icon={Cake} label="Nascimento" htmlFor="vm-nasc"><input id="vm-nasc" className="ed-in" type="date" max={hoje} value={membro.nasc} onChange={campoM("nasc")} /></EditRow>
                    <EditRow icon={RotateCcw} label="Novo convertido" labelId="vm-novo-l">
                      <div className="chips" role="radiogroup" aria-labelledby="vm-novo-l">
                        {(["Sim", "Não"] as const).map((op) => <label key={op}><input type="radio" name="vm-novo" checked={membro.novo === op} onChange={() => setMembro({ ...membro, novo: op })} />{op}</label>)}
                      </div>
                    </EditRow>
                    <CamposConsentimento id="vm-cons" forma={membro.forma} em={membro.em} onForma={(f) => setMembro({ ...membro, forma: f })} onEm={(v) => setMembro({ ...membro, em: v })} />
                    {menorDeIdade(membro.nasc) && <CampoResponsavel id="vm-resp" valor={membro.resp} onChange={(v) => setMembro({ ...membro, resp: v })} />}
                  </div>
                  {duplicado && <AvisoDuplicado d={duplicado} />}
                  <p className="mx-note"><Check className="i s20" aria-hidden="true" /><span>O consentimento de visitante não vale para membro: confirme com a pessoa antes de cadastrar.</span></p>
                </div>
                <div className="mx-f">
                  <button type="button" className="btn ghost" onClick={() => setMembro(null)}>Voltar</button>
                  <button type="submit" className="btn pri" disabled={salvando}>{salvando ? "Cadastrando..." : duplicado ? "É outra pessoa, cadastrar" : "Cadastrar"}</button>
                </div>
              </>
            )}
          </Modal>
          <ToastContainer />
        </>
      )}
    >
      <div className="kpis">
        <div className="card kpi"><p className="kpi-l"><UserPlus className="i" aria-hidden="true" />Visitaram em {MESES[Number(mes.slice(5)) - 1]}</p><p className="kpi-v">{lista ? nMes : "—"}</p></div>
        <div className="card kpi"><p className="kpi-l"><RotateCcw className="i" aria-hidden="true" />Voltaram</p><p className="kpi-v">{lista ? nVoltaram : "—"}</p></div>
        <div className="card kpi res"><p className="kpi-l"><Check className="i" aria-hidden="true" />Viraram membros em {hoje.slice(0, 4)}</p><p className="kpi-v">{lista ? nMembros : "—"}</p></div>
      </div>

      {atrasados.length > 0 && <p className="alerta" role="status"><AlertCircle className="i" aria-hidden="true" /><span>{alerta}</span></p>}

      <div className="toolbar">
        <SearchBox value={busca} onChange={setBusca} placeholder="Pesquisar visitantes..." />
        <button type="button" className="btn-add" onClick={() => setNovo(true)}><Plus className="i s20" aria-hidden="true" />Novo visitante</button>
      </div>

      {!lista ? (
        <p className="card empty" role={erro ? "alert" : "status"}>{erro || "Carregando..."}</p>
      ) : (
        <div className="kb">
          {ETAPAS.map(([k, titulo]) => {
            const itens = filtrados.filter((v) => v.etapa === k);
            return (
              <section key={k} className="kb-col" aria-label={titulo}>
                <h2 className="kb-h">{titulo}<span>{itens.length}</span></h2>
                {itens.map((v) => {
                  const dias = semContato(v, hoje);
                  const voltas = v.contatos.filter((c) => c.tipo === "voltou").length;
                  return (
                    <div key={v.id_visitante} className="kb-c">
                      <button type="button" className="hit" aria-label={`Ver ${v.nome}`} onClick={() => { setSel(v.id_visitante); setContato(null); }} />
                      <p className="kb-n">{v.nome}</p>
                      <p className="kb-s">Visitou em {ddmm(v.data_visita)} · {v.convidado_por ? `por ${primeiroNome(v.convidado_por)}` : "veio sozinho"}</p>
                      {dias >= PRAZO_CONTATO && <span className="tag tag-rec">Sem contato há {dias} dias</span>}
                      {k === "volt" && <span className="tag tag-loc">{voltas + 1} visitas</span>}
                      {k === "memb" && v.membro_em && <span className="tag tag-loc">Membro desde {ddmm(v.membro_em)}</span>}
                    </div>
                  );
                })}
                {!itens.length && <p className="kb-vazio">{busca.trim() ? "Ninguém com esse nome nesta etapa." : "Ninguém nesta etapa."}</p>}
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
