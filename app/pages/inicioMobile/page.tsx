"use client";
import React from "react";
import Link from "next/link";
import { Calendar, CalendarCheck, ChevronRight, Package, Users } from "lucide-react";

import { MobileShell } from "@/app/components/mobile/MobileParts";
import { useDados, useTotal } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";
import { useSessao } from "@/app/utils/sessao";

const numero = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR"));

function Mais({ href }: { href: string }) {
  return <Link href={href}>Ver detalhes<ChevronRight className="i s18" aria-hidden="true" /></Link>;
}

export default function InicioMobile() {
  const sessao = useSessao();
  const saudacao = sessao ? `A Paz ${sessao.cargo} ${sessao.nome.trim().split(/\s+/)[0]}!`.replace(/\s+/g, " ") : "";
  const { dados } = useDados<{ itens?: { status: string }[]; visitas?: { status: string }[] }>(rotas.minhasEscalas);
  const itens = dados?.itens ?? [], visitas = dados?.visitas ?? [];
  const escalas = dados && { pend: itens.filter((i) => i.status === "pend").length + visitas.filter((v) => v.status === "sem").length, total: itens.length + visitas.length };
  const t = {
    eventos: useTotal(rotas.total.eventos(sessao)), visitantes: useTotal(rotas.total.visitantes(sessao)), entregues: useTotal(rotas.total.entregues(sessao)),
    andamento: useTotal(rotas.total.andamento(sessao)), recusados: useTotal(rotas.total.recusados(sessao)), pedidos: useTotal(rotas.total.pedidos(sessao)),
  };

  return (
    <MobileShell aba="inicio">
      <section style={{ borderRadius: 12, background: "#2D6A4F", padding: 20, color: "#fff" }}>
        <h1 className="t1" style={{ fontSize: 24 }}>{saudacao}</h1>
        <p style={{ marginTop: 8, fontSize: 16, lineHeight: 1.35 }}>Veja as principais informações sobre a sua igreja:</p>
      </section>

      <div className="card mc">
        <h4><CalendarCheck className="i" style={{ color: "#2D6A4F" }} aria-hidden="true" />Minhas escalas</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "4px 12px" }}>
          <div><p className="l">Esperando sua resposta</p><p className="v">{escalas ? escalas.pend : "—"}</p></div>
          <div><p className="l">Próximos cultos e visitas</p><p className="v">{escalas ? escalas.total : "—"}</p></div>
        </div>
        <Mais href="/pages/escalasMobile" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
        <div className="card mc">
          <h4><Calendar className="i" style={{ color: "#2D6A4F" }} aria-hidden="true" />Eventos</h4>
          <p className="l">Eventos Totais</p><p className="v">{numero(t.eventos)}</p>
          <Mais href="/pages/eventosMobile" />
        </div>
        <div className="card mc">
          <h4><Users className="i" style={{ color: "#2D6A4F" }} aria-hidden="true" />Visitantes</h4>
          <p className="l">Visitantes Totais</p><p className="v">{numero(t.visitantes)}</p>
          <Mais href="/pages/visitantesMobile" />
        </div>
      </div>

      <div className="card mc">
        <h4><Package className="i" style={{ color: "#2D6A4F" }} aria-hidden="true" />Pedidos</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "4px 12px" }}>
          <div><p className="l">Entregues</p><p className="v">{numero(t.entregues)}</p></div>
          <div><p className="l">Em Andamento</p><p className="v">{numero(t.andamento)}</p></div>
          <div><p className="l">Recusados</p><p className="v">{numero(t.recusados)}</p></div>
          <div><p className="l">Pedidos Totais</p><p className="v">{numero(t.pedidos)}</p></div>
        </div>
        <Mais href="/pages/pedidosMobile" />
      </div>

      <div className="card" style={{ background: "#2D6A4F", borderColor: "#2D6A4F", color: "#fff" }}>
        <h4 className="t1" style={{ fontSize: 20 }}>Acompanhe o Projeto</h4>
        <p style={{ marginTop: 6, fontSize: 14, lineHeight: 1.4 }}>Siga-nos nas redes sociais e saiba mais sobre os próximos passos do Ceifeiro!</p>
        <a href="https://www.instagram.com/obreirodigital/" target="_blank" rel="noopener noreferrer"
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", marginTop: 14, minHeight: 44, padding: "0 20px", borderRadius: 12, background: "#fff", color: "#2D6A4F", fontSize: 15 }}>
          Acesse Já
        </a>
      </div>
    </MobileShell>
  );
}
