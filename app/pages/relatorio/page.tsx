"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Church, Download, Info, Lock, Scale } from "lucide-react";

import { useAssinatura } from "@/app/components/assinatura/AssinaturaAviso";
import { Categorias } from "@/app/components/relatorio/Barras";
import ExportarRelatorio, { type Lancamento } from "@/app/components/relatorio/Exportar";
import { FiltroPeriodo, usePeriodo } from "@/app/components/relatorio/FiltroPeriodo";
import { fatias } from "@/app/components/relatorio/fatias";
import { PageShell } from "@/app/components/ui/PageParts";
import { brl, cents } from "@/app/utils/money";
import { useDados, useLista } from "@/app/api/dados";
import { statusDe } from "@/app/api/fila";
import { rotas } from "@/app/api/rotas";
import { useSessao } from "@/app/utils/sessao";

type Entry = Lancamento;
const porCategoria = (lista: Entry[]) => fatias(lista.map((e) => [e.categoria, cents(e.valor)] as const));

export default function Relatorio() {
  const sessao = useSessao();
  const { lista: entries, erro, carregando } = useLista<Entry>(rotas.financas(sessao));
  const estado = statusDe(erro) === 403 ? "sem-acesso" : erro ? "erro" : carregando ? "carregando" : "ok";
  const igrejaNome = useDados<{ nome?: string }>(rotas.igreja(sessao)).dados?.nome ?? "";
  const emitidoPor = sessao?.nome ?? "";
  const temFiliais = !!useAssinatura()?.uso?.filiais;
  const p = usePeriodo("mes");
  const { de, ate } = p;
  const [exportando, setExportando] = useState(false);

  const resumo = useMemo(() => {
    const noPeriodo = entries.filter((e) => { const d = String(e.data).slice(0, 10); return (!de || d >= de) && (!ate || d <= ate); });
    const ent = noPeriodo.filter((e) => e.tipo === "Entrada");
    const sai = noPeriodo.filter((e) => e.tipo === "Saída");
    const soma = (l: Entry[]) => l.reduce((t, e) => t + cents(e.valor), 0n);
    const lancamentos = [...noPeriodo].sort((a, b) => String(a.data).localeCompare(String(b.data)) || a.id_financas - b.id_financas);
    return { vazio: noPeriodo.length === 0, ent: soma(ent), sai: soma(sai), catsE: porCategoria(ent), catsS: porCategoria(sai), lancamentos };
  }, [entries, de, ate]);

  return (
    <PageShell
      crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Financeiro", href: "/pages/financeiro" }, { label: "Relatório" }]}
      title="Relatório financeiro"
      titleAside={estado === "sem-acesso" ? undefined : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {sessao?.cargo === "Pastor Matriz" && temFiliais && <Link href="/pages/relatorioRede" className="btn" style={{ minHeight: 48 }}><Church className="i s20" aria-hidden="true" />Relatório da rede</Link>}
          <button type="button" className="btn" style={{ minHeight: 48 }} disabled={estado !== "ok" || resumo.vazio} onClick={() => setExportando(true)}>
            <Download className="i s20" aria-hidden="true" />Exportar
          </button>
        </div>
      )}
      after={estado === "ok" && !resumo.vazio ? (
        <ExportarRelatorio
          open={exportando}
          onClose={() => setExportando(false)}
          dados={{ igreja: igrejaNome, emitidoPor, perNome: p.nome, de, ate, ent: resumo.ent, sai: resumo.sai, catsE: resumo.catsE, catsS: resumo.catsS, lancamentos: resumo.lancamentos }}
        />
      ) : undefined}
    >
      <p style={{ marginTop: -16, fontSize: 16, color: "#64748b" }}>Resumo dos lançamentos da sua igreja no período.</p>

      {estado === "sem-acesso" ? (
        <div className="card empty"><Lock className="i s32" style={{ margin: "0 auto 12px", color: "#2D6A4F" }} aria-hidden="true" /><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Acesso restrito</h3><p style={{ marginTop: 6 }}>Somente pastores acessam o relatório financeiro.</p></div>
      ) : estado === "erro" ? (
        <div className="card empty" role="alert">Não foi possível carregar o relatório. Tente novamente.</div>
      ) : (
        <>
          <FiltroPeriodo opcoes={["mes", "ant", "ano", "custom"]} p={p} />

          <div className="kpis">
            <div className="card kpi ent"><p className="kpi-l"><ArrowDownLeft className="i" aria-hidden="true" />Entradas</p><p className="kpi-v">{brl(resumo.ent)}</p></div>
            <div className="card kpi sai"><p className="kpi-l"><ArrowUpRight className="i" aria-hidden="true" />Saídas</p><p className="kpi-v">{brl(resumo.sai)}</p></div>
            <div className="card kpi res"><p className="kpi-l"><Scale className="i" aria-hidden="true" />Resultado do período</p><p className="kpi-v">{brl(resumo.ent - resumo.sai)}</p></div>
          </div>

          {estado === "carregando" ? (
            <p className="list-n" role="status">Carregando relatório…</p>
          ) : resumo.vazio ? (
            <div className="card empty"><h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Nenhum lançamento neste período</h3><p style={{ marginTop: 6 }}>Escolha outro período para ver o resumo.</p></div>
          ) : (
            <div className="grid2">
              <Categorias tipo="Entrada" itens={resumo.catsE} />
              <Categorias tipo="Saída" itens={resumo.catsS} />
            </div>
          )}

          {sessao?.id_matriz && <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>O pastor da matriz vê os totais do financeiro da sua igreja, por mês e por categoria. Lançamentos, descrições e nomes ficam só com vocês.</span></p>}
        </>
      )}
    </PageShell>
  );
}
