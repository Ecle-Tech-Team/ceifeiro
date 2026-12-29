"use client";

import React from "react";

// Registro de atividades com dados pessoais (exportar, excluir, importar, enviar), mais recentes primeiro.
export type Atividade = { id_auditoria: number; acao: string; descricao: string; alvo_id: number | null; detalhe: string | null; criado_em: string; usuario: string | null };

const fmt = (o: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(new Date(iso));
const dia = fmt({ day: "2-digit", month: "2-digit", year: "numeric" });
const hora = fmt({ hour: "2-digit", minute: "2-digit" });
const quando = (iso: string) => `${dia(iso)} ${hora(iso)}`;
// O alvo é guardado só pelo id: lançamento no recibo, membro/visitante nas outras ações.
// A carta já traz o número no detalhe.
const alvo = (a: Atividade) => (a.acao === "recibo.emitir" ? "Lançamento" : a.acao.startsWith("visitante") ? "Visitante" : "Membro");

export function Atividades({ itens }: { itens: Atividade[] | null }) {
  if (!itens) return <p className="list-n">Carregando…</p>;
  if (itens.length === 0) return <p className="list-n">Nenhuma atividade registrada ainda.</p>;
  return (
    <ul className="aud">
      {itens.map((a) => (
        <li key={a.id_auditoria}>
          <time dateTime={a.criado_em}>{quando(a.criado_em)}</time>
          <span><b>{a.usuario ?? "Usuário removido"}</b> · {a.descricao}{a.detalhe ? ` (${a.detalhe})` : ""}{a.alvo_id && !a.acao.startsWith("carta") ? <small>{alvo(a)} nº {a.alvo_id}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

// Exportações feitas no navegador (relatório, informes em PDF) ficam no registro. Falha aqui não atrapalha a exportação.
export function registrarAtividade(acao: "relatorio.exportar" | "rede.exportar" | "informes.baixar", detalhe?: string) {
  void import("@/app/api/api").then(({ default: api }) => api.post("/auditoria", { acao, detalhe })).catch(() => {});
}
