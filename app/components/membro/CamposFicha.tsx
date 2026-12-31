'use client'
import React from 'react';
import { Activity, Award, CalendarCheck, CalendarClock, Church, Droplets, TriangleAlert } from 'lucide-react';

import { EditRow } from '@/app/components/ui/Modal';
import { hojeIso } from '@/app/components/lgpd/consentimento';
import { CARGOS, noRol, nomeCargo, nomeSituacao, SITUACOES, VINCULOS, type Duplicado, type Ficha, type FichaMembro } from './ficha';

type Props = { id: string; ficha: Ficha; onChange: (mudou: Partial<Ficha>) => void };

export function CampoVinculo({ id, ficha, onChange }: Props) {
  return (
    <EditRow icon={Church} label="Vínculo" labelId={`${id}-vl`}>
      <div className="chips" role="radiogroup" aria-labelledby={`${id}-vl`}>
        {VINCULOS.map(([v, rotulo]) => <label key={v}><input type="radio" name={`${id}-v`} value={v} checked={ficha.vinculo === v} onChange={() => onChange({ vinculo: v })} />{rotulo}</label>)}
      </div>
    </EditRow>
  );
}

// Batismo, cargo e consagração. Congregado ainda não é batizado: os campos nem aparecem.
export function CamposMinisterio({ id, ficha, onChange }: Props) {
  if (ficha.vinculo === 'congregado') return null;
  const data = (k: 'batismo' | 'consagrado_em') => <input id={`${id}-${k}`} className="ed-in" type="date" max={hojeIso()} value={ficha[k]} onChange={(e) => onChange({ [k]: e.target.value })} />;
  return (
    <>
      <EditRow icon={Droplets} label="Batismo" htmlFor={`${id}-batismo`}>{data('batismo')}</EditRow>
      <EditRow icon={Award} label="Cargo" htmlFor={`${id}-cargo`}>
        <select id={`${id}-cargo`} className="ed-in" value={ficha.cargo} onChange={(e) => onChange({ cargo: e.target.value })}>
          <option value="">Sem cargo</option>
          {CARGOS.map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
        </select>
      </EditRow>
      {ficha.cargo && <EditRow icon={CalendarCheck} label="Consagração" htmlFor={`${id}-consagrado_em`}>{data('consagrado_em')}</EditRow>}
    </>
  );
}

export function CampoSituacao({ id, ficha, onChange }: Props) {
  return (
    <>
      <EditRow icon={Activity} label="Situação" htmlFor={`${id}-sit`}>
        <select id={`${id}-sit`} className="ed-in" value={ficha.situacao} onChange={(e) => onChange({ situacao: e.target.value as Ficha['situacao'], situacao_em: ficha.situacao_em || hojeIso() })}>
          {SITUACOES.map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
        </select>
      </EditRow>
      {ficha.situacao !== 'ativo' && (
        <EditRow icon={CalendarClock} label="Desde" htmlFor={`${id}-sitd`}>
          <input id={`${id}-sitd`} className="ed-in" type="date" max={hojeIso()} value={ficha.situacao_em} onChange={(e) => onChange({ situacao_em: e.target.value })} />
        </EditRow>
      )}
    </>
  );
}

// Aviso antes de sair do rol, porque muda mais do que o cadastro.
export const AvisoForaDoRol = () => (
  <p className="mx-note amar"><TriangleAlert className="i s20" aria-hidden="true" /><span>Sai do rol: deixa as listas, os totais e o departamento, e perde o acesso ao app. O cadastro e as contribuições ficam guardados.</span></p>
);

// Já existe alguém com o mesmo nome e nascimento. Pode ser outra pessoa: quem cadastra decide.
export function AvisoDuplicado({ d, onAbrir }: { d: Duplicado; onAbrir?: () => void }) {
  return (
    <p className="mx-note amar" role="alert">
      <TriangleAlert className="i s20" aria-hidden="true" />
      <span>
        <b>{d.nome}</b> já tem cadastro com este nascimento (cód. {d.cod_membro}{d.situacao && !noRol(d) ? `, ${nomeSituacao(d.situacao).toLowerCase()}` : ''}).{' '}
        {onAbrir ? <button type="button" className="mx-lnk" onClick={onAbrir}>Abrir o cadastro</button> : 'Confira em Membros.'}
      </span>
    </p>
  );
}

// Etiquetas ao lado do nome, na lista e nos detalhes.
export function EtiquetasFicha({ m }: { m: FichaMembro }) {
  return (
    <>
      {m.situacao && m.situacao !== 'ativo' && <span className={`tag ${noRol(m) ? 'tag-and' : 'tag-rec'}`}>{nomeSituacao(m.situacao)}</span>}
      {m.vinculo === 'congregado' && <span className="tag tag-off">Congregado</span>}
      {m.cargo && <span className="tag tag-loc">{nomeCargo(m.cargo)}</span>}
    </>
  );
}
