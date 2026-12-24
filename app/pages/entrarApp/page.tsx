'use client'
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bell, BookOpen, Building2, Calendar, Check, ChevronLeft, ChevronRight, CircleAlert, Clock, Eye, EyeOff, IdCard, KeyRound, Lock, MessageCircle, Music, Search, X,
} from 'lucide-react';

import { Modal } from '@/app/components/ui/Modal';
import { TermosConteudo } from '@/app/components/auth/Termos';
import HinosVisitante from '@/app/components/membroApp/HinosVisitante';
import { appApi, Eu, mensagem, iniciais } from '@/app/components/membroApp/appApi';
import logoNeg from '@/public/marca/svg/ceifeiro-logo-negativo.svg';

// Entrada no app do membro (canvas: Onboarding). Convite → nascimento → senha → avisos → perfil.
// Sem convite: busca a igreja e pede acesso; a secretaria confere com o cadastro antes de liberar.

type Passo = 'boas' | 'codigo' | 'convite' | 'acesso' | 'notif' | 'perfil' | 'entrar' | 'esqueci' | 'buscar' | 'pedir' | 'aguardando' | 'recusado' | 'hinos';
const PEDIDO_KEY = 'ceifeiro:pedido-app';
const PASSO_N: Partial<Record<Passo, number>> = { codigo: 1, convite: 2, acesso: 3, notif: 4 };

type Convite = { igreja: string; cidade: string | null; primeiro: string; tentativas: number };
type Confirmado = { nome: string; primeiro: string; celular: string | null; semCelular: boolean; jaTemConta: boolean; etapa: string };
type Igreja = { id_igreja: number; nome: string; cidade: string | null };
type Pedido = { status: 'pendente' | 'aprovado' | 'recusado'; mensagem: string | null; criado_em: string; primeiro: string; igreja: string };

