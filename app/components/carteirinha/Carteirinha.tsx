'use client'
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Download, Info, Printer } from 'lucide-react';

import api from '@/app/api/api';
import { Modal } from '@/app/components/ui/Modal';
import { apiMessage, initials } from '@/app/components/ui/PageParts';

// Carteirinha de membro (frente e verso, no tamanho de cartão 85,6 × 54 mm).
// O PDF sai pela impressão do navegador ("Salvar como PDF"), com as fontes e cores do sistema:
// - A4: frente e verso lado a lado, para recortar na linha tracejada e dobrar na pontilhada;
// - Gráfica: uma página por lado, no tamanho exato do cartão PVC.
// Sem foto: no lugar dela vão as iniciais do membro.

export type DadosCarteirinha = {
  id_membro: number;
  nome: string;
  cod_membro: string;
  birth: string;
  departamento: string | null;
  igreja: string;
  pastor: string | null;
};

type Formato = 'a4' | 'pvc';

const sigla = (igreja: string) => igreja.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const diaMes = (birth: string) => (birth ? birth.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '—');

export function CartaoFrente({ d }: { d: DadosCarteirinha }) {
  return (
    <section className="ct" aria-label="Frente da carteirinha">
      <div className="ct-top">
        <div><p className="ct-igr">{d.igreja}</p><p className="ct-tipo">Carteira de membro</p></div>
        <span className="ct-sig" aria-hidden="true">{sigla(d.igreja)}</span>
      </div>
      <div className="ct-corpo">
        <div className="ct-ini" aria-hidden="true">{initials(d.nome)}</div>
        <div className="ct-dados">
          <p className="ct-nome">{d.nome}</p>
          <div className="ct-grid">
            <div><small>Código</small><b>{d.cod_membro}</b></div>
            <div><small>Nascimento</small><b>{diaMes(d.birth)}</b></div>
            <div className="lg"><small>Departamento</small><b>{d.departamento || 'Sem departamento'}</b></div>
          </div>
        </div>
      </div>
      <div className="ct-base" />
    </section>
  );
}

export function CartaoVerso({ d, validade }: { d: DadosCarteirinha; validade: string }) {
  return (
    <section className="ct verso" aria-label="Verso da carteirinha">
      <p className="ct-txt">Esta carteira identifica o portador como membro da <b>{d.igreja}</b>. Em caso de perda, devolva à secretaria da igreja.</p>
      <div className="ct-box">
        <div><small>Válida até</small><b>{validade}</b></div>
        <div><small>Verificação</small><b>{d.cod_membro}</b></div>
      </div>
      <div className="ct-ass">
        <b>{d.pastor || ' '}</b>
        <span>Pastor responsável</span>
      </div>
    </section>
  );
}

// Validade: dezembro do ano que vem ou do seguinte.
function validades(hoje = new Date()) {
  const ano = hoje.getFullYear();
  return [`12/${ano + 1}`, `12/${ano + 2}`];
}

export default function CarteirinhaModal({ id_membro, nome, onVoltar, onClose }: { id_membro: number | null; nome: string; onVoltar: () => void; onClose: () => void }) {
  const opcoes = validades();
  const [dados, setDados] = useState<DadosCarteirinha | null>(null);
  const [erro, setErro] = useState('');
  const [validade, setValidade] = useState(opcoes[0]);
  const [formato, setFormato] = useState<Formato>('a4');

  useEffect(() => {
    if (id_membro == null) return;
    let ativo = true;
    setDados(null); setErro('');
    api.get<DadosCarteirinha>(`/membro/${id_membro}/carteirinha`)
      .then(({ data }) => { if (ativo) setDados(data); })
      .catch((e) => { if (ativo) setErro(apiMessage(e, 'Não foi possível carregar a carteirinha.')); });
    return () => { ativo = false; };
  }, [id_membro]);

  // O título da página vira o nome sugerido do PDF.
  function imprimir() {
    if (!dados) return;
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = `carteirinha-${dados.cod_membro}-${dados.nome}`.replace(/[\\/:*?"<>|]+/g, '');
    window.print();
  }

  const aberto = id_membro != null;
  return (
    <>
      <Modal open={aberto} onClose={onClose} size="lg" title="Carteirinha de membro" subtitle={`${dados?.nome ?? nome} · frente e verso`}>
        <div className="mx-b">
          {dados ? (
            <div className="ct-prev">
              <CartaoFrente d={dados} />
              <CartaoVerso d={dados} validade={validade} />
            </div>
          ) : (
            <p className={erro ? 'mx-note er' : 'list-n'} role={erro ? 'alert' : 'status'}>{erro || 'Carregando a carteirinha...'}</p>
          )}
          <div className="vw">
            <div className="ed-r">
              <Calendar className="i" aria-hidden="true" />
              <label className="ed-l" htmlFor="ct-val">Validade</label>
              <select id="ct-val" className="ed-in" value={validade} onChange={(e) => setValidade(e.target.value)}>
                {opcoes.map((v) => <option key={v}>{v}</option>)}
              </select>
            </div>
            <div className="ed-r">
              <Printer className="i" aria-hidden="true" />
              <label className="ed-l" htmlFor="ct-pap">Impressão</label>
              <select id="ct-pap" className="ed-in" value={formato} onChange={(e) => setFormato(e.target.value as Formato)}>
                <option value="a4">Folha A4 para recortar e dobrar</option>
                <option value="pvc">Gráfica · cartão PVC 85,6 × 54 mm</option>
              </select>
            </div>
          </div>
          <p className="mx-note">
            <Info className="i s20" aria-hidden="true" />
            <span>A carteirinha mostra as iniciais do membro no lugar da foto. Na janela de impressão, escolha <b>Salvar como PDF</b> para baixar o arquivo.</span>
          </p>
        </div>
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={onVoltar}>Voltar</button>
          <button type="button" className="btn pri" disabled={!dados} onClick={imprimir}><Download className="i s18" aria-hidden="true" />Baixar PDF</button>
        </div>
      </Modal>

      {aberto && dados && typeof document !== 'undefined' && createPortal(
        <div className={`ct-print ${formato}`} aria-hidden="true">
          <style>{formato === 'a4' ? '@page{size:A4 portrait;margin:15mm}' : '@page{size:85.6mm 54mm;margin:0}'}</style>
          {formato === 'a4' ? (
            <div className="ct-folha">
              <h1>Carteirinha · {dados.nome}</h1>
              <p>Recorte pela linha tracejada e dobre ao meio na linha pontilhada, com a frente e o verso para fora.</p>
              <div className="ct-par">
                <CartaoFrente d={dados} />
                <CartaoVerso d={dados} validade={validade} />
              </div>
            </div>
          ) : (
            <>
              <CartaoFrente d={dados} />
              <CartaoVerso d={dados} validade={validade} />
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
