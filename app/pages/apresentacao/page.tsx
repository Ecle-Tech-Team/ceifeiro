"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, MapPin, Pause, Play, X } from "lucide-react";

import api from "@/app/api/api";
import { dateTile, untilLabel, whenShort } from "@/app/utils/date";
import iconeMarca from "@/public/marca/svg/ceifeiro-icone.svg";

interface Evento {
  id_evento: number;
  nome: string;
  data_inicio: string;
  horario_inicio: string;
  data_fim: string;
  horario_fim: string;
  local: string;
  is_global?: 0 | 1 | boolean;
}

interface Aviso {
  id_aviso: number;
  titulo: string;
  conteudo: string;
  data_criacao?: string;
  is_global?: 0 | 1 | boolean;
  tipo_aviso?: "matriz" | "local";
}

type Slide =
  | { tipo: "agenda" }
  | { tipo: "evento"; ev: Evento; pos: number }
  | { tipo: "aviso"; av: Aviso; pos: number }
  | { tipo: "vazio" };

const DURACAO = 10_000; // cada tela fica 10 s
const PASSO = 100;
const ATUALIZAR = 5 * 60_000; // recarrega eventos e avisos a cada 5 min
const MAX_AGENDA = 5;
const MAX_AVISOS = 6;

// Quanto maior o texto, menor a letra: "m" e "g" estão em .tv-* no ceifeiro.css.
const tamanho = (texto: string, medio: number, grande: number) => (texto.length > grande ? "g" : texto.length > medio ? "m" : undefined);

const daMatriz = (v?: 0 | 1 | boolean) => v === true || v === 1;
const tagEvento = (ev: Evento) => (daMatriz(ev.is_global) ? ["tag tag-mat", "Evento da Matriz"] : ["tag tag-loc", "Evento Local"]);
const tagAviso = (av: Aviso) => (av.tipo_aviso === "matriz" || daMatriz(av.is_global) ? ["tag tag-mat", "Aviso da Matriz"] : ["tag tag-loc", "Aviso Local"]);

// Ícones do design que não existem no lucide com o mesmo desenho.
const IconeIgreja = () => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /></svg>;
const IconeAviso = () => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></svg>;

