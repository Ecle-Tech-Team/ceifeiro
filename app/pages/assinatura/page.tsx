"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, CreditCard, ExternalLink, Info, XCircle } from "lucide-react";

import api from "@/app/api/api";
import { PageShell } from "@/app/components/ui/PageParts";
import { ConfirmDialog } from "@/app/components/ui/Modal";
import { avisoDeLimite, dataBr, recarregarAssinatura, useAssinatura, type Assinatura } from "@/app/components/assinatura/AssinaturaAviso";
import { brDate } from "@/app/utils/date";
import { brl, cents } from "@/app/utils/money";

type Plano = {
  codigo: string; nome: string; descricao: string; preco_mensal: string;
  max_filiais: number | null; max_membros: number | null; suporte: string | null;
  recursos: { t: string; breve: boolean }[];
};

// Limites do plano, em linhas do card. null = sem limite.
const igrejas = (n: number | null) => (n === null ? "Matriz + filiais ilimitadas" : n === 0 ? "1 igreja" : `Matriz + até ${n} ${n === 1 ? "filial" : "filiais"}`);
const membros = (n: number | null) => (n === null ? "Membros ilimitados" : `Até ${n.toLocaleString("pt-BR")} membros`);

// Por que o plano não comporta a igreja hoje (null = comporta).
function foraDoPlano(p: Plano, uso: Assinatura["uso"]) {
  if (!uso) return null;
  if (p.max_filiais !== null && uso.filiais > p.max_filiais) {
    return p.max_filiais === 0 ? `Sua igreja tem ${uso.filiais} ${uso.filiais === 1 ? "filial" : "filiais"}.` : `Sua igreja tem ${uso.filiais} filiais.`;
  }
  if (p.max_membros !== null && uso.membros > p.max_membros) return `Sua rede tem ${uso.membros.toLocaleString("pt-BR")} membros.`;
  return null;
}

