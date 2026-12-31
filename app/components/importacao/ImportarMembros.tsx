'use client'
import React, { useRef, useState } from 'react';
import { AlertCircle, Check, Download, FileSpreadsheet, Info, Upload, X } from 'lucide-react';

import api from '@/app/api/api';
import { Modal } from '@/app/components/ui/Modal';
import { apiMessage } from '@/app/components/ui/PageParts';
import { displayPhone } from '@/app/utils/phone';
import { baixarModelo, baixarProblemas, lerArquivo, linhasDeMembros, PlanilhaError, type LinhaMembro } from './planilha';

// Importar membros por planilha em 3 etapas: enviar o arquivo, conferir (nada é salvo ainda)
// e concluir. A leitura do arquivo é feita aqui no navegador; a API confere e grava as linhas.

type Etapa = 'enviar' | 'conf' | 'feito';
type Situacao = { linha: number; nome: string; celular: string; ok: boolean; motivo: string | null };
type Resumo = { total: number; prontas: number; problemas: number; linhas: Situacao[] };
type Resultado = { importados: number; problemas: number; linhas: Situacao[] };
type Arquivo = { nome: string; tamanho: number; linhas: LinhaMembro[] };

const ETAPAS: [Etapa, string][] = [['enviar', '1. Enviar planilha'], ['conf', '2. Conferir'], ['feito', '3. Concluir']];
const SUB: Record<Etapa, string> = {
  enviar: 'Traga sua lista de membros de uma planilha.',
  conf: 'Confira antes de importar: nada foi salvo ainda.',
  feito: 'Importação concluída.',
};
const COLS = '56px minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1.3fr)';

const n = (v: number) => v.toLocaleString('pt-BR');
const plural = (v: number, um: string, varios: string) => `${n(v)} ${v === 1 ? um : varios}`;
const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${n(Math.max(1, Math.round(bytes / 1024)))} KB` : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`);

