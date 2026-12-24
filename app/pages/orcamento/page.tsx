"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Lock, Pencil, PieChart, TriangleAlert, Wallet } from "lucide-react";

import { Modal } from "@/app/components/ui/Modal";
import { apiMessage, PageShell } from "@/app/components/ui/PageParts";
import { brl, cents, toApiValue, toInputValue } from "@/app/utils/money";
import { brDate } from "@/app/utils/date";
import api from "@/app/api/api";

import "react-toastify/dist/ReactToastify.css";

// Orçamento do ano por categoria, comparado com o que já foi lançado no Financeiro (canvas: Orçamento).
// O valor é do ano todo; o "ritmo" compara o gasto com a fração do ano que já passou.

type Linha = { categoria: string; previsto: number; realizado: number };
type Dados = {
  ano: number; existe: boolean; hoje: string; entradas: Linha[]; saidas: Linha[];
  sugestao: null | { ano: number; base: "orcamento" | "realizado" | null; entradas: Record<string, number>; saidas: Record<string, number> };
  categorias: { entradas: string[]; saidas: string[] };
};
type Tipo = "saidas" | "entradas";
type Edicao = { tipo: Tipo; valores: Record<Tipo, Record<string, string>> };

const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
const c = (n: number) => cents(n.toFixed(2));
const pct = (a: bigint, b: bigint) => (b > 0n ? Number((a * 100n) / b) : 0);

// Fração do ano que já passou, para saber se o gasto está no ritmo.
function ritmo(ano: number, hoje: string) {
  const anoHoje = Number(hoje.slice(0, 4));
  if (ano < anoHoje) return { texto: "Ano encerrado", esperado: 100 };
  if (ano > anoHoje) return { texto: "Ano ainda não começou", esperado: 0 };
  const inicio = Date.UTC(ano, 0, 1);
  const dia = Date.UTC(ano, Number(hoje.slice(5, 7)) - 1, Number(hoje.slice(8, 10)));
  const esperado = Math.round(((dia - inicio) / 86400000 + 1) / (((Date.UTC(ano + 1, 0, 1) - inicio) / 86400000)) * 100);
  return { texto: `Até ${brDate(hoje).slice(0, 5)}, o esperado é ~${esperado}%`, esperado };
}

function Barra({ l, tipo }: { l: Linha; tipo: "sai" | "ent" }) {
  const prev = c(l.previsto), real = c(l.realizado);
  const p = pct(real, prev);
  const semOrc = prev === 0n;
  const over = tipo === "sai" && (semOrc ? real > 0n : real > prev);
  const warn = tipo === "sai" && !over && p >= 90;
  const resto = tipo === "sai"
    ? (semOrc ? "Sem valor no orçamento" : over ? `Passou ${brl(real - prev)}` : `Restam ${brl(prev - real)}`)
    : (semOrc ? "Não estava no orçamento" : real >= prev ? "Meta alcançada" : `Faltam ${brl(prev - real)}`);
  return (
    <div className="cat">
      <div className="orc-h"><span style={{ fontWeight: 800 }}>{l.categoria}</span><span><b>{brl(real)}</b><small> de {brl(prev)}</small></span></div>
      <div className={`bar${over ? " over" : warn ? " warn" : ""}`} role="img" aria-label={semOrc ? "Sem valor no orçamento" : `${p}% do ${tipo === "sai" ? "orçado" : "previsto"}`}><i style={{ width: `${semOrc ? (real > 0n ? 100 : 0) : Math.min(p, 100)}%` }} /></div>
      <div className="orc-sub"><span>{semOrc ? "—" : `${p}% ${tipo === "sai" ? "usado" : "do previsto"}`}</span><span className={over ? "st-er" : ""}>{resto}</span></div>
    </div>
  );
}

