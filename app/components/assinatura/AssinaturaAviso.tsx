'use client'
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Lock, Sparkles } from 'lucide-react';

import api from '@/app/api/api';

export type Assinatura = {
  status: 'teste' | 'ativa' | 'atrasada' | 'cancelada' | 'cortesia' | null;
  acesso: 'total' | 'aviso' | 'leitura';
  motivo: 'sem_assinatura' | 'cortesia' | 'teste' | 'teste_fim' | 'ativa' | 'atraso' | 'cancelada' | 'desconhecido';
  limite: string | null;
  dias: number | null;
  plano: { codigo: string; nome: string; preco_mensal: string } | null;
  // Escolhido na troca (ou na contratação): passa a valer quando a fatura com o novo valor for paga.
  plano_pendente: { codigo: string; nome: string; preco_mensal: string } | null;
  teste_fim: string | null;
  periodo_fim: string | null;
  gerencia: boolean;
  contratada: boolean;
  // Quanto a rede usa e o que o plano permite (null = sem limite; limites null = nenhum limite).
  uso: { filiais: number; membros: number } | null;
  limites: { max_filiais: number | null; max_membros: number | null; plano_filiais: string; plano_membros: string } | null;
};

const mil = (n: number) => n.toLocaleString('pt-BR');

// Aviso de limite do plano: no limite, ou a 90% dele. Plano de uma igreja só não avisa sobre filiais.
export function avisoDeLimite(a: Assinatura): { cheio: boolean; texto: string } | null {
  if (!a.uso || !a.limites) return null;
  const { max_filiais, max_membros, plano_filiais, plano_membros } = a.limites;
  if (max_membros !== null && a.uso.membros >= max_membros) {
    return { cheio: true, texto: `A rede chegou ao limite de ${mil(max_membros)} membros do plano ${plano_membros}. Para cadastrar mais, é preciso trocar de plano.` };
  }
  if (max_filiais !== null && max_filiais > 0 && a.uso.filiais >= max_filiais) {
    return { cheio: true, texto: `A igreja já tem ${max_filiais === 1 ? 'a filial' : `as ${max_filiais} filiais`} do plano ${plano_filiais}. Para criar mais, é preciso trocar de plano.` };
  }
  if (max_membros !== null && a.uso.membros >= max_membros * 0.9) {
    return { cheio: false, texto: `A rede tem ${mil(a.uso.membros)} de ${mil(max_membros)} membros do plano ${plano_membros}.` };
  }
  if (max_filiais !== null && max_filiais > 1 && a.uso.filiais >= max_filiais * 0.9) {
    return { cheio: false, texto: `A igreja tem ${a.uso.filiais} de ${max_filiais} filiais do plano ${plano_filiais}.` };
  }
  return null;
}

// Evento disparado pelo api.js quando a API responde 402 (assinatura inativa).
export const EVENTO_ASSINATURA = 'ceifeiro:assinatura';

// Força uma nova leitura em todas as telas abertas (ex.: depois de contratar ou cancelar).
export const recarregarAssinatura = () => window.dispatchEvent(new Event(EVENTO_ASSINATURA));

// Uma leitura por minuto basta: as telas trocam muito e a situação muda pouco.
let cache: { em: number; dados: Promise<Assinatura | null> } | null = null;
function carregar(forcar = false) {
  if (!forcar && cache && Date.now() - cache.em < 60_000) return cache.dados;
  const dados = api.get<Assinatura>('/assinatura').then(({ data }) => data).catch(() => null);
  cache = { em: Date.now(), dados };
  return dados;
}

export function useAssinatura() {
  const [assinatura, setAssinatura] = useState<Assinatura | null>(null);
  useEffect(() => {
    let vivo = true;
    const atualizar = (forcar = false) => carregar(forcar).then((dados) => { if (vivo) setAssinatura(dados); });
    void atualizar();
    const onBloqueio = () => void atualizar(true);
    window.addEventListener(EVENTO_ASSINATURA, onBloqueio);
    return () => { vivo = false; window.removeEventListener(EVENTO_ASSINATURA, onBloqueio); };
  }, []);
  return assinatura;
}

export const dataBr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
const emDias = (n: number | null) => (n === null ? '' : n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

// Faixa no topo das telas: teste grátis, pagamento em atraso, assinatura cancelada ou só leitura.
export default function AssinaturaAviso({ celular = false }: { celular?: boolean }) {
  const a = useAssinatura();
  const pathname = usePathname();
  // Na própria tela de assinatura o quadro de situação já explica tudo.
  if (!a || pathname?.startsWith('/pages/assinatura')) return null;

  // No app do ceifeiro não há tela de assinatura: quem resolve é o pastor da matriz.
  const acao = a.gerencia && !celular
    ? <Link href="/pages/assinatura">{a.acesso === 'total' ? 'Ver planos' : 'Ver assinatura'}</Link>
    : null;
  const falePastor = a.gerencia ? '' : ' Fale com o pastor da matriz.';

  let tom = '';
  let Icone: React.ElementType = Sparkles;
  let texto: string;
  if (a.acesso === 'leitura') {
    tom = 'dng';
    Icone = Lock;
    const porque = a.motivo === 'teste_fim' ? 'O teste grátis acabou' : a.motivo === 'cancelada' ? 'A assinatura foi cancelada' : 'A assinatura está com pagamento pendente';
    texto = `${porque}: o Ceifeiro está em modo só leitura. Dá para consultar tudo, mas não criar, editar ou excluir.${falePastor}`;
  } else if (a.acesso === 'aviso') {
    tom = 'warn';
    Icone = AlertTriangle;
    texto = `Pagamento em atraso. Regularize até ${dataBr(a.limite)} para não passar ao modo só leitura.${falePastor}`;
  } else if (a.motivo === 'teste') {
    texto = `Teste grátis: termina ${emDias(a.dias)} (${dataBr(a.limite)}).`;
  } else if (a.motivo === 'cancelada') {
    tom = 'warn';
    Icone = AlertTriangle;
    texto = `Assinatura cancelada. O acesso continua até ${dataBr(a.limite)}.`;
  } else {
    // Assinatura em dia: avisa quando a rede está perto do limite do plano.
    const limite = avisoDeLimite(a);
    if (!limite) return null;
    tom = 'warn';
    Icone = AlertTriangle;
    texto = `${limite.texto}${falePastor}`;
  }

  return (
    <div className={`ass-bar${tom ? ` ${tom}` : ''}${celular ? ' cel' : ''}`} role={a.acesso === 'total' ? 'status' : 'alert'}>
      <Icone className="i" aria-hidden="true" />
      <p>{texto}</p>
      {acao}
    </div>
  );
}