// Uso de um limite do plano: barra quando há limite, texto quando não há.
function Medidor({ rotulo, usado, max, unica }: { rotulo: string; usado: number; max: number | null; unica?: boolean }) {
  const n = usado.toLocaleString("pt-BR");
  if (max === null) return <div className="ass-uso-i"><span>{rotulo}</span><b>{n}</b><small>sem limite</small></div>;
  if (max === 0 && unica) return <div className="ass-uso-i"><span>{rotulo}</span><b>{n}</b><small>plano para uma igreja só</small></div>;
  const pct = Math.min(100, Math.round((usado / max) * 100));
  const tom = usado >= max ? " dng" : pct >= 90 ? " warn" : "";
  return (
    <div className={`ass-uso-i${tom}`}>
      <span>{rotulo}</span>
      <b>{n} <small>de {max.toLocaleString("pt-BR")}</small></b>
      <div className="ass-uso-b" role="meter" aria-label={rotulo} aria-valuemin={0} aria-valuemax={max} aria-valuenow={usado}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
type Fatura = { id: string; valor: string; vencimento: string; status: string; pago_em: string | null; url: string | null };

const ROTULO: Record<string, [string, string]> = {
  teste: ["Teste grátis", "tag tag-loc"],
  ativa: ["Ativa", "tag tag-ok"],
  atrasada: ["Pagamento em atraso", "tag tag-and"],
  cancelada: ["Cancelada", "tag tag-rec"],
  cortesia: ["Cortesia", "tag tag-loc"],
};

// Situação de cada fatura no Asaas, em português.
const FATURA: Record<string, [string, string]> = {
  PENDING: ["Aguardando pagamento", "tag tag-and"],
  OVERDUE: ["Vencida", "tag tag-rec"],
  CONFIRMED: ["Paga", "tag tag-ok"],
  RECEIVED: ["Paga", "tag tag-ok"],
  RECEIVED_IN_CASH: ["Paga", "tag tag-ok"],
  REFUNDED: ["Estornada", "tag tag-loc"],
};
const aberta = (f: Fatura) => f.status === "PENDING" || f.status === "OVERDUE";

// O que está valendo agora, em uma frase.
function resumo(a: Assinatura) {
  if (a.acesso === "leitura") {
    if (a.motivo === "teste_fim") return "O teste grátis acabou. Escolha um plano e pague a fatura para voltar a criar e editar.";
    if (a.motivo === "cancelada") return "A assinatura foi cancelada. O sistema está em modo só leitura.";
    return "O pagamento está pendente. O sistema está em modo só leitura até a fatura ser paga.";
  }
  if (a.acesso === "aviso") return `O pagamento está em atraso. Pague até ${dataBr(a.limite)} para não passar ao modo só leitura.`;
  if (a.motivo === "teste") {
    return a.contratada
      ? `Seu teste grátis vai até ${dataBr(a.limite)}. A primeira fatura vence no fim do teste; pagando antes, o plano já fica ativo.`
      : `Seu teste grátis vai até ${dataBr(a.limite)}. Depois disso, o sistema fica em modo só leitura até você escolher um plano.`;
  }
  if (a.motivo === "cancelada") return `A assinatura foi cancelada. O acesso continua até ${dataBr(a.limite)}.`;
  if (a.motivo === "cortesia") return "Sua igreja tem acesso livre ao Ceifeiro, sem cobrança.";
  if (a.motivo === "ativa") return a.periodo_fim ? `Assinatura em dia. O período pago vai até ${dataBr(a.periodo_fim)}.` : "Assinatura em dia.";
  return "Sua igreja tem acesso completo ao Ceifeiro.";
}

const mensagem = (error: unknown) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || "Não foi possível concluir. Tente de novo em instantes.";

export default function AssinaturaPage() {
  const assinatura = useAssinatura();
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);

  useEffect(() => {
    api.get<Plano[]>("/assinatura/planos").then(({ data }) => setPlanos(Array.isArray(data) ? data : [])).catch(() => setPlanos([]));
  }, []);

  const carregarFaturas = useCallback(() => {
    api.get<Fatura[]>("/assinatura/faturas").then(({ data }) => setFaturas(Array.isArray(data) ? data : [])).catch(() => setFaturas([]));
  }, []);
  const gerencia = !!assinatura?.gerencia;
  const contratada = !!assinatura?.contratada;
  useEffect(() => { if (gerencia && contratada) carregarFaturas(); else setFaturas([]); }, [gerencia, contratada, carregarFaturas]);

  // Volta do pagamento (outra aba ou o mesmo navegador): relê a situação e as faturas.
  useEffect(() => {
    const onFoco = () => { recarregarAssinatura(); if (gerencia && contratada) carregarFaturas(); };
    window.addEventListener("focus", onFoco);
    return () => window.removeEventListener("focus", onFoco);
  }, [gerencia, contratada, carregarFaturas]);

  async function assinar(plano: Plano) {
    setErro(""); setAviso(""); setOcupado(plano.codigo);
    try {
      const { data } = await api.post<{ url: string | null; acao: "contratada" | "troca" | "mantida" }>("/assinatura/checkout", { plano: plano.codigo });
      recarregarAssinatura();
      carregarFaturas();
      if (data?.acao === "mantida") setAviso(`Troca desfeita. Você continua no plano ${plano.nome}, e a fatura em aberto voltou ao valor dele.`);
      else if (data?.url) window.location.assign(data.url);
      else setAviso(`Plano ${plano.nome} escolhido. Ele passa a valer quando a fatura for paga; ela aparece aqui em instantes.`);
    } catch (error) {
      setErro(mensagem(error));
    } finally { setOcupado(null); }
  }

  async function cancelar() {
    setErro(""); setAviso(""); setOcupado("cancelar");
    try {
      await api.post("/assinatura/cancelar");
      setConfirmarCancelar(false);
      setAviso("Assinatura cancelada. Nenhuma nova fatura será gerada.");
      recarregarAssinatura();
    } catch (error) {
      setConfirmarCancelar(false);
      setErro(mensagem(error));
    } finally { setOcupado(null); }
  }

  const [rotulo, classe] = (assinatura?.status && ROTULO[assinatura.status]) || ["Sem assinatura", "tag tag-loc"];
  const podeAssinar = gerencia && assinatura?.status !== "cortesia";
  const pendente = faturas.find(aberta);

  return (
    <PageShell crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Assinatura" }]} title="Assinatura">
      <p style={{ marginTop: -16, fontSize: 16, color: "#64748b" }}>A assinatura da matriz vale também para todas as filiais.</p>

      {erro && <div className="ass-bar dng" role="alert"><XCircle className="i" aria-hidden="true" /><p>{erro}</p></div>}
      {aviso && <div className="ass-bar" role="status"><Info className="i" aria-hidden="true" /><p>{aviso}</p></div>}

      <section className="card ass-status" aria-label="Situação da assinatura">
        {!assinatura ? (
          <p className="list-n">Carregando…</p>
        ) : (
          <>
            <div className="ass-status-h">
              <span className="fx-ico box" aria-hidden="true"><CreditCard className="i" /></span>
              <div>
                <h2 className="sec-t">{assinatura.plano ? `Plano ${assinatura.plano.nome}` : "Situação"}</h2>
                <span className={classe}>{rotulo}</span>
              </div>
            </div>
            <p className="ass-status-t">{resumo(assinatura)}</p>
            {assinatura.plano_pendente && (
              <p className="ass-status-t ass-pendente">
                {assinatura.plano
                  ? <>Troca para o plano <b>{assinatura.plano_pendente.nome}</b> pedida. Até a fatura de {brl(cents(assinatura.plano_pendente.preco_mensal))} ser paga, vale o plano {assinatura.plano.nome}.</>
                  : <>Plano escolhido: <b>{assinatura.plano_pendente.nome}</b>. Ele passa a valer quando a fatura de {brl(cents(assinatura.plano_pendente.preco_mensal))} for paga.</>}
              </p>
            )}
            {pendente?.url && (
              <div className="ass-acoes">
                <a className="btn pri" href={pendente.url}>Pagar fatura de {brl(cents(pendente.valor))}<ExternalLink className="i" aria-hidden="true" /></a>
                <span className="list-n">Pix, boleto ou cartão. A confirmação chega em alguns minutos.</span>
              </div>
            )}
            {assinatura.uso && (
              <div className="ass-uso" aria-label="Uso do plano">
                <Medidor rotulo="Filiais" usado={assinatura.uso.filiais} max={assinatura.limites?.max_filiais ?? null} unica />
                <Medidor rotulo="Membros na rede" usado={assinatura.uso.membros} max={assinatura.limites?.max_membros ?? null} />
              </div>
            )}
            {(() => {
              const limite = avisoDeLimite(assinatura);
              if (limite) return <p className={`ass-status-t ass-limite${limite.cheio ? " cheio" : ""}`}>{limite.texto}</p>;
              if (assinatura.status === "teste" && !assinatura.limites) return <p className="list-n">No teste grátis não há limite. Depois, vale o limite do plano escolhido.</p>;
              return null;
            })()}
            {!gerencia && <p className="ass-status-t" style={{ color: "#64748b" }}>Só o pastor da matriz contrata, troca ou cancela a assinatura.</p>}
          </>
        )}
      </section>

      <section aria-label="Planos">
        <h2 className="sec-t" style={{ marginBottom: 6 }}>Planos</h2>
        <p className="list-n" style={{ marginBottom: 16 }}>Todo plano tem o sistema completo. O que muda é quantas igrejas e membros cabem, as funções de rede e o suporte.</p>
        <div className="planos">
          {planos.map((p) => {
            const pendente = assinatura?.plano_pendente;
            const atual = contratada && assinatura?.plano?.codigo === p.codigo;
            const escolhido = contratada && pendente?.codigo === p.codigo;
            const fora = !atual && !escolhido ? foraDoPlano(p, assinatura?.uso ?? null) : null;
            return (
              <article key={p.codigo} className={`card plano${atual ? " atual" : ""}${escolhido ? " escolhido" : ""}`}>
                <h3>{p.nome}</h3>
                <p className="plano-d">{p.descricao}</p>
                <p className="plano-p"><b>{brl(cents(p.preco_mensal))}</b><span>/mês</span></p>
                <ul className="plano-limites">
                  <li><Check className="i" aria-hidden="true" />{igrejas(p.max_filiais)}</li>
                  <li><Check className="i" aria-hidden="true" />{membros(p.max_membros)}</li>
                  <li><Check className="i" aria-hidden="true" />Usuários ilimitados</li>
                </ul>
                <ul>
                  {p.recursos.map((r) => (
                    <li key={r.t} className={r.breve ? "breve" : undefined}>
                      <Check className="i" aria-hidden="true" />
                      <span>{r.t}{r.breve && <span className="tag tag-loc">Em breve</span>}</span>
                    </li>
                  ))}
                  {p.suporte && <li><Check className="i" aria-hidden="true" />{p.suporte}</li>}
                </ul>
                {escolhido ? (
                  <span className="btn full" aria-disabled="true">Aguardando pagamento</span>
                ) : atual && pendente ? (
                  <button type="button" className="btn full" disabled={!podeAssinar || ocupado !== null} onClick={() => void assinar(p)}>
                    {ocupado === p.codigo ? "Desfazendo…" : "Plano atual · manter este"}
                  </button>
                ) : atual ? (
                  <span className="btn full" aria-disabled="true">Plano atual</span>
                ) : fora ? (
                  <>
                    <p className="plano-fora">{fora} Este plano não comporta.</p>
                    <span className="btn full" aria-disabled="true">Pequeno para sua igreja</span>
                  </>
                ) : (
                  <button type="button" className="btn pri full" disabled={!podeAssinar || ocupado !== null} onClick={() => void assinar(p)}>
                    {ocupado === p.codigo ? "Abrindo…" : contratada ? "Trocar para este" : "Assinar"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
        {podeAssinar && !contratada && planos.length > 0 && (
          <p className="list-n" style={{ marginTop: 12 }}>Ao assinar, você vai para a fatura no Asaas e paga com Pix, boleto ou cartão. A cobrança se repete todo mês.</p>
        )}
        {podeAssinar && contratada && planos.length > 0 && (
          <p className="list-n" style={{ marginTop: 12 }}>Ao trocar, a fatura em aberto e as próximas passam ao novo valor. O novo plano só vale depois que essa fatura for paga.</p>
        )}
      </section>

      {gerencia && contratada && (
        <section aria-label="Faturas" className="card" style={{ padding: 22 }}>
          <h2 className="sec-t" style={{ marginBottom: 8 }}>Faturas</h2>
          {faturas.length === 0 ? (
            <p className="list-n" style={{ padding: "8px 0" }}>Nenhuma fatura ainda.</p>
          ) : (
            <ul className="faturas">
              {faturas.map((f) => {
                const [txt, cls] = FATURA[f.status] || [f.status, "tag tag-loc"];
                return (
                  <li key={f.id}>
                    <span><small>Vencimento</small>{brDate(f.vencimento)}</span>
                    <span><small>Valor</small>{brl(cents(f.valor))}</span>
                    <span className={cls}>{txt}</span>
                    {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer">{aberta(f) ? "Pagar" : "Ver"}<ExternalLink className="i" aria-hidden="true" /></a> : <span />}
                  </li>
                );
              })}
            </ul>
          )}
          <div style={{ marginTop: 16 }}>
            <button type="button" className="btn" onClick={() => setConfirmarCancelar(true)} disabled={ocupado !== null}>Cancelar assinatura</button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmarCancelar}
        onCancel={() => setConfirmarCancelar(false)}
        onConfirm={() => void cancelar()}
        title="Cancelar assinatura?"
        message={assinatura?.periodo_fim
          ? `Nenhuma nova fatura será gerada. O acesso continua até ${dataBr(assinatura.periodo_fim)} e depois o sistema fica em modo só leitura. Nenhum dado é apagado.`
          : "Nenhuma nova fatura será gerada e as faturas em aberto são canceladas. Nenhum dado é apagado."}
        confirmLabel="Cancelar assinatura"
        icon={XCircle}
        busy={ocupado === "cancelar"}
      />
    </PageShell>
  );
}
