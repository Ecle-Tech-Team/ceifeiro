"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Cake, Download, Info, Lock, Route, Scale, TriangleAlert, UserCheck, UserPlus, Users } from "lucide-react";

import { useDados } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";
import Colunas from "@/app/components/rede/Colunas";
import ExportarRede from "@/app/components/rede/ExportarRede";
import TabelaIgrejas from "@/app/components/rede/TabelaIgrejas";
import { caminho, consolidar, FAIXAS, pontosDeAtencao, variacao, type DadosRede } from "@/app/components/rede/consolidado";
import { Barras, Categorias } from "@/app/components/relatorio/Barras";
import { FiltroPeriodo, usePeriodo } from "@/app/components/relatorio/FiltroPeriodo";
import { pctDe } from "@/app/components/relatorio/fatias";
import { apiMessage, PageShell } from "@/app/components/ui/PageParts";
import { brDate } from "@/app/utils/date";
import { brl } from "@/app/utils/money";
import { useSessao } from "@/app/utils/sessao";

// Relatório da rede: os totais de todas as igrejas, ou de uma por vez. Só totais: lançamentos e nomes
// ficam com cada igreja (a API nem os envia).

const POUCOS = 6;
const num = (v: number) => v.toLocaleString("pt-BR");
const reais = (centavos: number) => brl(BigInt(centavos));
const eixoReais = (centavos: number) => (centavos >= 100_000 ? `R$ ${(centavos / 100_000).toLocaleString("pt-BR")} mil` : `R$ ${(centavos / 100).toLocaleString("pt-BR")}`);

