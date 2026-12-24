'use client'
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Info, MessageCircle } from 'lucide-react';

import api from '@/app/api/api';
import { ConfirmDialog, Modal } from '@/app/components/ui/Modal';
import { displayPhone } from '@/app/utils/phone';
import { apiMessage } from '@/app/components/ui/PageParts';
import { brl, cents } from '@/app/utils/money';
import { porExtenso } from '@/app/utils/extenso';

// Recibo de dízimo/oferta de uma entrada com contribuinte, em meia folha A4 (210 × 148 mm).
// O PDF sai pela impressão do navegador ("Salvar como PDF"), como a carteirinha.
// O WhatsApp abre com o texto do recibo para o celular do membro; o PDF, se quiser, vai anexado à mão.

export type DadosRecibo = {
  id_financas: number;
  numero: string;
  categoria: string;
  valor: string;
  descricao: string | null;
  data: string; // AAAA-MM-DD
  contribuinte: string;
  celular: string | null;
  igreja: string;
  cnpj: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  emitido_por: string | null;
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataBr = (iso: string) => iso.split('-').reverse().join('/');
const dataExtenso = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };
const referente = (d: DadosRecibo) => d.categoria + (d.descricao?.trim() ? ` · ${d.descricao.trim()}` : '');

export function ReciboDoc({ d }: { d: DadosRecibo }) {
  const valor = brl(cents(d.valor));
  const local = [d.endereco, d.bairro].filter(Boolean).join(', ');
  return (
    <article className="rc" aria-label={`Recibo Nº ${d.numero}`}>
      <header className="rc-top">
        <div>
          <p className="rc-igr">{d.igreja}</p>
          <p className="rc-sub">{[d.cnpj && `CNPJ ${d.cnpj}`, local].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="rc-num">
          <p>RECIBO</p>
          <span>Nº {d.numero}</span>
        </div>
      </header>
      <div className="rc-cat">
        <p>{d.categoria}</p>
        <b>{valor}</b>
      </div>
      <p className="rc-txt">
        Recebemos de <b>{d.contribuinte}</b> a importância de <b>{valor}</b> ({porExtenso(cents(d.valor))}), referente a <b>{referente(d)}</b>, entregue em {dataBr(d.data)}. Damos plena quitação desta contribuição.
      </p>
      <div className="rc-base">
        <p>{d.cidade ? `${d.cidade}, ` : ''}{dataExtenso(d.data)}.</p>
        <div className="rc-ass">
          <b>{d.emitido_por || ' '}</b>
          <span>Tesouraria</span>
        </div>
      </div>
      <p className="rc-rod">Recibo gerado pelo Ceifeiro · {d.numero}</p>
    </article>
  );
}

// Celular do membro no formato do WhatsApp (55 + DDD + número); vazio se não der para saber.
export function whatsapp(celular: string | null) {
  const n = String(celular ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) return `55${n}`;
  if ((n.length === 12 || n.length === 13) && n.startsWith('55')) return n;
  return '';
}

function textoWhatsapp(d: DadosRecibo) {
  const primeiro = d.contribuinte.split(/\s+/)[0];
  return `Olá, ${primeiro}! Segue o recibo Nº ${d.numero} da ${d.igreja}: recebemos ${brl(cents(d.valor))} (${porExtenso(cents(d.valor))}), referente a ${referente(d)}, entregue em ${dataBr(d.data)}. Deus abençoe!`;
}

// Prévia: o recibo tem 794 px (largura A4) e encolhe para caber no modal.
export function Previa({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.85);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ajustar = () => setEscala(Math.min(1, el.clientWidth / 794));
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return <div ref={ref} className="rc-prev"><div style={{ zoom: escala }}>{children}</div></div>;
}

export default function ReciboModal({ id_financas, onVoltar, onClose }: { id_financas: number | null; onVoltar: () => void; onClose: () => void }) {
  const [dados, setDados] = useState<DadosRecibo | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (id_financas == null) return;
    let ativo = true;
    setDados(null); setErro('');
    api.get<DadosRecibo>(`/financas/recibo/${id_financas}`)
      .then(({ data }) => { if (ativo) setDados(data); })
      .catch((e) => { if (ativo) setErro(apiMessage(e, 'Não foi possível gerar o recibo.')); });
    return () => { ativo = false; };
  }, [id_financas]);

  // O título da página vira o nome sugerido do PDF.
  function imprimir() {
    if (!dados) return;
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = `recibo-${dados.numero.replace('/', '-')}-${dados.contribuinte}`.replace(/[\\/:*?"<>|]+/g, '');
    window.print();
  }

  // Com número cadastrado, confirma antes: o texto leva o valor, e o número pode estar desatualizado.
  const [confirmar, setConfirmar] = useState(false);
  function enviar() {
    if (!dados) return;
    const numero = whatsapp(dados.celular);
    if (numero && !confirmar) return void setConfirmar(true);
    setConfirmar(false);
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(textoWhatsapp(dados))}`, '_blank', 'noopener,noreferrer');
  }

  const aberto = id_financas != null;
  const semCelular = !!dados && !whatsapp(dados.celular);
  return (
    <>
      <Modal open={aberto} onClose={onClose} size="lg" title={`Recibo de ${dados?.categoria ?? 'contribuição'}`} subtitle={dados ? `Nº ${dados.numero} · ${dados.contribuinte}` : 'Carregando...'}>
        <div className="mx-b">
          {dados ? (
            <Previa><ReciboDoc d={dados} /></Previa>
          ) : (
            <p className={erro ? 'mx-note er' : 'list-n'} role={erro ? 'alert' : 'status'}>{erro || 'Gerando o recibo...'}</p>
          )}
          <p className="mx-note">
            <Info className="i s20" aria-hidden="true" />
            <span>
              Em <b>Baixar PDF</b>, escolha <b>Salvar como PDF</b> na janela de impressão. O WhatsApp abre com o texto do recibo
              {semCelular ? ' (o membro não tem celular cadastrado, então escolha o contato lá)' : ''}; para mandar o PDF, anexe o arquivo baixado.
            </span>
          </p>
        </div>
        <div className="mx-f split acoes">
          <button type="button" className="btn ghost" onClick={onVoltar}>Voltar</button>
          <div className="mx-f-g">
            <button type="button" className="btn" disabled={!dados} onClick={enviar}><MessageCircle className="i s18" aria-hidden="true" />Enviar no WhatsApp</button>
            <button type="button" className="btn pri" disabled={!dados} onClick={imprimir}><Download className="i s18" aria-hidden="true" />Baixar PDF</button>
          </div>
        </div>
      </Modal>

      {aberto && dados && typeof document !== 'undefined' && createPortal(
        <div className="rc-print" aria-hidden="true">
          <style>{'@page{size:A4 portrait;margin:0}'}</style>
          <ReciboDoc d={dados} />
        </div>,
        document.body,
      )}
      <ConfirmDialog open={confirmar && !!dados} onCancel={() => setConfirmar(false)} onConfirm={enviar}
        title="Confira o número" tone="info" icon={MessageCircle} confirmLabel="Abrir WhatsApp"
        message={<>O recibo vai para <b>{displayPhone(dados?.celular ?? null)}</b> com o valor da contribuição. Envie só se esse número for de {dados?.contribuinte}.</>} />
    </>
  );
}