export default function Orcamento() {
  const [ano, setAno] = useState(() => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).slice(0, 4)));
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [semAcesso, setSemAcesso] = useState(false);
  const [ed, setEd] = useState<Edicao | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(() => {
    setDados(null);
    api.get<Dados>(`/orcamento/${ano}`).then(({ data }) => { setDados(data); setErro(""); }).catch((e) => {
      if ((e as { response?: { status?: number } })?.response?.status === 403) setSemAcesso(true);
      else setErro(apiMessage(e, "Não foi possível carregar o orçamento."));
    });
  }, [ano]);
  useEffect(() => { carregar(); }, [carregar]);

  const anoHoje = dados ? Number(dados.hoje.slice(0, 4)) : ano;
  const r = dados ? ritmo(ano, dados.hoje) : null;
  const tot = useMemo(() => {
    const soma = (ls: Linha[], k: "previsto" | "realizado") => ls.reduce((a, l) => a + c(l[k]), 0n);
    if (!dados) return null;
    return { eP: soma(dados.entradas, "previsto"), eR: soma(dados.entradas, "realizado"), sP: soma(dados.saidas, "previsto"), sR: soma(dados.saidas, "realizado") };
  }, [dados]);

  function abrirEdicao(base: "atual" | "sugestao") {
    if (!dados) return;
    const valores: Edicao["valores"] = { entradas: {}, saidas: {} };
    for (const tipo of ["entradas", "saidas"] as const) {
      for (const cat of dados.categorias[tipo]) {
        const v = base === "atual" ? dados[tipo].find((l) => l.categoria === cat)?.previsto ?? 0 : dados.sugestao?.[tipo][cat] ?? 0;
        valores[tipo][cat] = v > 0 ? toInputValue(v.toFixed(2)) : "";
      }
    }
    setEd({ tipo: "saidas", valores });
  }

  async function salvar() {
    if (!ed) return;
    const corpo: Record<Tipo, Record<string, string>> = { entradas: {}, saidas: {} };
    for (const tipo of ["entradas", "saidas"] as const) {
      for (const [cat, txt] of Object.entries(ed.valores[tipo])) {
        if (!txt.trim()) continue;
        const v = toApiValue(txt);
        if (!v) { setEd({ ...ed, tipo }); return void toast.warn(`Valor inválido em ${cat}.`, toastConfig); }
        corpo[tipo][cat] = v;
      }
    }
    if (!Object.keys(corpo.entradas).length && !Object.keys(corpo.saidas).length) return void toast.warn("Preencha pelo menos um valor.", toastConfig);
    setSalvando(true);
    try {
      await api.put(`/orcamento/${ano}`, corpo);
      setEd(null);
      carregar();
      toast.success(`Orçamento de ${ano} salvo`, toastConfig);
    } catch (e) {
      toast.error(apiMessage(e, "Não foi possível salvar o orçamento."), toastConfig);
    } finally { setSalvando(false); }
  }

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Financeiro", href: "/pages/financeiro" }, { label: "Orçamento" }];
  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Orçamento">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores veem e montam o orçamento da igreja.</p></div>
      </PageShell>
    );
  }

  const alertas = (dados?.saidas ?? []).filter((l) => c(l.realizado) > c(l.previsto) && l.previsto > 0).map((l) => `${l.categoria} já passou do orçado em ${brl(c(l.realizado) - c(l.previsto))}.`);
  const semOrcamento = (dados?.saidas ?? []).filter((l) => l.previsto === 0 && l.realizado > 0);
  if (semOrcamento.length && dados?.existe) alertas.push(`${semOrcamento.map((l) => l.categoria).join(", ")} ${semOrcamento.length === 1 ? "teve gastos mas não está" : "tiveram gastos mas não estão"} no orçamento.`);
  const edLista = ed && dados ? dados.categorias[ed.tipo] : [];
  const edTotal = ed ? Object.values(ed.valores[ed.tipo]).reduce((a, t) => a + cents(toApiValue(t) || "0"), 0n) : 0n;
  const sug = dados?.sugestao;

  return (
    <PageShell
      crumbs={crumbs}
      title="Orçamento"
      subtitle="Quanto a igreja planejou receber e gastar no ano, e quanto já foi."
      titleAside={(
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <div className="ano-nav">
            <button type="button" className="btn-icon" aria-label="Ano anterior" disabled={ano <= 2000} onClick={() => setAno((a) => a - 1)}><ChevronLeft className="i s20" aria-hidden="true" /></button>
            <b aria-live="polite">{ano}</b>
            <button type="button" className="btn-icon" aria-label="Próximo ano" disabled={ano >= anoHoje + 1} onClick={() => setAno((a) => a + 1)}><ChevronRight className="i s20" aria-hidden="true" /></button>
          </div>
          {dados?.existe && <button type="button" className="btn" style={{ minHeight: 48 }} onClick={() => abrirEdicao("atual")}><Pencil className="i s20" aria-hidden="true" />Editar orçamento</button>}
        </div>
      )}
      after={(
        <>
          <Modal open={!!ed} onClose={() => setEd(null)} title={`Orçamento de ${ano}`} subtitle="Valores para o ano todo. A tela compara com o que já foi lançado.">
            {ed && (
              <>
                <div className="mx-b">
                  <div className="seg" role="radiogroup" aria-label="Tipo">
                    <label><input type="radio" name="oe-tp" checked={ed.tipo === "saidas"} onChange={() => setEd({ ...ed, tipo: "saidas" })} />Saídas</label>
                    <label><input type="radio" name="oe-tp" checked={ed.tipo === "entradas"} onChange={() => setEd({ ...ed, tipo: "entradas" })} />Entradas</label>
                  </div>
                  <div className="vw" style={{ padding: "4px 16px" }}>
                    {edLista.map((cat, i) => (
                      <div key={cat} className="orc-in">
                        <label htmlFor={`oe-${ed.tipo}-${i}`}>{cat}</label>
                        <input id={`oe-${ed.tipo}-${i}`} className="ed-in" inputMode="decimal" placeholder="0,00" value={ed.valores[ed.tipo][cat] ?? ""}
                          onChange={(e) => setEd({ ...ed, valores: { ...ed.valores, [ed.tipo]: { ...ed.valores[ed.tipo], [cat]: e.target.value } } })}
                          onBlur={(e) => { const v = toApiValue(e.target.value); if (v) setEd((x) => (x ? { ...x, valores: { ...x.valores, [x.tipo]: { ...x.valores[x.tipo], [cat]: toInputValue(v) } } } : x)); }} />
                      </div>
                    ))}
                  </div>
                  <div className="orc-tot"><span>Total {ed.tipo === "saidas" ? "de saídas" : "de entradas"}</span><span>{brl(edTotal)}</span></div>
                  <p className="list-n" style={{ fontSize: 13 }}>Deixe em branco a categoria que não entra no orçamento.</p>
                </div>
                <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setEd(null)}>Cancelar</button><button type="button" className="btn pri" disabled={salvando} onClick={salvar}>Salvar orçamento</button></div>
              </>
            )}
          </Modal>
          <ToastContainer />
        </>
      )}
    >
      {erro && <p className="mx-note er" role="alert"><TriangleAlert className="i s20" aria-hidden="true" /><span>{erro}</span></p>}
      {!dados && !erro && <p className="list-n">Carregando...</p>}

      {dados && !dados.existe && (
        <div className="card empty">
          <div style={{ display: "grid", placeItems: "center", width: 64, height: 64, margin: "0 auto 12px", borderRadius: 999, background: "#EAF2EE", color: "#2D6A4F" }}><PieChart className="i s32" aria-hidden="true" /></div>
          <h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Ainda não há orçamento para {ano}</h3>
          <p style={{ marginTop: 6 }}>
            {sug?.base === "orcamento" ? `Comece com os valores de ${sug.ano} e ajuste o que mudou.`
              : sug?.base === "realizado" ? `Comece com o que foi lançado em ${sug.ano} e ajuste o que mudou.`
                : "Defina quanto a igreja espera receber e gastar em cada categoria."}
          </p>
          <button type="button" className="btn pri" style={{ marginTop: 18 }} onClick={() => abrirEdicao(sug?.base ? "sugestao" : "atual")}>{sug?.base ? `Criar a partir de ${sug.ano}` : "Criar orçamento"}</button>
          {(dados.saidas.length > 0 || dados.entradas.length > 0) && <p className="list-n" style={{ marginTop: 14, fontSize: 14 }}>Já há lançamentos em {ano}; eles entram na comparação assim que o orçamento for salvo.</p>}
        </div>
      )}

      {dados?.existe && tot && r && (
        <>
          <div className="kpis">
            <div className="card kpi ent"><p className="kpi-l"><ArrowDownLeft className="i" aria-hidden="true" />Entradas</p><p className="kpi-v">{brl(tot.eR)}</p><p className="kpi-s">de {brl(tot.eP)} previstos · {pct(tot.eR, tot.eP)}%</p></div>
            <div className="card kpi sai"><p className="kpi-l"><ArrowUpRight className="i" aria-hidden="true" />Saídas</p><p className="kpi-v">{brl(tot.sR)}</p><p className="kpi-s">de {brl(tot.sP)} orçados · {pct(tot.sR, tot.sP)}%</p></div>
            <div className="card kpi res"><p className="kpi-l"><Wallet className="i" aria-hidden="true" />Ainda disponível para gastar</p><p className="kpi-v">{brl(tot.sP > tot.sR ? tot.sP - tot.sR : 0n)}</p><p className="kpi-s">até 31/12</p></div>
          </div>

          {alertas.map((a) => <p key={a} className="alerta" role="status"><TriangleAlert className="i" aria-hidden="true" /><span>{a}</span></p>)}

          <div className="grid2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))" }}>
            <section className="card" aria-labelledby="or-s" style={{ padding: 22 }}>
              <div className="sec-row"><h2 id="or-s" className="sec-t"><span className="fx-ico out" aria-hidden="true"><ArrowUpRight className="i" /></span>Saídas por categoria</h2><span className="list-n">{r.texto}</span></div>
              <div style={{ marginTop: 8 }}>
                {dados.saidas.length ? dados.saidas.map((l) => <Barra key={l.categoria} l={l} tipo="sai" />) : <p className="list-n">Nenhuma saída no orçamento.</p>}
              </div>
            </section>
            <section className="card" aria-labelledby="or-e" style={{ padding: 22, alignSelf: "start" }}>
              <div className="sec-row"><h2 id="or-e" className="sec-t"><span className="fx-ico in" aria-hidden="true"><ArrowDownLeft className="i" /></span>Entradas previstas</h2></div>
              <div style={{ marginTop: 8 }}>
                {dados.entradas.length ? dados.entradas.map((l) => <Barra key={l.categoria} l={l} tipo="ent" />) : <p className="list-n">Nenhuma entrada no orçamento.</p>}
              </div>
            </section>
          </div>
        </>
      )}
    </PageShell>
  );
}