// "+12% · antes 40", ou só o que dá para dizer quando não há com o que comparar.
function comparar(atual: bigint | number, antes: bigint | number, ver: (v: never) => string) {
  const v = variacao(atual, antes);
  if (v === null) return "Nada no período anterior";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v))}% · antes ${ver(antes as never)}`;
}

function problemaDoPeriodo(de: string, ate: string) {
  if (!/^20\d{2}-/.test(de) || !/^20\d{2}-/.test(ate)) return "Escolha as duas datas.";
  if (de > ate) return "A data final vem antes da inicial.";
  return (Date.parse(ate) - Date.parse(de)) / 86_400_000 >= 366 ? "Escolha um período de até um ano." : "";
}

const foraDoPlano = (erro: unknown) => (erro as { response?: { data?: { code?: string } } })?.response?.data?.code === "PLANO_RECURSO";

export default function RelatorioRede() {
  const sessao = useSessao();
  const p = usePeriodo("doze");
  const [igreja, setIgreja] = useState<number | null>(null);
  const [todos, setTodos] = useState(false);
  const [exportando, setExportando] = useState(false);

  const semAcesso = !!sessao && sessao.cargo !== "Pastor Matriz";
  const problema = problemaDoPeriodo(p.de, p.ate);
  const { dados, erro } = useDados<DadosRede>(!sessao ? undefined : semAcesso || problema ? null : rotas.relatorioRede(p.de, p.ate));
  // Ao trocar o período, o relatório anterior fica na tela, apagado, até o novo chegar.
  const ultimo = useRef<DadosRede | undefined>(undefined);
  if (dados) ultimo.current = dados;
  const rede = dados ?? (erro ? undefined : ultimo.current);

  const crumbs = [{ label: "Início", href: "/pages/inicio" }, { label: "Igrejas", href: "/pages/igrejas" }, { label: "Relatório da rede" }];
  if (semAcesso) {
    return (
      <PageShell crumbs={crumbs} title="Relatório da rede">
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente o pastor da matriz vê o relatório da rede.</p></div>
      </PageShell>
    );
  }

  const escolhida = rede?.igrejas.find((i) => i.id_igreja === igreja);
  const recorte = rede && (escolhida ? { ...rede, igrejas: [escolhida] } : rede);
  const t = recorte && consolidar(recorte.igrejas);
  const pontos = recorte ? pontosDeAtencao(recorte) : [];
  const abrir = (id: number | null) => { setIgreja(id); setTodos(false); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <PageShell
      crumbs={crumbs}
      title="Relatório da rede"
      subtitle="Os totais da matriz e das filiais. Lançamentos e nomes ficam só com cada igreja."
      titleAside={(
        <button type="button" className="btn" style={{ minHeight: 48 }} disabled={!dados} onClick={() => setExportando(true)}><Download className="i s20" aria-hidden="true" />Exportar</button>
      )}
      after={recorte && dados && (
        <ExportarRede open={exportando} onClose={() => setExportando(false)} dados={recorte} emitidoPor={sessao?.nome ?? ""} escopo={escolhida?.nome ?? (rede.igrejas.length > 1 ? `${rede.igrejas[0].nome} e filiais` : rede.igrejas[0].nome)} />
      )}
    >
      <FiltroPeriodo opcoes={["mes", "ant", "ano", "doze", "custom"]} p={p}>
        {rede && rede.igrejas.length > 1 && (
          <div className="per-d rr-ig">
            <label htmlFor="rr-ig">Igreja</label>
            <select id="rr-ig" className="ed-in" value={escolhida ? igreja! : ""} onChange={(e) => { setIgreja(e.target.value ? Number(e.target.value) : null); setTodos(false); }}>
              <option value="">Toda a rede ({rede.igrejas.length} igrejas)</option>
              {rede.igrejas.map((i) => <option key={i.id_igreja} value={i.id_igreja}>{i.nome}</option>)}
            </select>
          </div>
        )}
      </FiltroPeriodo>

      {problema ? <p className="mx-note er" role="alert"><TriangleAlert className="i s20" aria-hidden="true" /><span>{problema}</span></p>
        : erro && !dados ? (
          <div className="card empty" role="alert">
            <p>{apiMessage(erro, "Não foi possível carregar o relatório. Tente novamente.")}</p>
            {foraDoPlano(erro) && <Link href="/pages/assinatura" className="btn pri" style={{ marginTop: 18 }}>Ver planos</Link>}
          </div>
        )
          : !recorte || !t ? <p className="list-n" role="status">Carregando relatório…</p>
            : (
              <div className={`rr${dados ? "" : " velho"}`} aria-busy={!dados}>
                <div>
                  <div className="kpis seis">
                    <div className="card kpi"><p className="kpi-l"><Users className="i" aria-hidden="true" />Membros hoje</p><p className="kpi-v">{num(t.membros)}</p><p className="kpi-s">{t.congregados > 0 && `${num(t.congregados)} ${t.congregados === 1 ? "é congregado" : "são congregados"} · `}{t.cadastros === 1 ? "1 cadastro" : `${num(t.cadastros)} cadastros`} no período</p></div>
                    <div className="card kpi"><p className="kpi-l"><UserPlus className="i" aria-hidden="true" />Visitantes</p><p className="kpi-v">{num(t.visitantes)}</p><p className="kpi-s">{comparar(t.visitantes, t.visitantes_antes, num)}</p></div>
                    <div className="card kpi"><p className="kpi-l"><UserCheck className="i" aria-hidden="true" />Viraram membros</p><p className="kpi-v">{num(t.viraram_membros)}</p><p className="kpi-s">{t.visitantes ? `${pctDe(t.viraram_membros, t.visitantes)}% dos visitantes` : "Nenhum visitante no período"}</p></div>
                    <div className="card kpi ent"><p className="kpi-l"><ArrowDownLeft className="i" aria-hidden="true" />Entradas</p><p className="kpi-v">{brl(t.entradas)}</p><p className="kpi-s">{comparar(t.entradas, t.entradas_antes, brl)}</p></div>
                    <div className="card kpi sai"><p className="kpi-l"><ArrowUpRight className="i" aria-hidden="true" />Saídas</p><p className="kpi-v">{brl(t.saidas)}</p><p className="kpi-s">{comparar(t.saidas, t.saidas_antes, brl)}</p></div>
                    <div className="card kpi res"><p className="kpi-l"><Scale className="i" aria-hidden="true" />Resultado</p><p className="kpi-v">{brl(t.entradas - t.saidas)}</p><p className="kpi-s">Entradas menos saídas</p></div>
                  </div>
                  <p className="list-n" style={{ marginTop: 10 }}>Comparado com {brDate(recorte.periodo.anterior.de)} – {brDate(recorte.periodo.anterior.ate)}.</p>
                </div>

                {pontos.length > 0 && (
                  <section className="card" style={{ padding: 22 }} aria-label="Pontos de atenção">
                    <h2 className="sec-t"><span className="fx-ico av-am" aria-hidden="true"><TriangleAlert className="i" /></span>Pontos de atenção</h2>
                    <ul className="rr-pts">
                      {(todos ? pontos : pontos.slice(0, POUCOS)).map((x) => (
                        <li key={x.id_igreja}>{!escolhida && <button type="button" onClick={() => abrir(x.id_igreja)}>{x.igreja}</button>}<div>{x.textos.map((texto) => <p key={texto}>{texto}</p>)}</div></li>
                      ))}
                    </ul>
                    {pontos.length > POUCOS && <button type="button" className="more" style={{ marginTop: 12 }} onClick={() => setTodos((v) => !v)}>{todos ? "Mostrar menos" : `Mostrar mais ${pontos.length - POUCOS}`}</button>}
                  </section>
                )}

                {recorte.igrejas.length > 1 && <TabelaIgrejas igrejas={recorte.igrejas} total={t} onAbrir={abrir} />}

                {t.meses.length > 1 && (
                  <div className="grid2">
                    <Colunas titulo="Entradas e saídas por mês" meses={t.meses.map((m) => m.mes)} formato={reais} eixo={eixoReais} minimo={10_000}
                      series={[{ nome: "Entradas", cor: "ent", valores: t.meses.map((m) => Number(m.entradas)) }, { nome: "Saídas", cor: "sai", valores: t.meses.map((m) => Number(m.saidas)) }]} />
                    <Colunas titulo="Visitantes e cadastros por mês" meses={t.meses.map((m) => m.mes)} formato={num} eixo={num} minimo={4}
                      series={[{ nome: "Visitantes", cor: "vis", valores: t.meses.map((m) => m.visitantes) }, { nome: "Cadastros de membros", cor: "cad", valores: t.meses.map((m) => m.cadastros) }]} />
                  </div>
                )}

                <div className="grid2">
                  <Categorias tipo="Entrada" itens={t.porEntrada} />
                  <Categorias tipo="Saída" itens={t.porSaida} />
                </div>

                <div className="grid2">
                  <Barras titulo="Idade dos membros" icone={Cake} tom="box" vazio="Nenhum membro cadastrado."
                    itens={t.membros ? FAIXAS.map(([k, nome]) => ({ nome, valor: num(t.faixas[k]), pct: pctDe(t.faixas[k], t.membros) })) : []} />
                  <Barras titulo="Do visitante ao membro" icone={Route} tom="box" vazio="Nenhum visitante no período."
                    itens={t.visitantes ? caminho(t).map((e) => ({ nome: e.nome, valor: num(e.n), pct: e.pct })) : []} />
                </div>

                <section className="card" style={{ padding: 22 }} aria-label="Atividades no período">
                  <h2 className="sec-t">Atividades no período</h2>
                  <dl className="rr-n">
                    {([
                      ["Eventos", t.eventos, ""],
                      ["Departamentos", t.departamentos, "hoje"],
                      ["Visitas a outras igrejas", t.visitas_feitas, escolhida ? `Recebidas: ${num(t.visitas_recebidas)}` : "confirmadas"],
                      ["Pedidos", t.pedidos, `Entregues: ${num(t.pedidos_entregues)} · Recusados: ${num(t.pedidos_recusados)}`],
                      ["Cartas", t.cartas, `De mudança: ${num(t.cartas_mudanca)}`],
                      ["Membros no app", t.no_app, `${pctDe(t.no_app, t.membros)}% dos membros`],
                    ] as const).map(([rotulo, n, nota]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{num(n)}{nota && <small>{nota}</small>}</dd></div>)}
                  </dl>
                </section>

                <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Membros que vieram por planilha contam em “Membros hoje”, mas não em “cadastros”: a igreja já tinha essas pessoas.</span></p>
              </div>
            )}
    </PageShell>
  );
}