const soDig = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n);
const mascaraCel = (v: string) => {
  const d = soDig(v, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
};
function isoNasc(dia: string, mes: string, ano: string) {
  if (dia.length < 1 || mes.length < 1 || ano.length !== 4) return null;
  const iso = `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

function Nascimento({ dia, mes, ano, set }: { dia: string; mes: string; ano: string; set: (k: 'dia' | 'mes' | 'ano', v: string) => void }) {
  return (
    <div className="ob-dt">
      <input className="ob-in" inputMode="numeric" maxLength={2} placeholder="Dia" aria-label="Dia" value={dia} onChange={(e) => set('dia', soDig(e.target.value, 2))} />
      <input className="ob-in" inputMode="numeric" maxLength={2} placeholder="Mês" aria-label="Mês" value={mes} onChange={(e) => set('mes', soDig(e.target.value, 2))} />
      <input className="ob-in" inputMode="numeric" maxLength={4} placeholder="Ano" aria-label="Ano" value={ano} onChange={(e) => set('ano', soDig(e.target.value, 4))} />
    </div>
  );
}

function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const [passo, setPasso] = useState<Passo>('boas');
  const [hist, setHist] = useState<Passo[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const [code, setCode] = useState('');
  const [convite, setConvite] = useState<Convite | null>(null);
  const [nasc, setNasc] = useState({ dia: '', mes: '', ano: '' });
  const [tentativas, setTentativas] = useState<number | null>(null);
  const [conf, setConf] = useState<Confirmado | null>(null);
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [aceito, setAceito] = useState(false);
  const [termos, setTermos] = useState(false);
  const [eu, setEu] = useState<Eu | null>(null);

  const [celular, setCelular] = useState('');
  const [q, setQ] = useState('');
  const [igrejas, setIgrejas] = useState<Igreja[] | null>(null);
  const [igreja, setIgreja] = useState<Igreja | null>(null);
  const [pedido, setPedido] = useState({ nome: '', celular: '', tipo: 'membro' as 'membro' | 'congregado' | 'visitante' });
  const [pedidoInfo, setPedidoInfo] = useState<Pedido | null>(null);

  const ir = (p: Passo) => { setErro(''); setHist((h) => [...h, passo]); setPasso(p); };
  const voltar = () => { setErro(''); setHist((h) => { const n = h.slice(); setPasso(n.pop() ?? 'boas'); return n; }); };

  // Já entrou? Vai direto para o app. Link de convite (/c/CODIGO) chega com ?codigo=.
  useEffect(() => {
    const c = params.get('codigo');
    if (c) {
      setCode(c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
      setPasso('codigo');
      window.history.replaceState(null, '', '/pages/entrarApp');
      return;
    }
    if (params.get('tela') === 'entrar') { setPasso('entrar'); return; }
    appApi.get('/eu').then(() => router.replace('/pages/app')).catch(() => {
      const token = localStorage.getItem(PEDIDO_KEY);
      if (!token) return;
      appApi.get<Pedido>(`/pedido/${token}`).then(({ data }) => {
        setPedidoInfo(data);
        if (data.status === 'pendente') setPasso('aguardando');
        else if (data.status === 'recusado') setPasso('recusado');
        else localStorage.removeItem(PEDIDO_KEY);
      }).catch(() => localStorage.removeItem(PEDIDO_KEY));
    });
  }, [params, router]);

  // Busca de igrejas (nome ou cidade), com espera curta enquanto digita.
  useEffect(() => {
    if (passo !== 'buscar') return;
    const t = q.trim();
    if (t.length < 3) { setIgrejas(null); return; }
    const id = setTimeout(() => { appApi.get<Igreja[]>('/igrejas', { params: { q: t } }).then(({ data }) => setIgrejas(data)).catch(() => setIgrejas([])); }, 300);
    return () => clearTimeout(id);
  }, [q, passo]);

  async function rodar(fn: () => Promise<void>) {
    setOcupado(true); setErro('');
    try { await fn(); } finally { setOcupado(false); }
  }

  const validarCodigo = () => rodar(async () => {
    try {
      const { data } = await appApi.post<Convite>('/convite', { codigo: code });
      setConvite(data); setTentativas(null); setNasc({ dia: '', mes: '', ano: '' }); ir('convite');
    } catch (e) { setErro(mensagem(e, 'Não foi possível conferir o código. Tente de novo.')); }
  });

  const confirmarNasc = () => rodar(async () => {
    const nascimento = isoNasc(nasc.dia, nasc.mes, nasc.ano);
    if (!nascimento) { setErro('Confira a data de nascimento.'); return; }
    try {
      const { data } = await appApi.post<Confirmado>('/convite/nascimento', { codigo: code, nascimento });
      setConf(data); setSenha(''); setAceito(false); ir('acesso');
    } catch (e) {
      const t = (e as { response?: { data?: { tentativas?: number } } })?.response?.data?.tentativas;
      if (typeof t === 'number') setTentativas(t);
      setErro(mensagem(e, 'Não foi possível conferir a data.'));
    }
  });

  const criar = () => rodar(async () => {
    try {
      const { data } = await appApi.post<Eu>('/acesso', { etapa: conf?.etapa, senha, aceite: aceito });
      setEu(data); ir('notif');
    } catch (e) { setErro(mensagem(e, 'Não foi possível criar o acesso.')); }
  });

  const avisos = (ligar: boolean) => rodar(async () => {
    try { const { data } = await appApi.put<Eu>('/eu', { notificacoes: ligar }); setEu(data); } catch { /* segue: dá para mudar depois */ }
    ir('perfil');
  });

  const entrar = () => rodar(async () => {
    try { await appApi.post('/login', { celular, senha }); router.replace('/pages/app'); }
    catch (e) { setErro(mensagem(e, 'Não foi possível entrar. Tente de novo.')); }
  });

  const enviarPedido = () => rodar(async () => {
    const nascimento = isoNasc(nasc.dia, nasc.mes, nasc.ano);
    if (!nascimento) { setErro('Confira a data de nascimento.'); return; }
    try {
      const { data } = await appApi.post<{ token: string }>('/pedido', { id_igreja: igreja?.id_igreja, nome: pedido.nome, nascimento, celular: pedido.celular, tipo: pedido.tipo, aceite: aceito });
      localStorage.setItem(PEDIDO_KEY, data.token);
      setPedidoInfo({ status: 'pendente', mensagem: null, criado_em: new Date().toISOString(), primeiro: pedido.nome.split(' ')[0], igreja: igreja?.nome ?? '' });
      ir('aguardando');
    } catch (e) { setErro(mensagem(e, 'Não foi possível enviar o pedido.')); }
  });

  const senhaOk8 = senha.length >= 8;
  const senhaNum = /\d/.test(senha);
  const n = PASSO_N[passo];
  const temTopo = passo !== 'boas' && passo !== 'perfil' && passo !== 'hinos';
  const caixas = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ t: code[i] ?? '', cls: erro && passo === 'codigo' ? 'err' : i === code.length ? 'cur' : code[i] ? 'on' : '' })), [code, erro, passo]);
  const pode = eu?.perfil === 'regente'
    ? ['Ver e ouvir os hinos', 'Agenda do grupo e da igreja', 'Criar ensaios e editar a cifra do grupo', 'Pôr e tirar componentes']
    : eu?.perfil === 'componente'
      ? ['Ver e ouvir os hinos', 'Agenda do grupo e da igreja', 'Confirmar presença nos ensaios', 'Cifra e estrutura do grupo']
      : ['Ver os hinos e guardar favoritos', 'Eventos e avisos da igreja', 'Carteirinha de membro', 'Informe anual das contribuições'];
  const sairPedido = () => { localStorage.removeItem(PEDIDO_KEY); setPedidoInfo(null); setHist([]); setPasso('boas'); };

  if (passo === 'hinos') return <HinosVisitante onVoltar={voltar} />;

  return (
    <div className="ob">
      {passo === 'boas' && (
        <>
          <section className="ob-hero">
            <Image src={logoNeg} alt="Ceifeiro" width={132} height={40} style={{ width: 132, height: 'auto' }} priority />
            <h1>Sua igreja na palma da mão</h1>
            <p>Agenda, avisos, hinos e sua carteirinha de membro num lugar só.</p>
          </section>
          <div className="ob-b" style={{ paddingTop: 24 }}>
            <div className="ob-list">
              <div className="ob-li"><span className="ob-ic"><Calendar className="i" aria-hidden="true" /></span><span><b>Eventos e avisos</b><small>Tudo o que a secretaria publica chega aqui</small></span></div>
              <div className="ob-li"><span className="ob-ic"><Music className="i" aria-hidden="true" /></span><span><b>Hinos e departamentos</b><small>Hinário, ensaios e o seu grupo</small></span></div>
              <div className="ob-li"><span className="ob-ic"><IdCard className="i" aria-hidden="true" /></span><span><b>Carteirinha e informe</b><small>Carteira de membro digital e informe anual</small></span></div>
            </div>
          </div>
          <div className="ob-f">
            <button type="button" className="btn pri ob-lg" onClick={() => ir('codigo')}>Tenho um código de convite</button>
            <button type="button" className="btn ob-lg" onClick={() => { setQ(''); setIgreja(null); ir('buscar'); }}>Não tenho convite</button>
            <p className="ob-alt">Já tem conta? <button type="button" className="ad-lnk" onClick={() => { setSenha(''); ir('entrar'); }}>Entrar</button></p>
          </div>
        </>
      )}

      {temTopo && (
        <header className="ob-top">
          <button type="button" className="ob-voltar" aria-label="Voltar" onClick={passo === 'aguardando' || passo === 'recusado' ? sairPedido : voltar}><ChevronLeft className="i" aria-hidden="true" /></button>
          {n && (
            <>
              <div className="ob-bar" role="progressbar" aria-label="Progresso do cadastro" aria-valuemin={1} aria-valuemax={4} aria-valuenow={n}>
                {[1, 2, 3, 4].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}
              </div>
              <span className="ob-n">{n} de 4</span>
            </>
          )}
        </header>
      )}

      {passo === 'codigo' && (
        <>
          <div className="ob-b">
            <span className="ob-ic lg"><KeyRound className="i" aria-hidden="true" /></span>
            <div><h1 className="ob-h">Digite o código do convite</h1><p className="ob-p">Está na mensagem que a secretaria da sua igreja mandou pelo WhatsApp.</p></div>
            <div className="ob-code">
              {caixas.map((c, i) => <span key={i} className={c.cls} aria-hidden="true">{c.t}</span>)}
              <input aria-label="Código do convite, 6 letras e números" autoComplete="one-time-code" autoCapitalize="characters" maxLength={6} value={code}
                onChange={(e) => { setErro(''); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); }} />
            </div>
            {erro && <p className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>{erro}</span></p>}
            <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => {
              try { const t = await navigator.clipboard.readText(); setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); } catch { setErro('Não deu para colar. Digite o código.'); }
            }}>Colar código</button>
            <p className="ob-dica">Recebeu um link? Toque nele e o código entra sozinho.</p>
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" disabled={code.length !== 6 || ocupado} onClick={validarCodigo}>Continuar</button></div>
        </>
      )}

      {passo === 'convite' && convite && (
        <>
          <div className="ob-b">
            <div className="ob-ig"><span className="ob-ic"><Building2 className="i" aria-hidden="true" /></span><span><small>Convite de</small><b>{[convite.igreja, convite.cidade].filter(Boolean).join(' · ')}</b></span><span className="tag tag-ok" style={{ marginLeft: 'auto' }}>Válido</span></div>
            <div><h1 className="ob-h">Olá, {convite.primeiro}!</h1><p className="ob-p">Para proteger seus dados, confirme sua data de nascimento. Ela precisa ser igual à do cadastro da igreja.</p></div>
            <fieldset className="ob-field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="ob-l">Data de nascimento</legend>
              <div style={{ marginTop: 6 }}><Nascimento {...nasc} set={(k, v) => setNasc((s) => ({ ...s, [k]: v }))} /></div>
            </fieldset>
            {erro && (
              <div className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>{erro}{tentativas != null && tentativas > 0 && ` Restam ${tentativas} tentativa${tentativas > 1 ? 's' : ''}.`}<br />Se a data do seu cadastro estiver errada, fale com a secretaria da igreja.</span></div>
            )}
            <p className="ob-alt" style={{ textAlign: 'left' }}>Não é {convite.primeiro}? <button type="button" className="ad-lnk" onClick={() => { setCode(''); setConvite(null); setHist([]); setPasso('boas'); }}>Este convite não é meu</button></p>
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" disabled={!isoNasc(nasc.dia, nasc.mes, nasc.ano) || ocupado || tentativas === 0} onClick={confirmarNasc}>Confirmar</button></div>
        </>
      )}

      {passo === 'acesso' && conf && (
        <>
          <div className="ob-b">
            <div><h1 className="ob-h">{conf.jaTemConta ? 'Crie uma senha nova' : 'Crie seu acesso'}</h1><p className="ob-p">Você vai entrar com o celular e esta senha.</p></div>
            <div className="ob-field"><label className="ob-l" htmlFor="ob-cel">Celular</label><div className="ob-lock"><input id="ob-cel" className="ob-in" value={conf.celular ?? 'Sem celular no cadastro'} readOnly /><Lock className="i s18" aria-hidden="true" /></div><small className="ob-dica">Vem do cadastro da igreja. Para trocar, fale com a secretaria.</small></div>
            {conf.semCelular ? (
              <p className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>O seu cadastro está sem celular. Peça à secretaria para completar e mandar um convite novo.</span></p>
            ) : (
              <>
                <div className="ob-field"><label className="ob-l" htmlFor="ob-sn">Senha</label><div className="ob-lock"><input id="ob-sn" className="ob-in" type={ver ? 'text' : 'password'} autoComplete="new-password" placeholder="Crie uma senha" value={senha} onChange={(e) => setSenha(e.target.value)} /><button type="button" className="ob-olho" aria-label={ver ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setVer(!ver)}>{ver ? <EyeOff className="i s20" aria-hidden="true" /> : <Eye className="i s20" aria-hidden="true" />}</button></div></div>
                <ul className="ob-rules" aria-label="Regras da senha">
                  <li className={senhaOk8 ? 'ok' : ''}><Check className="i s18" aria-hidden="true" />Pelo menos 8 caracteres</li>
                  <li className={senhaNum ? 'ok' : ''}><Check className="i s18" aria-hidden="true" />Pelo menos um número</li>
                </ul>
                <label className="chk" style={{ alignItems: 'flex-start' }}><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} style={{ marginTop: 2 }} /><span>Li e aceito os <button type="button" className="ad-lnk" style={{ display: 'inline', minHeight: 0, padding: 0, font: 'inherit', fontWeight: 800, textDecoration: 'underline', verticalAlign: 'baseline' }} onClick={() => setTermos(true)}>termos de uso e a política de privacidade</button>. Meus dados ficam só com a minha igreja.</span></label>
              </>
            )}
            {erro && <p className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>{erro}</span></p>}
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" disabled={conf.semCelular || !senhaOk8 || !senhaNum || !aceito || ocupado} onClick={criar}>{conf.jaTemConta ? 'Salvar senha' : 'Criar acesso'}</button></div>
        </>
      )}

      {passo === 'notif' && (
        <>
          <div className="ob-b">
            <span className="ob-ic lg"><Bell className="i" aria-hidden="true" /></span>
            <div><h1 className="ob-h">Receba os avisos da igreja</h1><p className="ob-p">Avisamos no app só o que importa para você:</p></div>
            <div className="card ob-list" style={{ padding: '8px 16px' }}>
              {(eu?.perfil === 'adorador'
                ? [['Eventos e avisos', 'O que a secretaria publicar'], ['Informe anual', 'Quando o seu informe ficar pronto'], ['Carteirinha', 'Quando a igreja atualizar seus dados']]
                : [['Ensaios e apresentações', 'Quando o regente marcar ou mudar'], ['Cifra do grupo', 'Quando o regente mudar um hino'], ['Informe anual', 'Quando o seu informe ficar pronto']]
              ).map(([t, s]) => <div key={t} className="ob-li sm"><span className="ob-ic"><Bell className="i s18" aria-hidden="true" /></span><span><b>{t}</b><small>{s}</small></span></div>)}
            </div>
            <p className="ob-dica">Dá para mudar depois em Mais › Notificações.</p>
          </div>
          <div className="ob-f">
            <button type="button" className="btn pri ob-lg" disabled={ocupado} onClick={() => avisos(true)}>Quero os avisos</button>
            <button type="button" className="btn ghost ob-lg" disabled={ocupado} onClick={() => avisos(false)}>Agora não</button>
          </div>
        </>
      )}

      {passo === 'perfil' && eu && (
        <>
          <div className="ob-b" style={{ paddingTop: 40 }}>
            <div><h1 className="ob-h">Tudo pronto, {eu.primeiro}!</h1><p className="ob-p">Este é o seu acesso, montado a partir do cadastro da igreja.</p></div>
            <div className="card ob-pf">
              <span className="av" aria-hidden="true">{iniciais(eu.nome)}</span>
              <div><b>{eu.nome}</b><small>{eu.cod_membro} · {eu.igreja}</small></div>
              <span className="tag tag-ok">{eu.perfil === 'regente' ? 'Regente' : eu.perfil === 'componente' ? 'Componente' : 'Adorador'}</span>
            </div>
            <p className="ob-l">{eu.departamento ? `Departamento: ${eu.departamento}${eu.perfil === 'regente' ? ' (regente)' : ''}` : 'Sem departamento no cadastro'}</p>
            <div className="card ob-list" style={{ padding: '8px 16px' }}>
              {pode.map((x) => <div key={x} className="ob-li sm"><span className="ob-ok"><Check className="i s18" aria-hidden="true" /></span><span>{x}</span></div>)}
            </div>
            <p className="mx-note"><CircleAlert className="i s20" aria-hidden="true" /><span>Algo errado no seu departamento? A secretaria corrige no Ceifeiro e o app atualiza sozinho.</span></p>
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" onClick={() => router.replace('/pages/app')}>Começar</button></div>
        </>
      )}

      {passo === 'entrar' && (
        <>
          <form className="ob-b" id="ob-entrar" onSubmit={(e) => { e.preventDefault(); entrar(); }}>
            <div><h1 className="ob-h">Entrar</h1><p className="ob-p">Use o celular e a senha que você criou.</p></div>
            <div className="ob-field"><label className="ob-l" htmlFor="ob-ecel">Celular</label><input id="ob-ecel" className="ob-in" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 98765-4321" value={mascaraCel(celular)} onChange={(e) => setCelular(soDig(e.target.value, 11))} /></div>
            <div className="ob-field"><label className="ob-l" htmlFor="ob-esn">Senha</label><div className="ob-lock"><input id="ob-esn" className="ob-in" type={ver ? 'text' : 'password'} autoComplete="current-password" placeholder="Sua senha" value={senha} onChange={(e) => setSenha(e.target.value)} /><button type="button" className="ob-olho" aria-label={ver ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setVer(!ver)}>{ver ? <EyeOff className="i s20" aria-hidden="true" /> : <Eye className="i s20" aria-hidden="true" />}</button></div></div>
            {erro && <p className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>{erro}</span></p>}
            <button type="button" className="ad-lnk" style={{ alignSelf: 'flex-start' }} onClick={() => ir('esqueci')}>Esqueci a senha</button>
          </form>
          <div className="ob-f"><button type="submit" form="ob-entrar" className="btn pri ob-lg" disabled={celular.length < 10 || !senha || ocupado}>Entrar</button><p className="ob-alt">Primeira vez? <button type="button" className="ad-lnk" onClick={() => ir('codigo')}>Usar código de convite</button></p></div>
        </>
      )}

      {passo === 'esqueci' && (
        <>
          <div className="ob-b">
            <span className="ob-ic lg"><KeyRound className="i" aria-hidden="true" /></span>
            <div><h1 className="ob-h">Esqueceu a senha?</h1><p className="ob-p">Peça à secretaria da sua igreja um convite novo. Com ele, você confirma a data de nascimento e cria uma senha nova. Seus favoritos e playlists continuam.</p></div>
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" onClick={() => ir('codigo')}>Já tenho o convite novo</button><button type="button" className="btn ghost ob-lg" onClick={voltar}>Voltar</button></div>
        </>
      )}

      {passo === 'buscar' && (
        <div className="ob-b">
          <div><h1 className="ob-h">Qual é a sua igreja?</h1><p className="ob-p">Procure pelo nome ou pela cidade.</p></div>
          <div><div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Nome da igreja ou cidade" aria-label="Buscar igreja" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div></div>
          {igrejas && (
            <div className="card ad-list">
              {igrejas.map((g) => (
                <button key={g.id_igreja} type="button" className="ad-li" onClick={() => { setIgreja(g); setPedido({ nome: '', celular: '', tipo: 'membro' }); setNasc({ dia: '', mes: '', ano: '' }); setAceito(false); ir('pedir'); }}>
                  <span className="ic"><Building2 className="i s20" aria-hidden="true" /></span><span>{g.nome}<small>{g.cidade || ' '}</small></span><ChevronRight className="chev" aria-hidden="true" />
                </button>
              ))}
              {!igrejas.length && <p className="ob-dica" style={{ padding: 16 }}>Nenhuma igreja com esse nome.</p>}
            </div>
          )}
          <p className="mx-note"><CircleAlert className="i s20" aria-hidden="true" /><span>Não achou? Sua igreja ainda não usa o Ceifeiro. Peça à secretaria um código de convite.</span></p>
        </div>
      )}

      {passo === 'pedir' && igreja && (
        <>
          <div className="ob-b">
            <div className="ob-ig"><span className="ob-ic"><Building2 className="i" aria-hidden="true" /></span><span><small>Pedido para</small><b>{igreja.nome}</b></span></div>
            <div><h1 className="ob-h">Peça seu acesso</h1><p className="ob-p">A secretaria confere com o cadastro da igreja antes de liberar.</p></div>
            <div className="ob-field"><label className="ob-l" htmlFor="ob-pn">Nome completo</label><input id="ob-pn" className="ob-in" placeholder="Como está no cadastro" autoComplete="name" value={pedido.nome} onChange={(e) => setPedido((p) => ({ ...p, nome: e.target.value }))} /></div>
            <div className="ob-field"><span className="ob-l">Data de nascimento</span><Nascimento {...nasc} set={(k, v) => setNasc((s) => ({ ...s, [k]: v }))} /></div>
            <div className="ob-field"><label className="ob-l" htmlFor="ob-pc">Celular com WhatsApp</label><input id="ob-pc" className="ob-in" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 98765-4321" value={mascaraCel(pedido.celular)} onChange={(e) => setPedido((p) => ({ ...p, celular: soDig(e.target.value, 11) }))} /></div>
            <div className="ob-field"><span className="ob-l" id="ob-tp">Na igreja, você é</span>
              <div className="chips" role="radiogroup" aria-labelledby="ob-tp">
                {([['membro', 'Membro'], ['congregado', 'Congregado'], ['visitante', 'Visitante']] as const).map(([k, t]) => (
                  <label key={k}><input type="radio" name="ob-tp" value={k} checked={pedido.tipo === k} onChange={() => setPedido((p) => ({ ...p, tipo: k }))} />{t}</label>
                ))}
              </div>
            </div>
            <label className="chk" style={{ alignItems: 'flex-start' }}><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} style={{ marginTop: 2 }} /><span>Li e aceito os <button type="button" className="ad-lnk" style={{ display: 'inline', minHeight: 0, padding: 0, font: 'inherit', fontWeight: 800, textDecoration: 'underline', verticalAlign: 'baseline' }} onClick={() => setTermos(true)}>termos de uso e a política de privacidade</button>. A secretaria vai ver estes dados para conferir o pedido.</span></label>
            {erro && <p className="ob-err" role="alert"><CircleAlert className="i" aria-hidden="true" /><span>{erro}</span></p>}
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" disabled={pedido.nome.trim().length < 3 || !isoNasc(nasc.dia, nasc.mes, nasc.ano) || pedido.celular.length < 10 || !aceito || ocupado} onClick={enviarPedido}>Enviar pedido</button></div>
        </>
      )}

      {passo === 'aguardando' && pedidoInfo && (
        <>
          <div className="ob-b">
            <span className="ob-ic lg"><Clock className="i" aria-hidden="true" /></span>
            <div><h1 className="ob-h">Pedido enviado</h1><p className="ob-p">A secretaria da {pedidoInfo.igreja} vai conferir seus dados. Costuma levar até 2 dias.</p></div>
            <ol className="ob-tl">
              <li className="ok"><b>Pedido enviado</b><small>{new Date(pedidoInfo.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></li>
              <li className="cur"><b>Secretaria confere o cadastro</b><small>Em andamento</small></li>
              <li><b>Acesso liberado</b><small>Você recebe um código no WhatsApp para criar a senha</small></li>
            </ol>
            <div className="card ob-ig" style={{ boxShadow: 'none' }}><span className="ob-ic"><BookOpen className="i" aria-hidden="true" /></span><span><b>Enquanto isso</b><small>O hinário já está liberado para você.</small></span></div>
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" onClick={() => ir('hinos')}>Ver os hinos</button><button type="button" className="btn ghost ob-lg" onClick={() => ir('codigo')}>Já recebi o código</button></div>
        </>
      )}

      {passo === 'recusado' && pedidoInfo && (
        <>
          <div className="ob-b">
            <span className="ob-ic lg dng"><X className="i" aria-hidden="true" /></span>
            <div><h1 className="ob-h">Não deu para liberar ainda</h1><p className="ob-p">A secretaria da {pedidoInfo.igreja} não liberou o pedido.</p></div>
            {pedidoInfo.mensagem && <div className="card" style={{ boxShadow: 'none' }}><p className="ob-l">Mensagem da secretaria</p><p className="ob-p" style={{ marginTop: 6 }}>“{pedidoInfo.mensagem}”</p></div>}
          </div>
          <div className="ob-f"><button type="button" className="btn pri ob-lg" onClick={sairPedido}><MessageCircle className="i s20" aria-hidden="true" />Fazer outro pedido</button><button type="button" className="btn ghost ob-lg" onClick={() => ir('hinos')}>Ver os hinos mesmo assim</button></div>
        </>
      )}

      <Modal open={termos} onClose={() => setTermos(false)} size="lg" sheet title="Termos de uso e privacidade" subtitle="A sua igreja cuida dos seus dados; o Ceifeiro guarda para ela.">
        <div className="mx-b term"><TermosConteudo /></div>
        <div className="mx-f"><button type="button" className="btn pri" onClick={() => { setAceito(true); setTermos(false); }}>Li e aceito</button></div>
      </Modal>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={null}><Onboarding /></Suspense>;
}
