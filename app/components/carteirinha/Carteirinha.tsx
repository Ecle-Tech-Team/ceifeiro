'use client'
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Download, Info, Printer } from 'lucide-react';

import api from '@/app/api/api';
import { nomeCargo, type Vinculo } from '@/app/components/membro/ficha';
import { Modal } from '@/app/components/ui/Modal';
import { apiMessage, initials } from '@/app/components/ui/PageParts';
import { brDate } from '@/app/utils/date';

// Carteirinha de membro e credencial de obreiro (frente e verso, no tamanho de cartão 85,6 × 54 mm).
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
  vinculo?: Vinculo;
  setor?: string | null;
  cargo?: string | null;
  batismo?: string | null;
  consagrado_em?: string | null;
};
export type Documento = 'carteirinha' | 'credencial';

type Formato = 'a4' | 'pvc';

const sigla = (igreja: string) => igreja.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const diaMes = (birth: string) => (birth ? birth.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '—');

function Frente({ d, tipo, credencial, children }: { d: DadosCarteirinha; tipo: string; credencial?: boolean; children: React.ReactNode }) {
  return (
    <section className={`ct${credencial ? ' cred' : ''}`} aria-label={`Frente: ${tipo.toLowerCase()}`}>
      <div className="ct-top">
        <div><p className="ct-igr">{d.igreja}</p><p className="ct-tipo">{tipo}</p></div>
        <span className="ct-sig" aria-hidden="true">{sigla(d.igreja)}</span>
      </div>
      <div className="ct-corpo">
        <div className="ct-ini" aria-hidden="true">{initials(d.nome)}</div>
        <div className="ct-dados">
          <p className="ct-nome">{d.nome}</p>
          <div className="ct-grid">{children}</div>
        </div>
      </div>
      <div className="ct-base" />
    </section>
  );
}

function Verso({ d, texto, caixas, credencial }: { d: DadosCarteirinha; texto: React.ReactNode; caixas: [string, string][]; credencial?: boolean }) {
  return (
    <section className={`ct verso${credencial ? ' cred' : ''}`} aria-label={`Verso da ${credencial ? 'credencial' : 'carteirinha'}`}>
      <p className="ct-txt">{texto}</p>
      <div className="ct-box">{caixas.map(([rotulo, valor]) => <div key={rotulo}><small>{rotulo}</small><b>{valor}</b></div>)}</div>
      <div className="ct-ass">
        <b>{d.pastor || ' '}</b>
        <span>Pastor responsável</span>
      </div>
    </section>
  );
}

export function CartaoFrente({ d }: { d: DadosCarteirinha }) {
  return (
    <Frente d={d} tipo={d.vinculo === 'congregado' ? 'Cartão de congregado' : 'Carteira de membro'}>
      <div><small>Código</small><b>{d.cod_membro}</b></div>
      <div><small>Nascimento</small><b>{diaMes(d.birth)}</b></div>
      <div className="lg"><small>Departamento</small><b>{d.departamento || 'Sem departamento'}</b></div>
    </Frente>
  );
}

export function CartaoVerso({ d, validade }: { d: DadosCarteirinha; validade: string }) {
  return (
    <Verso d={d} caixas={[['Válida até', validade], ['Verificação', d.cod_membro]]}
      texto={<>Esta carteira identifica o portador como {d.vinculo === 'congregado' ? 'congregado' : 'membro'} da <b>{d.igreja}</b>. Em caso de perda, devolva à secretaria da igreja.</>} />
  );
}

export function CredencialFrente({ d }: { d: DadosCarteirinha }) {
  return (
    <Frente d={d} tipo="Credencial de obreiro" credencial>
      <div className="lg ct-cargo"><small>Cargo</small><b>{nomeCargo(d.cargo)}</b></div>
      <div><small>Consagração</small><b>{brDate(d.consagrado_em) || '—'}</b></div>
      <div><small>Batismo</small><b>{brDate(d.batismo) || '—'}</b></div>
    </Frente>
  );
}