export default function Apresentacao() {
  const [igreja, setIgreja] = useState("");
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [estado, setEstado] = useState<"carregando" | "ok" | "sem-sessao">("carregando");
  const [fechar, setFechar] = useState("/pages/inicio");
  // Tela atual e tempo decorrido nela, juntos para avançarem no mesmo passo.
  const [pos, setPos] = useState({ i: 0, t: 0 });
  const [tocando, setTocando] = useState(true);

  const carregar = useCallback(async () => {
    const id = sessionStorage.getItem("id_igreja");
    const matriz = sessionStorage.getItem("id_matriz");
    if (!id) return setEstado("sem-sessao");
    try {
      // Segundo parâmetro: a matriz da igreja, ou a própria igreja quando ela é a matriz.
      const idMatriz = matriz && matriz !== "null" && matriz !== "undefined" ? matriz : id;
      const { data } = await api.get(`/evento/semana/${id}/${idMatriz}`);
      setEventos(Array.isArray(data?.eventos) ? data.eventos : []);
      const lista: Aviso[] = Array.isArray(data?.avisos) ? data.avisos : [];
      setAvisos([...lista].sort((a, b) => String(b.data_criacao ?? "").localeCompare(String(a.data_criacao ?? ""))).slice(0, MAX_AVISOS));
      setEstado("ok");
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 401) setEstado("sem-sessao");
      else setEstado((e) => (e === "carregando" ? "ok" : e)); // sem rede: mantém o que já estava na tela
    }
  }, []);

  useEffect(() => {
    const cargo = sessionStorage.getItem("cargo") || "";
    setFechar(cargo.startsWith("Ceifeiro") ? "/pages/inicioMobile" : "/pages/inicio");
    const id = sessionStorage.getItem("id_igreja");
    if (id) api.get(`/igreja/${id}`).then(({ data }) => setIgreja(data?.nome || "")).catch(() => {});
    void carregar();
    const iv = setInterval(() => void carregar(), ATUALIZAR);
    return () => clearInterval(iv);
  }, [carregar]);

  const slides = useMemo<Slide[]>(() => {
    const lista: Slide[] = [];
    if (eventos.length) lista.push({ tipo: "agenda" });
    eventos.forEach((ev, k) => lista.push({ tipo: "evento", ev, pos: k + 1 }));
    avisos.forEach((av, k) => lista.push({ tipo: "aviso", av, pos: k + 1 }));
    return lista.length ? lista : [{ tipo: "vazio" }];
  }, [eventos, avisos]);

  const total = slides.length;
  const i = pos.i % total;
  const t = pos.t;
  const atual = slides[i];
  const ir = useCallback((k: number) => setPos({ i: ((k % total) + total) % total, t: 0 }), [total]);

  // Avança sozinho; pausado, a barra fica parada.
  useEffect(() => {
    if (!tocando || total < 2) return;
    const iv = setInterval(() => {
      setPos((p) => (p.t + PASSO < DURACAO ? { i: p.i, t: p.t + PASSO } : { i: (p.i + 1) % total, t: 0 }));
    }, PASSO);
    return () => clearInterval(iv);
  }, [tocando, total]);

  // Controle pelo teclado (controle remoto/teclado da TV): setas, espaço e F para tela cheia.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(i + 1);
      else if (e.key === "ArrowLeft") ir(i - 1);
      else if (e.key === " ") { e.preventDefault(); setTocando((v) => !v); }
      else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, ir]);

  const secao = atual.tipo === "agenda" ? "Agenda"
    : atual.tipo === "evento" ? `Evento ${atual.pos} de ${eventos.length}`
    : atual.tipo === "aviso" ? `Aviso ${atual.pos} de ${avisos.length}`
    : "Agenda";

  return (
    <main className="tv">
      <header className="tv-top">
        <div className="tv-brand">
          <Image className="tv-logo" src={iconeMarca} alt="Ceifeiro" width={72} height={72} />
          <span className="tv-ig">{igreja}</span>
        </div>
        <div className="tv-r">
          <span className="tv-sec">{secao}</span>
          <Link href={fechar} className="tv-x" aria-label="Fechar apresentação"><X className="i" aria-hidden="true" /></Link>
        </div>
      </header>

      {estado === "sem-sessao" ? (
        <section className="tv-slide tv-aviso" aria-live="polite">
          <span className="tv-ico" aria-hidden="true"><IconeAviso /></span>
          <h1 className="tv-av-t">Entre no sistema</h1>
          <p className="tv-av-x">A apresentação mostra os eventos e avisos da sua igreja. <Link href="/pages/login" style={{ color: "#2D6A4F", textDecoration: "underline" }}>Fazer login</Link></p>
        </section>
      ) : estado === "carregando" ? (
        <section className="tv-slide tv-aviso" aria-live="polite"><p className="tv-av-x">Carregando…</p></section>
      ) : atual.tipo === "agenda" ? (
        <section className="tv-slide tv-agenda" aria-live="polite">
          <h1 className="tv-h1">Agenda da semana</h1>
          <div className="tv-rows" data-n={Math.min(eventos.length, MAX_AGENDA + 1)}>
            {eventos.slice(0, MAX_AGENDA).map((ev) => {
              const d = dateTile(ev.data_inicio);
              return (
                <div key={ev.id_evento} className="tv-row">
                  <div className="dtile"><b>{d.dia}</b><small>{d.mes}</small></div>
                  <div className="tv-row-b">
                    <p className="tv-row-n">{ev.nome}</p>
                    <p className="tv-row-m">{whenShort(ev.data_inicio, ev.horario_inicio, ev.data_fim, ev.horario_fim)} · {ev.local}</p>
                  </div>
                </div>
              );
            })}
            {eventos.length > MAX_AGENDA && <p className="tv-mais">e mais {eventos.length - MAX_AGENDA} {eventos.length - MAX_AGENDA === 1 ? "evento" : "eventos"} nas próximas telas</p>}
          </div>
        </section>
      ) : atual.tipo === "evento" ? (
        (() => {
          const { ev } = atual;
          const d = dateTile(ev.data_inicio);
          const [cls, rotulo] = tagEvento(ev);
          return (
            <section className="tv-slide tv-evento" aria-live="polite">
              <div className="dtile tv-dt"><b>{d.dia}</b><small>{d.mes}</small></div>
              <div className="tv-ev-b">
                <div className="tv-chips"><span className={cls}>{rotulo}</span><span className="tv-pill">{untilLabel(ev.data_inicio, ev.data_fim)}</span></div>
                <h1 className="tv-nome" data-tam={tamanho(ev.nome, 40, 80)}>{ev.nome}</h1>
                <p className="tv-meta"><Clock className="i" aria-hidden="true" /><span>{whenShort(ev.data_inicio, ev.horario_inicio, ev.data_fim, ev.horario_fim)}</span></p>
                <p className="tv-meta"><MapPin className="i" aria-hidden="true" /><span>{ev.local}</span></p>
              </div>
            </section>
          );
        })()
      ) : atual.tipo === "aviso" ? (
        (() => {
          const { av } = atual;
          const [cls, rotulo] = tagAviso(av);
          return (
            <section className="tv-slide tv-aviso" aria-live="polite">
              <div className="tv-chips"><span className="tv-ico" aria-hidden="true"><IconeAviso /></span><span className={cls}>{rotulo}</span></div>
              <h1 className="tv-av-t" data-tam={tamanho(av.titulo, 50, 100)}>{av.titulo}</h1>
              <p className="tv-av-x" data-tam={tamanho(av.conteudo, 160, 320)}>{av.conteudo}</p>
            </section>
          );
        })()
      ) : (
        <section className="tv-slide tv-aviso" aria-live="polite">
          <span className="tv-ico" aria-hidden="true"><IconeIgreja /></span>
          <h1 className="tv-av-t">Nada programado para os próximos dias</h1>
          <p className="tv-av-x">Os eventos dos próximos 7 dias e os avisos da igreja aparecem aqui.</p>
        </section>
      )}

      <footer className="tv-foot">
        <div className="tv-prog" aria-hidden="true">
          {slides.map((_, k) => (
            <span key={k} className="tv-seg"><i style={{ width: k < i ? "100%" : k === i ? `${total < 2 ? 100 : (t / DURACAO) * 100}%` : "0%" }} /></span>
          ))}
        </div>
        <div className="tv-ctl">
          <button type="button" aria-label="Tela anterior" onClick={() => ir(i - 1)}><ChevronLeft className="i" aria-hidden="true" /></button>
          <button type="button" aria-label={tocando ? "Pausar" : "Continuar"} onClick={() => setTocando((v) => !v)}>
            {tocando ? <Pause className="i" aria-hidden="true" /> : <Play className="i" aria-hidden="true" />}
          </button>
          <button type="button" aria-label="Próxima tela" onClick={() => ir(i + 1)}><ChevronRight className="i" aria-hidden="true" /></button>
        </div>
      </footer>
    </main>
  );
}