export default function ImportarMembros({ open, onClose, onImportado }: { open: boolean; onClose: () => void; onImportado: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>('enviar');
  const [arquivo, setArquivo] = useState<Arquivo | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [declarado, setDeclarado] = useState(false);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  const fechar = () => {
    setEtapa('enviar'); setArquivo(null); setErro(''); setResumo(null); setResultado(null); setArrastando(false); setDeclarado(false);
    onClose();
  };

  async function escolher(file: File | undefined) {
    if (!file) return;
    setErro(''); setArquivo(null); setOcupado(true);
    try {
      const linhas = linhasDeMembros(await lerArquivo(file));
      setArquivo({ nome: file.name, tamanho: file.size, linhas });
    } catch (e) {
      setErro(e instanceof PlanilhaError ? e.message : 'Não conseguimos ler essa planilha. Confira se é um arquivo .xlsx ou .csv.');
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function conferir() {
    if (!arquivo) return;
    setErro(''); setOcupado(true);
    try {
      const { data } = await api.post<Resumo>('/membro/importar/conferir', { linhas: arquivo.linhas });
      setResumo(data);
      setEtapa('conf');
    } catch (e) {
      setErro(apiMessage(e, 'Não foi possível conferir a planilha. Tente novamente.'));
    } finally {
      setOcupado(false);
    }
  }

  async function importar() {
    if (!arquivo) return;
    setErro(''); setOcupado(true);
    try {
      const { data } = await api.post<Resultado>('/membro/importar', { linhas: arquivo.linhas, declaracao_consentimento: declarado });
      setResultado(data);
      setEtapa('feito');
      if (data.importados > 0) onImportado();
    } catch (e) {
      setErro(apiMessage(e, 'Não foi possível importar. Tente novamente.'));
    } finally {
      setOcupado(false);
    }
  }

  // A lista de problemas leva os dados originais da planilha, para corrigir e importar de novo.
  function baixarErros() {
    if (!resultado || !arquivo) return;
    const porLinha = new Map(arquivo.linhas.map((l) => [l.linha, l]));
    baixarProblemas(resultado.linhas.flatMap((p) => {
      const original = porLinha.get(p.linha);
      return original ? [{ ...original, motivo: p.motivo ?? '' }] : [];
    }));
  }

  const soltar = (event: React.DragEvent) => {
    event.preventDefault();
    setArrastando(false);
    void escolher(event.dataTransfer.files?.[0]);
  };

  const indice = ETAPAS.findIndex(([e]) => e === etapa);
  const erroNota = erro && (
    <p className="mx-note er" role="alert"><AlertCircle className="i s20" aria-hidden="true" /><span>{erro}</span></p>
  );

  return (
    <Modal open={open} onClose={fechar} size="lg" title="Importar membros" subtitle={SUB[etapa]}>
      <div className="mx-b">
        <ol className="mx-steps" aria-label="Etapas da importação">
          {ETAPAS.map(([e, rotulo], i) => <li key={e} className={i <= indice ? 'on' : undefined} aria-current={e === etapa ? 'step' : undefined}>{rotulo}</li>)}
        </ol>

        {etapa === 'enviar' && (
          <>
            {arquivo ? (
              <div className="file">
                <span className="file-ico"><FileSpreadsheet className="i" aria-hidden="true" /></span>
                <div><b>{arquivo.nome}</b><small>{plural(arquivo.linhas.length, 'linha', 'linhas')} · {kb(arquivo.tamanho)}</small></div>
                <button type="button" className="mx-x" aria-label="Remover arquivo" onClick={() => { setArquivo(null); setErro(''); }}><X className="i" aria-hidden="true" /></button>
              </div>
            ) : (
              <button
                type="button"
                className={`drop${arrastando ? ' over' : ''}`}
                onClick={() => entrada.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                onDragLeave={() => setArrastando(false)}
                onDrop={soltar}
                disabled={ocupado}
              >
                <span className="drop-ico"><Upload className="i" aria-hidden="true" /></span>
                <b>{ocupado ? 'Lendo a planilha...' : 'Arraste a planilha aqui ou clique para escolher'}</b>
                <span>Arquivos .xlsx ou .csv · até 2.000 membros por vez</span>
              </button>
            )}
            {erroNota}
            <p className="mx-note">
              <Info className="i s20" aria-hidden="true" />
              <span>Use as colunas do modelo. Só Nome e Nascimento são obrigatórios; Vínculo, Batismo, Cargo e Consagração entram se você tiver. <button type="button" className="mx-lnk" onClick={baixarModelo}>Baixar modelo (.xlsx)</button></span>
            </p>
            <input ref={entrada} type="file" hidden accept=".xlsx,.csv,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(e) => void escolher(e.target.files?.[0])} />
          </>
        )}

        {etapa === 'conf' && resumo && (
          <>
            <div className="sum">
              <div><small>Linhas</small><b>{n(resumo.total)}</b></div>
              <div className="ok"><small>Prontas</small><b>{n(resumo.prontas)}</b></div>
              <div className="er"><small>Com problema</small><b>{n(resumo.problemas)}</b></div>
            </div>
            <div className="tbl-wrap imp">
              <div className="dt">
                <div className="dt-h" style={{ gridTemplateColumns: COLS }}><span>Linha</span><span>Nome</span><span>Celular</span><span>Situação</span></div>
                {resumo.linhas.map((l) => (
                  <div key={l.linha} className={`dt-r${l.ok ? '' : ' err'}`} style={{ gridTemplateColumns: COLS }}>
                    <span data-label="Linha">{l.linha}</span>
                    <span data-label="Nome" className="imp-nome">{l.nome || '—'}</span>
                    <span data-label="Celular">{displayPhone(l.celular) || l.celular || '—'}</span>
                    <span data-label="Situação">
                      {l.ok
                        ? <span className="st-ok"><Check className="i" aria-hidden="true" />Pronta</span>
                        : <span className="st-er" title={l.motivo ?? undefined}><AlertCircle className="i" aria-hidden="true" />{l.motivo}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <p className="list-n">
              {resumo.prontas === 0
                ? 'Nenhuma linha está pronta. Corrija a planilha e envie de novo.'
                : resumo.problemas === 0
                  ? `Tudo certo: ${resumo.prontas === 1 ? 'a linha entra' : `as ${n(resumo.prontas)} linhas entram`} na lista de membros.`
                  : `As linhas com problema aparecem primeiro e ficam de fora. ${resumo.prontas === 1 ? 'A outra entra' : `As outras ${n(resumo.prontas)} entram`} na lista de membros.`}
            </p>
            {resumo.prontas > 0 && (
              <label className="chk decl">
                <input type="checkbox" checked={declarado} onChange={(e) => setDeclarado(e.target.checked)} />
                <span>A igreja tem o consentimento dessas pessoas para guardar os dados delas no Ceifeiro (e dos pais ou responsáveis, no caso de menores de 12 anos).</span>
              </label>
            )}
            {erroNota}
          </>
        )}

        {etapa === 'feito' && resultado && (
          <div className="mx-cf">
            <span className="mx-ico ok"><Check className="i" aria-hidden="true" /></span>
            <h2>{resultado.importados === 1 ? '1 membro importado' : `${n(resultado.importados)} membros importados`}</h2>
            <p>
              {resultado.problemas === 0
                ? 'Todos já aparecem na lista de membros.'
                : `${resultado.problemas === 1 ? '1 linha ficou' : `${n(resultado.problemas)} linhas ficaram`} de fora. Baixe a lista, corrija na planilha e importe de novo.`}
            </p>
          </div>
        )}
      </div>

      {etapa === 'enviar' && (
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={fechar}>Cancelar</button>
          <button type="button" className="btn pri" disabled={!arquivo || ocupado} onClick={conferir}>{ocupado && arquivo ? 'Conferindo...' : 'Continuar'}</button>
        </div>
      )}
      {etapa === 'conf' && resumo && (
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={() => { setEtapa('enviar'); setErro(''); }}>Voltar</button>
          <button type="button" className="btn pri" disabled={resumo.prontas === 0 || !declarado || ocupado} onClick={importar}>
            {ocupado ? 'Importando...' : `Importar ${plural(resumo.prontas, 'membro', 'membros')}`}
          </button>
        </div>
      )}
      {etapa === 'feito' && resultado && (
        <div className={`mx-f${resultado.problemas ? ' split' : ''}`}>
          {resultado.problemas > 0 && <button type="button" className="btn" onClick={baixarErros}><Download className="i s18" aria-hidden="true" />Baixar linhas com problema</button>}
          <button type="button" className="btn pri" onClick={fechar}>Concluir</button>
        </div>
      )}
    </Modal>
  );
}