export function CredencialVerso({ d, validade }: { d: DadosCarteirinha; validade: string }) {
  return (
    <Verso d={d} credencial caixas={[['Válida até', validade], ['Código', d.cod_membro], ...(d.setor ? [['Setor', d.setor] as [string, string]] : [])]}
      texto={<>A <b>{d.igreja}</b> reconhece o portador no cargo de <b>{nomeCargo(d.cargo)}</b>. Vale enquanto estiver em atividade e em comunhão com a igreja. Em caso de perda, devolva à secretaria.</>} />
  );
}

const DOCUMENTOS = {
  carteirinha: { titulo: 'Carteirinha de membro', nome: 'Carteirinha', Frente: CartaoFrente, Verso: CartaoVerso, nota: 'A carteirinha mostra as iniciais do membro no lugar da foto.' },
  credencial: { titulo: 'Credencial de obreiro', nome: 'Credencial', Frente: CredencialFrente, Verso: CredencialVerso, nota: 'A credencial sai com o nome do pastor responsável e fica no registro de atividades.' },
};

export const arquivoDoCartao = (doc: Documento, d: DadosCarteirinha) => `${doc}-${d.cod_membro}-${d.nome}`.replace(/[\\/:*?"<>|]+/g, '');

/** Folha A4 com frente e verso, para recortar e dobrar. */
export function FolhaCartao({ doc, d, validade }: { doc: Documento; d: DadosCarteirinha; validade: string }) {
  const { nome, Frente: F, Verso: V } = DOCUMENTOS[doc];
  return (
    <div className="ct-folha">
      <h1>{nome} · {d.nome}</h1>
      <p>Recorte pela linha tracejada e dobre ao meio na linha pontilhada, com a frente e o verso para fora.</p>
      <div className="ct-par"><F d={d} /><V d={d} validade={validade} /></div>
    </div>
  );
}

// Validade: dezembro do ano que vem ou do seguinte.
function validades(hoje = new Date()) {
  const ano = hoje.getFullYear();
  return [`12/${ano + 1}`, `12/${ano + 2}`];
}

export default function CarteirinhaModal({ id_membro, nome, doc = 'carteirinha', onVoltar, onClose }: { id_membro: number | null; nome: string; doc?: Documento; onVoltar: () => void; onClose: () => void }) {
  const opcoes = validades();
  const [dados, setDados] = useState<DadosCarteirinha | null>(null);
  const [erro, setErro] = useState('');
  const [validade, setValidade] = useState(opcoes[0]);
  const [formato, setFormato] = useState<Formato>('a4');
  const { titulo, nota, Frente: F, Verso: V } = DOCUMENTOS[doc];

  useEffect(() => {
    if (id_membro == null) return;
    let ativo = true;
    setDados(null); setErro('');
    api.get<DadosCarteirinha>(`/membro/${id_membro}/${doc}`)
      .then(({ data }) => { if (ativo) setDados(data); })
      .catch((e) => { if (ativo) setErro(apiMessage(e, `Não foi possível carregar a ${doc}.`)); });
    return () => { ativo = false; };
  }, [id_membro, doc]);

  // O título da página vira o nome sugerido do PDF.
  function imprimir() {
    if (!dados) return;
    const anterior = document.title;
    const restaurar = () => { document.title = anterior; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = arquivoDoCartao(doc, dados);
    window.print();
  }

  const aberto = id_membro != null;
  return (
    <>
      <Modal open={aberto} onClose={onClose} size="lg" title={titulo} subtitle={`${dados?.nome ?? nome} · frente e verso`}>
        <div className="mx-b">
          {dados ? (
            <div className="ct-prev">
              <F d={dados} />
              <V d={dados} validade={validade} />
            </div>
          ) : (
            <p className={erro ? 'mx-note er' : 'list-n'} role={erro ? 'alert' : 'status'}>{erro || `Carregando a ${doc}...`}</p>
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
            <span>{nota} Na janela de impressão, escolha <b>Salvar como PDF</b> para baixar o arquivo.</span>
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
          {formato === 'a4' ? <FolhaCartao doc={doc} d={dados} validade={validade} /> : <><F d={dados} /><V d={dados} validade={validade} /></>}
        </div>,
        document.body,
      )}
    </>
  );
}
