"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Cake, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";

import { PageShell } from "@/app/components/ui/PageParts";
import { buscarAniversariantes, cartoes, MESES, pessoas, type Aniversariante, type Cartao } from "@/app/components/aniversariantes/aniversario";

// Botão de parabenizar: abre o WhatsApp com a mensagem pronta; sem celular, fica desativado.
function Parabenizar({ c, destaque = false }: { c: Cartao; destaque?: boolean }) {
  if (!c.whatsapp) {
    return (
      <span className={`btn${destaque ? " pri" : ""}`} aria-disabled="true" title="Sem celular cadastrado">
        <MessageCircle className="i s18" aria-hidden="true" /><span>Sem celular</span>
      </span>
    );
  }
  return (
    <a className={`btn${destaque ? " pri" : ""}`} href={c.whatsapp} target="_blank" rel="noopener noreferrer"
      aria-label={`Parabenizar ${c.nome} no WhatsApp`}>
      <MessageCircle className={`i ${destaque ? "s20" : "s18"}`} aria-hidden="true" />
      <span>{destaque ? "Parabenizar no WhatsApp" : "Parabenizar"}</span>
    </a>
  );
}

function Linha({ c }: { c: Cartao }) {
  return (
    <div className={`card bd${c.quando === "pass" ? " past" : ""}`}>
      <span className="bd-d" aria-hidden="true">{c.dia}<small>{c.mesCurto}</small></span>
      <div>
        <p className="bd-n">{c.nome}</p>
        <p className="bd-s">{c.sub}{c.departamento && <span className="tag tag-loc">{c.departamento}</span>}</p>
      </div>
      <Parabenizar c={c} />
    </div>
  );
}

export default function AniversariantesPage() {
  const [ref, setRef] = useState(() => { const h = new Date(); return { ano: h.getFullYear(), mes: h.getMonth() }; });
  const [lista, setLista] = useState<Aniversariante[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    setLista(null); setErro(false);
    buscarAniversariantes(ref.mes)
      .then((dados) => { if (vivo) setLista(dados); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [ref.mes]);

  const mover = (passo: number) => setRef(({ ano, mes }) => {
    const n = mes + passo;
    return { ano: ano + Math.floor(n / 12), mes: ((n % 12) + 12) % 12 };
  });

  const hoje = new Date();
  const atual = ref.ano === hoje.getFullYear() && ref.mes === hoje.getMonth();
  const todos = useMemo(() => cartoes(lista ?? [], ref.ano, ref.mes), [lista, ref.ano, ref.mes]);
  const deHoje = atual ? todos.filter((c) => c.quando === "hoje") : [];
  const proximos = atual ? todos.filter((c) => c.quando === "prox") : todos;
  const passaram = atual ? todos.filter((c) => c.quando === "pass") : [];
  const mesNome = MESES[ref.mes];

  return (
    <PageShell
      crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Membros", href: "/pages/membros" }, { label: "Aniversariantes" }]}
      title="Aniversariantes"
      titleAside={(
        <div className="mes-nav">
          <button type="button" className="btn-icon" aria-label="Mês anterior" onClick={() => mover(-1)}><ChevronLeft className="i s20" aria-hidden="true" /></button>
          <b aria-live="polite">{mesNome[0].toUpperCase() + mesNome.slice(1)} de {ref.ano}</b>
          <button type="button" className="btn-icon" aria-label="Próximo mês" onClick={() => mover(1)}><ChevronRight className="i s20" aria-hidden="true" /></button>
        </div>
      )}
    >
      <p style={{ marginTop: -16, fontSize: 16, color: "#64748b" }}>Membros que fazem aniversário no mês. Parabenize pelo WhatsApp direto daqui.</p>

      {erro ? (
        <div className="card empty" role="alert"><p>Não foi possível carregar os aniversariantes. Tente de novo em instantes.</p></div>
      ) : lista === null ? (
        <p className="list-n">Carregando…</p>
      ) : todos.length === 0 ? (
        <div className="card empty">
          <div className="bd-vazio" aria-hidden="true"><Cake className="i s32" /></div>
          <h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Nenhum aniversariante em {mesNome}</h3>
          <p style={{ marginTop: 6 }}>Confira o próximo mês ou complete a data de nascimento dos membros.</p>
        </div>
      ) : (
        <>
          {deHoje.map((c) => (
            <div key={c.id_membro} className="card bd-hoje">
              <span className="bd-d" aria-hidden="true">{c.dia}<small>{c.mesCurto}</small></span>
              <div>
                <p className="ed-l" style={{ color: "#22503C" }}>Hoje</p>
                <p className="bd-n">{c.nome}</p>
                <p className="bd-s">{c.sub}{c.departamento && <span className="tag tag-loc">{c.departamento}</span>}</p>
              </div>
              <Parabenizar c={c} destaque />
            </div>
          ))}

          {proximos.length > 0 && (
            <section aria-labelledby="an-px">
              <div className="sec-h"><h2 id="an-px" className="sec-t">{atual ? "Próximos dias" : `Aniversariantes de ${mesNome}`}</h2><span className="list-n">{pessoas(proximos.length)}</span></div>
              <div className="bd-list" style={{ marginTop: 14 }}>{proximos.map((c) => <Linha key={c.id_membro} c={c} />)}</div>
            </section>
          )}

          {passaram.length > 0 && (
            <section aria-labelledby="an-ps">
              <div className="sec-h"><h2 id="an-ps" className="sec-t">Já passaram</h2><span className="list-n">{pessoas(passaram.length)}</span></div>
              <div className="bd-list" style={{ marginTop: 14 }}>{passaram.map((c) => <Linha key={c.id_membro} c={c} />)}</div>
            </section>
          )}
        </>
      )}
    </PageShell>
  );
}
