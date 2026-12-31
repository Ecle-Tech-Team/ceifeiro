'use client'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Bell, BookOpen, Building2, Calendar, Check, ChevronLeft, ChevronRight, Download, FileText, Folder, Heart, House, IdCard,
  Info, ListMusic, Lock, LogOut, MapPin, Menu, Music, MoreHorizontal, Plus, Search, Trash2, Type, Users, X,
} from 'lucide-react';

import { fila } from '@/app/api/fila';
import { Modal } from '@/app/components/ui/Modal';
import { TermosConteudo } from '@/app/components/auth/Termos';
import { arquivoDoCartao, CartaoFrente, CartaoVerso, CredencialFrente, CredencialVerso, FolhaCartao, type DadosCarteirinha, type Documento } from '@/app/components/carteirinha/Carteirinha';
import { DadosInformes, Contribuinte, InformeDoc } from '@/app/components/informe/Informe';
import {
  appApi, Aviso, CATEGORIAS, Eu, EventoGrupo, GRAUS, Hino, HinoResumo, ItemIgreja, NOME_HINARIO, Parte, TIPOS, TONS, TipoParte,
  acorde, dataBr, diaMes, iniciais, marcaHino, mensagem, nomesPartes, quando, status as statusErro, subHino,
} from '@/app/components/membroApp/appApi';
import { CabecaHino, EstruturaHino, LetraHino, ListaHinos, SemHinario } from '@/app/components/membroApp/HinoParts';
import logo from '@/public/marca/svg/ceifeiro-icone.svg';

// App do membro (canvas: Adoração). Perfis: Adorador (todos), Componente e Regente (grupo de louvor).
// O perfil vem do departamento no cadastro; a API confere tudo de novo a cada chamada.

type Tela = 'inicio' | 'adoracao' | 'hinario' | 'hinos' | 'hino' | 'editEst' | 'pesquisa' | 'favoritos' | 'biblioteca' | 'playlist' | 'notificacoes'
  | 'igreja' | 'agenda' | 'grupo' | 'componentes' | 'hinGrupo' | 'mais' | 'mudar' | 'carteirinha' | 'informe';
type Inicio = { agenda: ItemIgreja[]; avisos: Aviso[]; recentes: HinoResumo[]; playlists: { id_playlist: number; nome: string; descricao: string | null; n: number }[]; nao_lidas: number };
type Playlist = { id_playlist: number; nome: string; descricao: string | null; hinos: HinoResumo[] };
type Notif = { id_notif: number; titulo: string; mensagem: string; lida: boolean; criado_em: string };
type Grupo = { nome: string; igreja: string; papel: 'componente' | 'regente'; componentes: { id_membro: number; nome: string; regente: boolean }[]; n_hinos: number; n_categorias: number };
type Informes = { anos: number[]; igreja: string; lista: { ano: number; pedido_em: string | null; pronto_em: string | null; status: 'nenhum' | 'preparo' | 'pronto' }[] };
type ItemAgenda = { chave: string; origem: 'ensaio' | 'apresentacao' | 'matriz' | 'local' | 'grupo'; titulo: string; data: string; hora: string | null; local: string | null; grupo?: EventoGrupo; igreja?: ItemIgreja };
type Rascunho = { tom: number; bpm: number; compasso: string; nota: string; partes: Parte[]; avisar: boolean };
type FormEvento = { id?: number; tipo: 'ensaio' | 'apresentacao'; titulo: string; data: string; hora: string; local: string; descricao: string; pedir_presenca: boolean; na_igreja: boolean; repertorio: HinoResumo[] };

const NAVS: Record<Eu['perfil'], Tela[]> = { regente: ['inicio', 'adoracao', 'agenda', 'grupo', 'mais'], componente: ['inicio', 'adoracao', 'agenda', 'grupo', 'mais'], adorador: ['inicio', 'adoracao', 'pesquisa', 'favoritos', 'mais'] };
const ND: Partial<Record<Tela, [string, React.ElementType, Tela[]]>> = {
  inicio: ['Início', House, ['inicio', 'igreja']],
  adoracao: ['Adoração', Music, ['adoracao', 'hinario', 'hinos', 'hino', 'biblioteca', 'playlist', 'editEst']],
  agenda: ['Agenda', Calendar, ['agenda']],
  grupo: ['Grupo', Users, ['grupo', 'componentes', 'hinGrupo']],
  pesquisa: ['Pesquisa', Search, ['pesquisa']],
  favoritos: ['Favoritos', Heart, ['favoritos']],
  mais: ['Mais', Menu, ['mais', 'mudar', 'carteirinha', 'informe', 'notificacoes']],
};
const TAG: Record<ItemAgenda['origem'], [string, string]> = { ensaio: ['tag tag-and', 'Ensaio do grupo'], apresentacao: ['tag tag-ok', 'Apresentação do grupo'], grupo: ['tag tag-ok', 'Apresentação'], matriz: ['tag tag-mat', 'Igreja · Matriz'], local: ['tag tag-loc', 'Igreja · Local'] };
const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const chave = (h: { hinario: string; numero: number }) => `${h.hinario}:${h.numero}`;

function CartaoEvento({ e, onAbrir }: { e: ItemAgenda; onAbrir: () => void }) {
  const { dia, mes } = diaMes(e.data);
  return (
    <div className="card ad-ev">
      <button type="button" className="hit" aria-label={`Ver ${e.titulo}`} onClick={onAbrir} />
      <span className="bd-d" aria-hidden="true">{dia}<small>{mes}</small></span>
      <div><p className="ad-ev-t">{e.titulo}</p><p className="ad-ev-s">{quando(e.data, e.hora)}</p><span className={TAG[e.origem][0]}>{e.grupo?.tipo === 'apresentacao' && e.grupo.na_igreja ? 'Apresentação do grupo' : e.origem === 'grupo' ? `Apresentação · ${e.igreja?.dep_nome ?? 'grupo'}` : TAG[e.origem][1]}</span></div>
    </div>
  );
}

// O que acabou de ser tocado (favorito, presença) pode ainda estar a caminho: a leitura espera
// chegar, senão traria a situação de antes do toque.
async function ler<T>(url: string, params?: Record<string, string>) {
  await fila.esvaziar();
  return appApi.get<T>(url, params ? { params } : undefined);
}

export default function AppMembro() {
  const router = useRouter();
  const [eu, setEu] = useState<Eu | null>(null);
  const [tela, setTela] = useState<Tela>('inicio');
  const [pilha, setPilha] = useState<Tela[]>([]);
  const [toast, setToast] = useState('');
  const flash = useCallback((m: string) => { setToast(m); window.setTimeout(() => setToast(''), 2400); }, []);
  const falha = useCallback((e: unknown, padrao: string) => {
    if (statusErro(e) === 401) { router.replace('/pages/entrarApp?tela=entrar'); return; }
    flash(mensagem(e, padrao));
  }, [flash, router]);

  // Dados
  const [inicio, setInicio] = useState<Inicio | null>(null);
  const [agendaGrupo, setAgendaGrupo] = useState<EventoGrupo[] | null>(null);
  const [igreja, setIgreja] = useState<{ agenda: ItemIgreja[]; avisos: Aviso[] } | null>(null);
  const [lista, setLista] = useState<HinoResumo[] | null>(null);
  const [q, setQ] = useState('');
  const [busca, setBusca] = useState<HinoResumo[] | null>(null);
  const [favs, setFavs] = useState<HinoResumo[] | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null);
  const [playlistSel, setPlaylistSel] = useState<number | null>(null);
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const [hinGrupo, setHinGrupo] = useState<HinoResumo[] | null>(null);
  const [cat, setCat] = useState('Todas');
  const [cart, setCart] = useState<(DadosCarteirinha & { credencial?: boolean }) | null>(null);
  const [docCartao, setDocCartao] = useState<Documento>('carteirinha');
  const docDoCartao: Documento = cart?.credencial ? docCartao : 'carteirinha'; // perdeu o cargo: volta para a carteirinha
  const [lado, setLado] = useState<'frente' | 'verso'>('frente');
  const [informes, setInformes] = useState<Informes | null>(null);
  const [informeDoc, setInformeDoc] = useState<{ d: DadosInformes; c: Contribuinte } | null>(null);
  const [hino, setHino] = useState<Hino | null>(null);
  const [fonte, setFonte] = useState(17);
  const [filtro, setFiltro] = useState<'todos' | 'grupo' | 'igreja'>('todos');
  const [erroHinos, setErroHinos] = useState(false);

  // Modais
  const [evSel, setEvSel] = useState<ItemAgenda | null>(null);
  const [form, setForm] = useState<FormEvento | null>(null);
  const [menuHino, setMenuHino] = useState(false);
  const [novaPl, setNovaPl] = useState<{ nome: string; descricao: string; addHino: boolean } | null>(null);
  const [rasc, setRasc] = useState<Rascunho | null>(null);
  const [acSel, setAcSel] = useState<{ p: number; j: number } | null>(null);
  const [pedirAno, setPedirAno] = useState<number | null>(null);
  const [solicitar, setSolicitar] = useState(false);
  const [addComp, setAddComp] = useState<{ q: string; lista: { id_membro: number; nome: string; dep_nome: string | null }[] } | null>(null);
  const [addHino, setAddHino] = useState<{ q: string; lista: HinoResumo[]; categoria: string; paraRep: boolean } | null>(null);
  const [confirmar, setConfirmar] = useState<{ titulo: string; texto: string; botao: string; acao: () => Promise<void> } | null>(null);
  const [termos, setTermos] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const temGrupo = eu?.perfil === 'componente' || eu?.perfil === 'regente';
  const regente = eu?.perfil === 'regente';
  const hoje = hojeIso();

  const ir = useCallback((t: Tela, empilhar = true) => {
    setPilha((p) => (empilhar ? [...p, tela] : []));
    setTela(t); setQ(''); setBusca(null);
    document.querySelector('.ma .phone-body')?.scrollTo({ top: 0 });
  }, [tela]);
  const voltar = () => { setPilha((p) => { const n = p.slice(); setTela(n.pop() ?? 'inicio'); return n; }); };

  // Sessão
  useEffect(() => {
    appApi.get<Eu>('/eu').then(({ data }) => setEu(data)).catch(() => router.replace('/pages/entrarApp'));
  }, [router]);

  const carregarInicio = useCallback(() => {
    appApi.get<Inicio>('/inicio').then(({ data }) => setInicio(data)).catch((e) => falha(e, 'Não foi possível carregar o início.'));
  }, [falha]);
  const carregarAgendaGrupo = useCallback(() => {
    ler<EventoGrupo[]>('/grupo/agenda').then(({ data }) => setAgendaGrupo(data)).catch((e) => falha(e, 'Não foi possível carregar a agenda do grupo.'));
  }, [falha]);
  const carregarIgreja = useCallback(() => {
    appApi.get<{ agenda: ItemIgreja[]; avisos: Aviso[] }>('/igreja').then(({ data }) => setIgreja(data)).catch((e) => falha(e, 'Não foi possível carregar a agenda da igreja.'));
  }, [falha]);
  const carregarPlaylists = useCallback(() => {
    appApi.get<Playlist[]>('/playlists').then(({ data }) => setPlaylists(data)).catch((e) => falha(e, 'Não foi possível carregar as playlists.'));
  }, [falha]);
  const carregarGrupo = useCallback(() => {
    appApi.get<Grupo>('/grupo').then(({ data }) => setGrupo(data)).catch((e) => falha(e, 'Não foi possível carregar o grupo.'));
  }, [falha]);
  const carregarHinGrupo = useCallback(() => {
    appApi.get<HinoResumo[]>('/grupo/hinario').then(({ data }) => setHinGrupo(data)).catch((e) => falha(e, 'Não foi possível carregar o hinário do grupo.'));
  }, [falha]);

  // Cada tela busca o que precisa.
  useEffect(() => {
    if (!eu) return;
    if (tela === 'inicio') { carregarInicio(); if (temGrupo) carregarAgendaGrupo(); }
    if (tela === 'adoracao' && !inicio) carregarInicio();
    if (tela === 'igreja' || tela === 'agenda') carregarIgreja();
    if (tela === 'agenda' && temGrupo) carregarAgendaGrupo();
    if (tela === 'favoritos') ler<HinoResumo[]>('/favoritos').then(({ data }) => setFavs(data)).catch((e) => falha(e, 'Não foi possível carregar os favoritos.'));
    if (tela === 'biblioteca' || tela === 'playlist') carregarPlaylists();
    if (tela === 'notificacoes') appApi.get<Notif[]>('/notificacoes').then(({ data }) => { setNotifs(data); setInicio((i) => (i ? { ...i, nao_lidas: 0 } : i)); }).catch((e) => falha(e, 'Não foi possível carregar os avisos.'));
    if (tela === 'grupo' || tela === 'componentes') carregarGrupo();
    if (tela === 'hinGrupo') carregarHinGrupo();
    if (tela === 'carteirinha') appApi.get<Omit<DadosCarteirinha, 'id_membro'>>('/carteirinha').then(({ data }) => setCart({ ...data, id_membro: 0 })).catch((e) => falha(e, 'Não foi possível carregar a carteirinha.'));
    if (tela === 'informe') appApi.get<Informes>('/informes').then(({ data }) => setInformes(data)).catch((e) => falha(e, 'Não foi possível carregar os informes.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela, eu?.perfil]);

  // Lista do hinário e busca.
  useEffect(() => {
    if (!eu || !['hinario', 'hinos', 'pesquisa'].includes(tela)) return;
    let ativo = true;
    const termo = q.trim();
    const id = window.setTimeout(() => {
      setErroHinos(false);
      const req = tela === 'pesquisa'
        ? (termo ? ler<HinoResumo[]>('/busca', { q: termo }) : Promise.resolve({ data: null as HinoResumo[] | null }))
        : ler<HinoResumo[]>(`/hinos/${tela === 'hinos' ? 'geral' : eu.hinario}`, termo ? { q: termo } : undefined);
      req.then(({ data }) => { if (!ativo) return; if (tela === 'pesquisa') setBusca(data); else setLista(data); })
        .catch((e) => { if (!ativo) return; if (statusErro(e) === 503) setErroHinos(true); else falha(e, 'Não foi possível carregar os hinos.'); if (tela !== 'pesquisa') setLista([]); });
    }, termo ? 250 : 0);
    return () => { ativo = false; window.clearTimeout(id); };
  }, [tela, q, eu, falha]);

  // Hinos já abertos reabrem na hora. Não dá para buscar antes do toque: a API põe cada hino lido
  // nos "vistos recentemente".
  const hinos = useRef(new Map<string, Hino>());
  const pedido = useRef('');
  // O que mudar no hino aberto (favorito, playlist, cifra) vale também para a próxima vez.
  useEffect(() => { if (hino) hinos.current.set(chave(hino), hino); }, [hino]);

  async function abrirHino(h: { hinario: string; numero: number }) {
    const k = chave(h);
    pedido.current = k;
    const guardado = hinos.current.get(k);
    if (guardado) { setHino(guardado); ir('hino'); }
    try {
      const { data } = await ler<Hino>(`/hino/${h.hinario}/${h.numero}`);
      if (pedido.current !== k) return; // já tocou em outro
      if (guardado) setHino((x) => (x && chave(x) === k && !fila.ver().pendentes ? data : x));
      else { setHino(data); ir('hino'); }
    } catch (e) { if (!guardado && pedido.current === k) falha(e, 'Não foi possível abrir o hino.'); }
  }

  // O coração muda no toque; se o servidor recusar, volta.
  function favoritar(h: HinoResumo | Hino) {
    const ligar = !h.fav;
    const marcar = (fav: boolean) => {
      const troca = <T extends HinoResumo>(arr: T[] | null) => arr?.map((x) => (chave(x) === chave(h) ? { ...x, fav } : x)) ?? null;
      setLista(troca); setBusca(troca);
      setFavs((f) => {
        if (!f) return f;
        const resto = f.filter((x) => chave(x) !== chave(h));
        return fav ? [{ hinario: h.hinario, numero: h.numero, titulo: h.titulo, autor: h.autor, fav }, ...resto] : resto;
      });
      const guardado = hinos.current.get(chave(h));
      if (guardado) hinos.current.set(chave(h), { ...guardado, fav });
      setHino((x) => (x && chave(x) === chave(h) ? { ...x, fav } : x));
    };
    marcar(ligar);
    flash(ligar ? 'Guardado nos favoritos' : 'Removido dos favoritos');
    const url = `/favoritos/${h.hinario}/${h.numero}`;
    fila.incluir({
      enviar: () => (ligar ? appApi.put(url) : appApi.delete(url)),
      exclusao: !ligar,
      ok: () => {},
      falhou: (e) => { marcar(!ligar); if (e) falha(e, 'Não foi possível mudar o favorito.'); },
    });
  }

  // Preferências da conta: mesma ideia.
  function preferir(novo: Partial<Pick<Eu, 'notificacoes' | 'hinario'>>) {
    if (!eu) return;
    const antes = Object.fromEntries(Object.keys(novo).map((k) => [k, eu[k as keyof Eu]])) as Partial<Eu>;
    setEu({ ...eu, ...novo });
    fila.incluir({
      enviar: () => appApi.put<Eu>('/eu', novo),
      ok: () => {},
      falhou: (e) => { setEu((x) => x && { ...x, ...antes }); if (e) falha(e, 'Não foi possível mudar.'); },
    });
  }

  // ---- Agenda combinada (grupo + igreja) ----
  const itensGrupo: ItemAgenda[] = useMemo(() => (agendaGrupo ?? []).map((g) => ({ chave: `g${g.id}`, origem: g.tipo, titulo: g.titulo, data: g.data, hora: g.hora, local: g.local, grupo: g })), [agendaGrupo]);
  const itensIgreja: ItemAgenda[] = useMemo(() => (igreja?.agenda ?? inicio?.agenda ?? [])
    // A apresentação do próprio grupo já aparece como item do grupo.
    .filter((i) => !(i.tipo === 'apresentacao' && agendaGrupo?.some((g) => g.id === i.id)))
    .map((i) => ({ chave: `i${i.tipo}${i.id}`, origem: i.origem, titulo: i.titulo, data: i.data, hora: i.hora, local: i.local, igreja: i })), [igreja, inicio, agendaGrupo]);
  const ordenar = (a: ItemAgenda, b: ItemAgenda) => `${a.data}${a.hora ?? ''}`.localeCompare(`${b.data}${b.hora ?? ''}`);
  const agendaTela = [...(filtro !== 'igreja' ? itensGrupo : []), ...(filtro !== 'grupo' ? itensIgreja : [])].filter((e) => e.data >= hoje).sort(ordenar);
  const proximos = (temGrupo ? [...itensGrupo, ...itensIgreja] : itensIgreja).filter((e) => e.data >= hoje).sort(ordenar).slice(0, 3);

  function presenca(st: 'vai' | 'nao') {
    const g = evSel?.grupo;
    if (!g || g.minha === st) return;
    const aplicar = (novo: EventoGrupo) => {
      setAgendaGrupo((a) => a?.map((x) => (x.id === novo.id ? novo : x)) ?? null);
      setEvSel((e) => (e?.grupo?.id === novo.id ? { ...e, grupo: novo } : e));
    };
    const saiu = (k: 'vai' | 'nao') => (g.minha === k ? 1 : 0), entrou = (k: 'vai' | 'nao') => (st === k ? 1 : 0);
    aplicar({ ...g, minha: st, vao: g.vao - saiu('vai') + entrou('vai'), nao_vao: g.nao_vao - saiu('nao') + entrou('nao') });
    fila.incluir({
      enviar: () => appApi.put<EventoGrupo>(`/grupo/agenda/${g.id}/presenca`, { status: st }),
      // Com outro toque a caminho, a resposta deste já está velha.
      ok: (r) => { if (fila.ver().pendentes <= 1) aplicar((r as { data: EventoGrupo }).data); },
      falhou: (e) => { aplicar(g); if (e) falha(e, 'Não foi possível salvar a resposta.'); },
    });
  }

  function novoEvento() {
    setForm({ tipo: 'ensaio', titulo: '', data: '', hora: '19:30', local: '', descricao: '', pedir_presenca: true, na_igreja: false, repertorio: [] });
  }
  async function salvarEvento() {
    if (!form) return;
    setOcupado(true);
    try {
      const body = { ...form, repertorio: form.repertorio.map((h) => ({ hinario: h.hinario, numero: h.numero })) };
      if (form.id) await appApi.put(`/grupo/agenda/${form.id}`, body); else await appApi.post('/grupo/agenda', body);
      setForm(null); setEvSel(null); carregarAgendaGrupo();
      flash(form.id ? 'Agenda atualizada. O grupo foi avisado.' : 'Salvo. Os componentes receberam um aviso no app.');
    } catch (e) { falha(e, 'Não foi possível salvar.'); } finally { setOcupado(false); }
  }

  // ---- Estrutura e cifra (regente) ----
  function editarEstrutura() {
    if (!hino) return;
    const g = hino.grupo;
    setRasc({
      tom: g?.tom ?? 0, bpm: g?.bpm ?? 72, compasso: g?.compasso ?? '4/4', nota: g?.nota ?? '', avisar: true,
      partes: g?.partes?.length ? g.partes.map((p) => ({ k: p.k, obs: p.obs ?? '', c: [...(p.c ?? [])] })) : hino.partes.map((p) => ({ k: p.k, obs: '', c: [] })),
    });
    ir('editEst');
  }
  const setR = (fn: (r: Rascunho) => void) => setRasc((r) => { if (!r) return r; const n: Rascunho = JSON.parse(JSON.stringify(r)); fn(n); return n; });
  async function salvarEstrutura() {
    if (!hino || !rasc) return;
    setOcupado(true);
    try {
      await appApi.put(`/grupo/estrutura/${hino.hinario}/${hino.numero}`, { ...rasc, partes: rasc.partes.map((p) => ({ k: p.k, obs: p.obs ?? '', c: p.c ?? [] })) });
      const { data } = await appApi.get<Hino>(`/hino/${hino.hinario}/${hino.numero}`);
      setHino(data); setRasc(null); voltar();
      flash(rasc.avisar ? 'Cifra salva. O grupo foi avisado.' : 'Cifra salva');
    } catch (e) { falha(e, 'Não foi possível salvar a cifra.'); } finally { setOcupado(false); }
  }

  // ---- Playlists ----
  async function criarPlaylist() {
    if (!novaPl) return;
    try {
      const { data } = await appApi.post<Playlist>('/playlists', { nome: novaPl.nome, descricao: novaPl.descricao });
      if (novaPl.addHino && hino) await appApi.put(`/playlists/${data.id_playlist}/${hino.hinario}/${hino.numero}`);
      setNovaPl(null); carregarPlaylists();
      if (hino && novaPl.addHino) setHino({ ...hino, playlists: [...hino.playlists, { id_playlist: data.id_playlist, nome: data.nome }] });
      flash(novaPl.addHino ? `Adicionado à playlist ${data.nome}` : 'Playlist criada');
    } catch (e) { falha(e, 'Não foi possível criar a playlist.'); }
  }
  async function noPlaylist(id: number, nome: string) {
    if (!hino) return;
    try { await appApi.put(`/playlists/${id}/${hino.hinario}/${hino.numero}`); setMenuHino(false); flash(`Adicionado à playlist ${nome}`); }
    catch (e) { falha(e, 'Não foi possível adicionar.'); }
  }

  // ---- Grupo (regente) ----
  useEffect(() => {
    if (!addComp) return;
    const termo = addComp.q.trim();
    if (termo.length < 2) return;
    const id = window.setTimeout(() => {
      appApi.get<{ id_membro: number; nome: string; dep_nome: string | null }[]>('/grupo/candidatos', { params: { q: termo } })
        .then(({ data }) => setAddComp((a) => (a && a.q.trim() === termo ? { ...a, lista: data } : a))).catch(() => {});
    }, 250);
    return () => window.clearTimeout(id);
  }, [addComp?.q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!addHino || !eu) return;
    const termo = addHino.q.trim();
    if (!termo) return;
    const id = window.setTimeout(() => {
      appApi.get<HinoResumo[]>('/busca', { params: { q: termo } })
        .then(({ data }) => setAddHino((a) => (a && a.q.trim() === termo ? { ...a, lista: data.slice(0, 20) } : a))).catch(() => {});
    }, 250);
    return () => window.clearTimeout(id);
  }, [addHino?.q]); // eslint-disable-line react-hooks/exhaustive-deps

  async function porComponente(m: { id_membro: number; nome: string; dep_nome: string | null }) {
    setConfirmar({
      titulo: `Pôr ${m.nome.split(' ')[0]} no grupo?`,
      texto: m.dep_nome ? `${m.nome} sai do departamento ${m.dep_nome} e entra no ${grupo?.nome ?? 'grupo'}. Cada membro fica num departamento só.` : `${m.nome} entra no ${grupo?.nome ?? 'grupo'}.`,
      botao: 'Pôr no grupo',
      acao: async () => { await appApi.post('/grupo/componentes', { id_membro: m.id_membro }); setAddComp(null); carregarGrupo(); flash(`${m.nome.split(' ')[0]} agora está no grupo`); },
    });
  }
  function tirarComponente(c: { id_membro: number; nome: string }) {
    setConfirmar({
      titulo: `Tirar ${c.nome.split(' ')[0]} do grupo?`,
      texto: `${c.nome} fica sem departamento no cadastro. A secretaria pode pôr em outro depois.`,
      botao: 'Tirar do grupo',
      acao: async () => { await appApi.delete(`/grupo/componentes/${c.id_membro}`); carregarGrupo(); flash('Componente removido'); },
    });
  }

  // ---- Informe ----
  async function verInforme(ano: number) {
    try {
      const { data } = await appApi.get<Omit<DadosInformes, 'contribuintes' | 'sem_contribuinte' | 'emitido_por'> & { contribuinte: Contribuinte }>(`/informes/${ano}`);
      const { contribuinte, ...igr } = data;
      setInformeDoc({ d: { ...igr, sem_contribuinte: '0', emitido_por: null, contribuintes: [contribuinte] }, c: contribuinte });
    } catch (e) { falha(e, 'Não foi possível abrir o informe.'); }
  }
  function imprimir(nomeArquivo: string) {
    const titulo = document.title;
    const restaurar = () => { document.title = titulo; window.removeEventListener('afterprint', restaurar); };
    window.addEventListener('afterprint', restaurar);
    document.title = nomeArquivo.replace(/[\\/:*?"<>|]+/g, '');
    window.setTimeout(() => window.print(), 50);
  }

  async function sair() {
    await fila.esvaziar();
    try { await appApi.post('/sair'); } catch { /* a sessão some de qualquer jeito */ }
    router.replace('/pages/entrarApp');
  }

  if (!eu) return <div className="ma"><p className="ma-carreg">Carregando...</p></div>;

  const nav = NAVS[eu.perfil];
  const mostraNav = tela !== 'editEst';
  const validade = `12/${new Date().getFullYear() + 1}`;
  const hinGrupoFiltrado = (hinGrupo ?? []).filter((h) => cat === 'Todas' || h.categoria === cat);
  const papel = eu.perfil === 'regente' ? `Regente · ${eu.departamento}` : eu.perfil === 'componente' ? `Componente · ${eu.departamento}` : eu.departamento ? `Membro · ${eu.departamento}` : 'Membro';
  const nomes = rasc ? nomesPartes(rasc.partes) : [];
  const pendente = informes?.lista.find((i) => i.status === 'preparo');
  const anoLivre = informes?.anos.find((a) => informes.lista.find((i) => i.ano === a)?.status === 'nenhum');
  const plAtual = playlists?.find((p) => p.id_playlist === playlistSel) ?? null;

  return (
    <div className="ma">
      <header className="ad-top">
        <Image src={logo} alt="Ceifeiro" width={40} height={40} priority />
        <div><b>{eu.igreja}</b></div>
        {eu.perfil !== 'adorador' && <button type="button" className="ad-ib" aria-label="Favoritos" onClick={() => ir('favoritos')}><Heart className="i s20" aria-hidden="true" /></button>}
        <button type="button" className="ad-ib" aria-label={inicio?.nao_lidas ? `Notificações, ${inicio.nao_lidas} novas` : 'Notificações'} onClick={() => ir('notificacoes')}>
          <Bell className="i s20" aria-hidden="true" />{inicio?.nao_lidas ? <span className="ad-dot" aria-hidden="true" /> : null}
        </button>
      </header>

      <main className={`phone-body${mostraNav ? '' : ' sem-nav'}`}>
        {/* INÍCIO */}
        {tela === 'inicio' && (
          <>
            <section className="ad-hello">
              <h1>A Paz, {eu.primeiro}!</h1>
              <p>{eu.perfil === 'regente' ? `Regente do ${eu.departamento}. Veja o que vem por aí.` : eu.perfil === 'componente' ? `${eu.departamento}. Veja os próximos ensaios.` : 'Hinos para adorar e as novidades da igreja.'}</p>
            </section>
            <div className="ad-sec"><h2>{temGrupo ? 'Próximas atividades' : 'Na igreja'}</h2><button type="button" className="ad-lnk" onClick={() => ir(temGrupo ? 'agenda' : 'igreja')}>{temGrupo ? 'Ver agenda' : 'Ver todos'}</button></div>
            {inicio ? (proximos.length ? proximos.map((e) => <CartaoEvento key={e.chave} e={e} onAbrir={() => setEvSel(e)} />) : <p className="list-n">Nada marcado por enquanto.</p>) : <p className="list-n">Carregando...</p>}
            {!!inicio?.avisos.length && (
              <div className="card ad-list">
                {inicio.avisos.slice(0, 2).map((a) => (
                  <button key={a.id} type="button" className="ad-li" onClick={() => ir('igreja')}><span className="ic"><Info className="i s20" aria-hidden="true" /></span><span>{a.titulo}<small>Aviso da igreja · {dataBr(a.criado_em)}</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
                ))}
              </div>
            )}
            <div className="ad-sec"><h2>Da igreja para você</h2></div>
            <div className="ad-tiles">
              <button type="button" className="ad-tile" onClick={() => ir('carteirinha')}><span className="ic"><IdCard className="i" aria-hidden="true" /></span><b>Minha carteirinha</b><small>Carteira de membro digital</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('informe')}><span className="ic"><FileText className="i" aria-hidden="true" /></span><b>Informe anual</b><small>Peça o informe das suas contribuições</small></button>
            </div>
            {!temGrupo && !!inicio?.playlists.length && (
              <>
                <div className="ad-sec"><h2>Minha biblioteca</h2><button type="button" className="ad-lnk" onClick={() => ir('biblioteca')}>Ver todas</button></div>
                <div className="ad-hs">
                  {inicio.playlists.map((p) => (
                    <button key={p.id_playlist} type="button" className="ad-hc" onClick={() => { setPlaylistSel(p.id_playlist); ir('playlist'); }}><span className="cv" style={{ background: '#22503C', color: '#fff' }}><Folder className="i" aria-hidden="true" /></span><b>{p.nome}</b><small>{p.n} hinos</small></button>
                  ))}
                </div>
              </>
            )}
            {!!inicio?.recentes.length && (
              <>
                <div className="ad-sec"><h2>Vistos recentemente</h2><button type="button" className="ad-lnk" onClick={() => ir('adoracao')}>Ver todos</button></div>
                <div className="ad-hs">
                  {inicio.recentes.map((h) => (
                    <button key={chave(h)} type="button" className="ad-hc" onClick={() => abrirHino(h)}><span className="cv"><Music className="i" aria-hidden="true" /></span><b>{h.titulo}</b><small>{subHino(h)}</small></button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* ADORAÇÃO */}
        {tela === 'adoracao' && (
          <>
            <h1 className="mtitle">Adoração</h1>
            <div><div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Buscar hino..." aria-label="Buscar hino" onFocus={() => ir('pesquisa')} /></div></div>
            <div className="ad-tiles">
              <button type="button" className="ad-tile" onClick={() => ir('hinario')}><span className="ic"><BookOpen className="i" aria-hidden="true" /></span><b>Hinário</b><small>{NOME_HINARIO[eu.hinario]}</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('hinos')}><span className="ic"><Music className="i" aria-hidden="true" /></span><b>Hinos Cristãos</b><small>Clássicos e autores</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('biblioteca')}><span className="ic"><Folder className="i" aria-hidden="true" /></span><b>Minha biblioteca</b><small>Suas playlists</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('favoritos')}><span className="ic"><Heart className="i" aria-hidden="true" /></span><b>Favoritos</b><small>Hinos que você guardou</small></button>
            </div>
            {!!inicio?.recentes.length && (
              <>
                <div className="ad-sec"><h2>Vistos recentemente</h2></div>
                <div className="card ad-list">
                  {inicio.recentes.map((h) => (
                    <button key={chave(h)} type="button" className="ad-li" onClick={() => abrirHino(h)}><span className="ic"><Music className="i s20" aria-hidden="true" /></span><span>{h.titulo}<small>{subHino(h)}</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* HINÁRIO / HINOS CRISTÃOS */}
        {(tela === 'hinario' || tela === 'hinos') && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Adoração</button>
            <h1 className="mtitle">{tela === 'hinario' ? NOME_HINARIO[eu.hinario] : 'Hinos Cristãos'}</h1>
            <div><div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Buscar pelo número ou título..." aria-label="Buscar hino" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
            {erroHinos ? <SemHinario /> : lista ? <ListaHinos hinos={lista} onAbrir={abrirHino} onFav={favoritar} /> : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* HINO */}
        {tela === 'hino' && hino && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
              <button type="button" className="ad-ib" aria-label="Opções do hino" onClick={() => setMenuHino(true)}><MoreHorizontal className="i s20" aria-hidden="true" /></button>
            </div>
            <CabecaHino h={hino} tom={temGrupo ? hino.grupo?.tom : null} />
            <LetraHino h={hino} fonte={fonte} />
            <EstruturaHino
              partes={(temGrupo && hino.grupo?.partes?.length ? hino.grupo.partes : hino.partes) as Parte[]}
              tom={temGrupo ? hino.grupo?.tom ?? null : null}
              titulo={temGrupo && hino.grupo?.partes?.length ? `Estrutura e cifra do grupo${hino.grupo.bpm ? ` · ${hino.grupo.bpm} bpm` : ''}${hino.grupo.compasso ? ` · ${hino.grupo.compasso}` : ''}` : 'Estrutura'}
              acao={regente ? <button type="button" className="ad-lnk" onClick={editarEstrutura}>Editar</button> : undefined}
            />
            {temGrupo && hino.grupo?.nota && (
              <section className="card hn-nota" aria-label="Anotação do regente"><p className="ed-l">Anotação do regente</p><p className="q">{hino.grupo.nota}</p><small>{[hino.grupo.atualizado_por, dataBr(hino.grupo.atualizado_em)].filter(Boolean).join(' · ')}</small></section>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button type="button" className="btn" aria-pressed={hino.fav} onClick={() => favoritar(hino)}><Heart className="i s18" aria-hidden="true" style={hino.fav ? { fill: '#e11d48', color: '#e11d48' } : undefined} />{hino.fav ? 'Favorito' : 'Favoritar'}</button>
              <button type="button" className="btn pri" onClick={() => setMenuHino(true)}><ListMusic className="i s18" aria-hidden="true" />Playlist</button>
            </div>
          </>
        )}

        {/* EDITAR ESTRUTURA E CIFRA */}
        {tela === 'editEst' && hino && rasc && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button type="button" className="ad-back" onClick={() => { setRasc(null); voltar(); }}><ChevronLeft className="i s18" aria-hidden="true" />Hino</button>
              <button type="button" className="ad-lnk" onClick={() => setR((r) => { r.partes = hino.partes.map((p) => ({ k: p.k, obs: '', c: [] })); })}>Restaurar original</button>
            </div>
            <div><p className="list-n">{hino.hinario === 'geral' ? 'Hinos Cristãos' : `${NOME_HINARIO[hino.hinario]} · nº ${hino.numero}`} · {hino.titulo}</p><h1 className="mtitle" style={{ fontSize: 26 }}>Estrutura e cifra</h1></div>
            <p className="mx-note"><Lock className="i s20" aria-hidden="true" style={{ flex: '0 0 20px' }} /><span>Aqui entram a ordem, os acordes e as observações. A letra do hino continua protegida.</span></p>
            <section className="card" style={{ paddingTop: 8, paddingBottom: 8 }} aria-label="Tom e andamento">
              <div className="hn-row"><span>Tom do grupo<small>os acordes acompanham o tom</small></span><div className="hn-step"><button type="button" aria-label="Descer meio tom" onClick={() => setR((r) => { r.tom = (r.tom + 11) % 12; })}>−</button><b>{TONS[rasc.tom]}</b><button type="button" aria-label="Subir meio tom" onClick={() => setR((r) => { r.tom = (r.tom + 1) % 12; })}>+</button></div></div>
              <div className="hn-row"><span>Andamento<small>batidas por minuto</small></span><div className="hn-step"><button type="button" aria-label="Mais devagar" onClick={() => setR((r) => { r.bpm = Math.max(40, r.bpm - 2); })}>−</button><b>{rasc.bpm}</b><button type="button" aria-label="Mais rápido" onClick={() => setR((r) => { r.bpm = Math.min(200, r.bpm + 2); })}>+</button></div></div>
              <div className="hn-row"><span>Compasso</span><div className="hn-seg" role="radiogroup" aria-label="Compasso">{['4/4', '3/4', '6/8', '2/4'].map((c) => <button key={c} type="button" role="radio" className={rasc.compasso === c ? 'on' : ''} aria-checked={rasc.compasso === c} onClick={() => setR((r) => { r.compasso = c; })}>{c}</button>)}</div></div>
            </section>
            <div><div className="ad-sec"><h2>Partes do hino</h2><span className="list-n">{rasc.partes.length} partes</span></div><p className="list-n" style={{ marginTop: 2, fontSize: 13 }}>Toque num acorde para trocar. Use as setas para mudar a ordem.</p></div>
            {rasc.partes.map((p, i) => (
              <div key={i} className="card hn-ep">
                <div className="hn-ep-h">
                  <span className="hn-ep-i" aria-hidden="true">{i + 1}</span><b>{nomes[i]}</b>
                  <button type="button" className="hn-mini" aria-label={`Subir ${nomes[i]}`} disabled={i === 0} onClick={() => setR((r) => { [r.partes[i - 1], r.partes[i]] = [r.partes[i], r.partes[i - 1]]; })}><ChevronLeft className="i s18" style={{ transform: 'rotate(90deg)' }} aria-hidden="true" /></button>
                  <button type="button" className="hn-mini" aria-label={`Descer ${nomes[i]}`} disabled={i === rasc.partes.length - 1} onClick={() => setR((r) => { [r.partes[i + 1], r.partes[i]] = [r.partes[i], r.partes[i + 1]]; })}><ChevronLeft className="i s18" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true" /></button>
                  <button type="button" className="hn-mini dng" aria-label={`Remover ${nomes[i]}`} disabled={rasc.partes.length === 1} onClick={() => setR((r) => { r.partes.splice(i, 1); })}><Trash2 className="i s18" aria-hidden="true" /></button>
                </div>
                <input className="ed-in" placeholder="Observação (ex.: só instrumental)" aria-label={`Observação de ${nomes[i]}`} maxLength={60} value={p.obs ?? ''} onChange={(e) => { const v = e.target.value; setR((r) => { r.partes[i].obs = v; }); }} />
                <div className="hn-chs">
                  {(p.c ?? []).map((g, j) => <button key={j} type="button" className="hn-ch hn-chb" aria-label={`Trocar acorde ${acorde(rasc.tom, g)}`} onClick={() => setAcSel({ p: i, j })}>{acorde(rasc.tom, g)}</button>)}
                  {(p.c?.length ?? 0) < 16 && <button type="button" className="hn-chadd" aria-label={`Adicionar acorde em ${nomes[i]}`} onClick={() => setAcSel({ p: i, j: -1 })}>+</button>}
                </div>
              </div>
            ))}
            {rasc.partes.length < 24 && (
              <div className="card"><p className="ed-l">Adicionar parte</p><div className="hn-add">{(Object.keys(TIPOS) as TipoParte[]).map((k) => <button key={k} type="button" onClick={() => setR((r) => { r.partes.push({ k, obs: '', c: [] }); })}>+ {TIPOS[k]}</button>)}</div></div>
            )}
            <section className="card">
              <label className="ed-l" htmlFor="ee-nota">Anotação do regente</label>
              <textarea id="ee-nota" className="ed-in hn-ta" rows={3} maxLength={500} placeholder="Ex.: começar só com teclado; subir meio tom na última estrofe" value={rasc.nota} onChange={(e) => { const v = e.target.value; setR((r) => { r.nota = v; }); }} />
              <p className="list-n" style={{ marginTop: 6, fontSize: 13 }}>O grupo vê a anotação junto com a cifra.</p>
            </section>
            <label className="chk"><input type="checkbox" checked={rasc.avisar} onChange={(e) => { const v = e.target.checked; setR((r) => { r.avisar = v; }); }} />Avisar os componentes da mudança</label>
          </>
        )}

        {/* PESQUISA */}
        {tela === 'pesquisa' && (
          <>
            <h1 className="mtitle">Pesquisa</h1>
            <div><div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Buscar hino, número ou autor..." aria-label="Buscar hino" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div></div>
            {erroHinos ? <SemHinario /> : busca ? <ListaHinos hinos={busca} onAbrir={abrirHino} onFav={favoritar} /> : <p className="list-n" style={{ textAlign: 'center' }}>Busque pelo número, título ou autor em todos os hinários.</p>}
          </>
        )}

        {/* FAVORITOS */}
        {tela === 'favoritos' && (
          <>
            <h1 className="mtitle">Favoritos</h1>
            {favs ? <ListaHinos hinos={favs} onAbrir={abrirHino} onFav={favoritar} vazio="Nenhum hino favoritado ainda. Toque no coração de um hino para guardar aqui." /> : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* BIBLIOTECA */}
        {tela === 'biblioteca' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Minha biblioteca</h1>
            <button type="button" className="btn-add" onClick={() => setNovaPl({ nome: '', descricao: '', addHino: false })}><Plus className="i s20" aria-hidden="true" />Nova playlist</button>
            {playlists && (playlists.length ? (
              <div className="card ad-list">
                {playlists.map((p) => (
                  <button key={p.id_playlist} type="button" className="ad-li" onClick={() => { setPlaylistSel(p.id_playlist); ir('playlist'); }}><span className="ic" style={{ background: '#22503C', color: '#fff' }}><Folder className="i s20" aria-hidden="true" /></span><span>{p.nome}<small>{p.hinos.length} hinos{p.descricao ? ` · ${p.descricao}` : ''}</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
                ))}
              </div>
            ) : <p className="list-n" style={{ textAlign: 'center' }}>Junte hinos para um culto ou ocasião. Abra um hino e toque em Playlist.</p>)}
          </>
        )}
        {tela === 'playlist' && plAtual && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Minha biblioteca</button>
            <div className="sec-row"><div><h1 className="mtitle">{plAtual.nome}</h1>{plAtual.descricao && <p className="list-n">{plAtual.descricao}</p>}</div></div>
            {plAtual.hinos.length ? (
              <div className="card ad-list">
                {plAtual.hinos.map((h) => (
                  <div key={chave(h)} className="ad-li" style={{ paddingRight: 6 }}>
                    <button type="button" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'none', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }} onClick={() => abrirHino(h)}><span className="ic" style={{ font: '800 13px var(--font-nunito),sans-serif' }}>{marcaHino(h)}</span><span>{h.titulo}<small>{subHino(h)}</small></span></button>
                    <button type="button" className="ap-heart" style={{ color: '#b42318' }} aria-label={`Tirar ${h.titulo} da playlist`} onClick={async () => { try { await appApi.delete(`/playlists/${plAtual.id_playlist}/${h.hinario}/${h.numero}`); carregarPlaylists(); } catch (e) { falha(e, 'Não foi possível tirar.'); } }}><X className="i" aria-hidden="true" /></button>
                  </div>
                ))}
              </div>
            ) : <p className="list-n" style={{ textAlign: 'center' }}>Playlist vazia. Abra um hino e toque em Playlist.</p>}
            <button type="button" className="btn" style={{ color: '#b42318' }} onClick={() => setConfirmar({ titulo: `Apagar ${plAtual.nome}?`, texto: 'Os hinos continuam no hinário; só a playlist some.', botao: 'Apagar playlist', acao: async () => { await appApi.delete(`/playlists/${plAtual.id_playlist}`); voltar(); carregarPlaylists(); flash('Playlist apagada'); } })}><Trash2 className="i s18" aria-hidden="true" />Apagar playlist</button>
          </>
        )}

        {/* NOTIFICAÇÕES */}
        {tela === 'notificacoes' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Notificações</h1>
            <label className="chk"><input type="checkbox" checked={eu.notificacoes} onChange={(e) => preferir({ notificacoes: e.target.checked })} />Mostrar o ponto vermelho quando chegar aviso novo</label>
            {notifs ? (notifs.length ? (
              <div className="card ad-list">
                {notifs.map((n) => <div key={n.id_notif} className="ad-li" style={{ cursor: 'default', alignItems: 'flex-start' }}><span className="ic"><Bell className="i s20" aria-hidden="true" /></span><span style={{ fontWeight: n.lida ? 700 : 800 }}>{n.titulo}<small>{n.mensagem}</small><small style={{ marginTop: 4, fontSize: 12 }}>{new Date(n.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></span></div>)}
              </div>
            ) : <p className="list-n" style={{ textAlign: 'center' }}>Nenhum aviso por enquanto.</p>) : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* NA IGREJA */}
        {tela === 'igreja' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Na igreja</h1>
            <p className="list-n" style={{ marginTop: -8 }}>Eventos e avisos da {eu.igreja}, vindos do Ceifeiro.</p>
            {igreja ? (
              <>
                {itensIgreja.filter((e) => e.data >= hoje).sort(ordenar).map((e) => <CartaoEvento key={e.chave} e={e} onAbrir={() => setEvSel(e)} />)}
                {!itensIgreja.length && <p className="list-n">Nenhum evento marcado.</p>}
                {!!igreja.avisos.length && (
                  <>
                    <div className="ad-sec"><h2>Avisos</h2></div>
                    {igreja.avisos.map((a) => (
                      <div key={a.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div className="sec-row"><b style={{ color: '#0f172a' }}>{a.titulo}</b><span className={a.origem === 'matriz' ? 'tag tag-mat' : 'tag tag-off'}>{a.origem === 'matriz' ? 'Matriz' : 'Aviso'}</span></div>
                        <p style={{ fontSize: 15, lineHeight: 1.5, color: '#334155', whiteSpace: 'pre-line' }}>{a.conteudo}</p>
                        <small className="list-n">{dataBr(a.criado_em)}</small>
                      </div>
                    ))}
                  </>
                )}
              </>
            ) : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* AGENDA */}
        {tela === 'agenda' && temGrupo && (
          <>
            <h1 className="mtitle">Agenda</h1>
            <div className="seg" role="radiogroup" aria-label="Filtrar agenda">
              {([['todos', 'Tudo'], ['grupo', 'Do grupo'], ['igreja', 'Da igreja']] as const).map(([k, t]) => <label key={k}><input type="radio" name="ad-f" checked={filtro === k} onChange={() => setFiltro(k)} />{t}</label>)}
            </div>
            {regente && <button type="button" className="btn-add" onClick={novoEvento}><Plus className="i s20" aria-hidden="true" />Novo ensaio ou evento</button>}
            {agendaGrupo && igreja ? (agendaTela.length ? agendaTela.map((e) => <CartaoEvento key={e.chave} e={e} onAbrir={() => setEvSel(e)} />) : <p className="list-n" style={{ textAlign: 'center' }}>Nada marcado por enquanto.</p>) : <p className="ma-carreg">Carregando...</p>}
            <p className="list-n" style={{ textAlign: 'center' }}>Eventos da igreja vêm da agenda do Ceifeiro.</p>
          </>
        )}

        {/* GRUPO */}
        {tela === 'grupo' && temGrupo && (
          <>
            <h1 className="mtitle">Grupo</h1>
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span className="av" aria-hidden="true">{iniciais(eu.departamento ?? 'Grupo')}</span>
              <div style={{ flex: 1 }}><p className="bd-n">{eu.departamento}</p><p className="list-n">{eu.igreja} · {grupo?.componentes.length ?? '…'} componentes</p></div>
              <span className={regente ? 'tag tag-mat' : 'tag tag-loc'}>{regente ? 'Regente' : 'Componente'}</span>
            </div>
            <div className="ad-tiles">
              <button type="button" className="ad-tile" onClick={() => ir('componentes')}><span className="ic"><Users className="i" aria-hidden="true" /></span><b>Componentes</b><small>{grupo?.componentes.length ?? '…'} pessoas</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('agenda')}><span className="ic"><Calendar className="i" aria-hidden="true" /></span><b>Agenda</b><small>Ensaios e eventos</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('hinGrupo')}><span className="ic"><BookOpen className="i" aria-hidden="true" /></span><b>Hinário do grupo</b><small>{grupo ? `${grupo.n_hinos} hinos` : '…'}</small></button>
              <button type="button" className="ad-tile" onClick={() => ir('favoritos')}><span className="ic"><Heart className="i" aria-hidden="true" /></span><b>Favoritos</b><small>Seus hinos guardados</small></button>
            </div>
          </>
        )}

        {/* COMPONENTES */}
        {tela === 'componentes' && temGrupo && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Grupo</button>
            <h1 className="mtitle">Componentes</h1>
            {regente && <button type="button" className="btn-add" onClick={() => setAddComp({ q: '', lista: [] })}><Plus className="i s20" aria-hidden="true" />Adicionar componente</button>}
            {grupo ? (
              <div className="card ad-list">
                {grupo.componentes.map((c) => (
                  <div key={c.id_membro} className="ad-li" style={{ cursor: 'default', paddingRight: 6 }}>
                    <span className="av" aria-hidden="true" style={{ flex: '0 0 40px', width: 40, height: 40, fontSize: 14 }}>{iniciais(c.nome)}</span>
                    <span>{c.nome}<small>{c.regente ? 'Regente' : 'Componente'}</small></span>
                    {regente && !c.regente && <button type="button" className="ap-heart" style={{ color: '#b42318' }} aria-label={`Tirar ${c.nome} do grupo`} onClick={() => tirarComponente(c)}><Trash2 className="i" style={{ width: 20, height: 20 }} aria-hidden="true" /></button>}
                  </div>
                ))}
              </div>
            ) : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* HINÁRIO DO GRUPO */}
        {tela === 'hinGrupo' && temGrupo && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Grupo</button>
            <h1 className="mtitle">Hinário do grupo</h1>
            {regente && <button type="button" className="btn-add" onClick={() => setAddHino({ q: '', lista: [], categoria: cat === 'Todas' ? 'Louvor' : cat, paraRep: false })}><Plus className="i s20" aria-hidden="true" />Adicionar hino</button>}
            <div className="chips">{['Todas', ...CATEGORIAS].map((c) => <label key={c}><input type="radio" name="ad-cat" checked={cat === c} onChange={() => setCat(c)} />{c}</label>)}</div>
            {hinGrupo ? (
              hinGrupoFiltrado.length ? (
                <div className="card ad-list">
                  {hinGrupoFiltrado.map((h) => (
                    <div key={chave(h)} className="ad-li" style={{ paddingRight: regente ? 6 : undefined }}>
                      <button type="button" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'none', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }} onClick={() => abrirHino(h)}><span className="ic" style={{ font: '800 13px var(--font-nunito),sans-serif' }}>{marcaHino(h)}</span><span>{h.titulo}<small>{h.categoria ?? 'Sem categoria'} · {subHino(h)}</small></span></button>
                      {regente && <button type="button" className="ap-heart" style={{ color: '#b42318' }} aria-label={`Tirar ${h.titulo} do hinário do grupo`} onClick={() => setConfirmar({ titulo: `Tirar ${h.titulo}?`, texto: 'Sai do hinário do grupo junto com a cifra que o grupo montou.', botao: 'Tirar do hinário', acao: async () => { await appApi.delete(`/grupo/hinario/${h.hinario}/${h.numero}`); carregarHinGrupo(); flash('Hino tirado do hinário do grupo'); } })}><X className="i" aria-hidden="true" /></button>}
                    </div>
                  ))}
                </div>
              ) : <p className="list-n" style={{ textAlign: 'center' }}>{regente ? 'Nenhum hino aqui ainda. Toque em Adicionar hino.' : 'O regente ainda não separou hinos nesta categoria.'}</p>
            ) : <p className="ma-carreg">Carregando...</p>}
          </>
        )}

        {/* MAIS */}
        {tela === 'mais' && (
          <>
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span className="av" aria-hidden="true">{iniciais(eu.nome)}</span>
              <div><p className="bd-n">{eu.nome}</p><p className="list-n">{papel}</p></div>
            </div>
            <p className="ad-cap">Igreja</p>
            <div className="card ad-list">
              <button type="button" className="ad-li" onClick={() => ir('carteirinha')}><span className="ic"><IdCard className="i s20" aria-hidden="true" /></span><span>Minha carteirinha<small>Carteira de membro da {eu.igreja}</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
              <button type="button" className="ad-li" onClick={() => ir('informe')}><span className="ic"><FileText className="i s20" aria-hidden="true" /></span><span>Informe anual<small>Dízimos e ofertas do ano</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
              <button type="button" className="ad-li" onClick={() => ir('igreja')}><span className="ic"><Building2 className="i s20" aria-hidden="true" /></span><span>Eventos e avisos<small>Agenda da igreja</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
            </div>
            <p className="ad-cap">Conta</p>
            <div className="card ad-list">
              <button type="button" className="ad-li" onClick={() => ir('notificacoes')}><span>Notificações</span><ChevronRight className="chev" aria-hidden="true" /></button>
              <button type="button" className="ad-li" onClick={() => ir('mudar')}><span>Mudar hinário<small>{NOME_HINARIO[eu.hinario]}</small></span><ChevronRight className="chev" aria-hidden="true" /></button>
              <button type="button" className="ad-li" onClick={() => setConfirmar({ titulo: 'Trocar a senha', texto: 'Peça à secretaria um convite novo. Com ele, você confirma a data de nascimento e cria uma senha nova. Nome, celular e departamento também são corrigidos pela secretaria, no Ceifeiro.', botao: '', acao: async () => {} })}><span>Trocar senha ou corrigir dados</span><ChevronRight className="chev" aria-hidden="true" /></button>
            </div>
            <p className="ad-cap">Ajuda</p>
            <div className="card ad-list">
              <button type="button" className="ad-li" onClick={() => setTermos(true)}><span>Privacidade e termos</span><ChevronRight className="chev" aria-hidden="true" /></button>
              <button type="button" className="ad-li dng" onClick={() => setConfirmar({ titulo: 'Encerrar sessão?', texto: 'Para entrar de novo, use o celular e a senha.', botao: 'Encerrar sessão', acao: sair })}><LogOut className="i s20" aria-hidden="true" /><span>Encerrar sessão</span></button>
            </div>
          </>
        )}

        {/* MUDAR HINÁRIO */}
        {tela === 'mudar' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Mais</button>
            <h1 className="mtitle">Mudar hinário</h1>
            <p className="list-n" style={{ marginTop: -8 }}>O hinário que abre em Adoração › Hinário. A busca procura em todos.</p>
            <div className="card ad-list">
              {(['harpa', 'ccb'] as const).map((k) => (
                <button key={k} type="button" className="ad-li" aria-pressed={eu.hinario === k} onClick={() => { if (eu.hinario !== k) { preferir({ hinario: k }); setLista(null); } flash(`Hinário: ${NOME_HINARIO[k]}`); }}>
                  <span>{NOME_HINARIO[k]}</span>{eu.hinario === k && <Check className="chev" style={{ color: 'var(--marca)', width: 22, height: 22 }} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </>
        )}

        {/* CARTEIRINHA */}
        {tela === 'carteirinha' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Minha carteirinha</h1>
            {cart?.credencial && (
              <div className="seg" role="radiogroup" aria-label="Documento">
                <label><input type="radio" name="ad-doc" checked={docCartao === 'carteirinha'} onChange={() => setDocCartao('carteirinha')} />Carteirinha</label>
                <label><input type="radio" name="ad-doc" checked={docCartao === 'credencial'} onChange={() => setDocCartao('credencial')} />Credencial de obreiro</label>
              </div>
            )}
            <div className="seg" role="radiogroup" aria-label="Lado do cartão">
              <label><input type="radio" name="ad-lado" checked={lado === 'frente'} onChange={() => setLado('frente')} />Frente</label>
              <label><input type="radio" name="ad-lado" checked={lado === 'verso'} onChange={() => setLado('verso')} />Verso</label>
            </div>
            {cart ? <div className="ma-ct">{docDoCartao === 'credencial' ? (lado === 'frente' ? <CredencialFrente d={cart} /> : <CredencialVerso d={cart} validade={validade} />) : lado === 'frente' ? <CartaoFrente d={cart} /> : <CartaoVerso d={cart} validade={validade} />}</div> : <p className="ma-carreg">Carregando...</p>}
            <div className="vw">
              <div className="vw-r"><Calendar className="i" aria-hidden="true" /><div><small>Válida até</small><span className="vw-v">Dezembro de {new Date().getFullYear() + 1}</span></div></div>
              <div className="vw-r"><Building2 className="i" aria-hidden="true" /><div><small>Emitida por</small><span className="vw-v">Secretaria da {eu.igreja}</span></div></div>
            </div>
            <button type="button" className="btn pri" disabled={!cart} onClick={() => cart && imprimir(arquivoDoCartao(docDoCartao, cart))}><Download className="i s18" aria-hidden="true" />Baixar PDF</button>
            <p className="list-n" style={{ textAlign: 'center' }}>Algum dado errado? Fale com a secretaria da igreja.</p>
          </>
        )}

        {/* INFORME */}
        {tela === 'informe' && (
          <>
            <button type="button" className="ad-back" onClick={voltar}><ChevronLeft className="i s18" aria-hidden="true" />Voltar</button>
            <h1 className="mtitle">Informe anual</h1>
            <p style={{ fontSize: 15, lineHeight: 1.55, color: '#475569' }}>O informe reúne os seus dízimos e ofertas do ano. Peça à tesouraria e avisamos aqui quando ficar pronto.</p>
            {informes ? (
              <>
                {pendente && (
                  <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><p className="bd-n">Informe de {pendente.ano}</p><span className="tag tag-and">Em preparo</span></div>
                    <ol className="ob-tl">
                      <li className="ok"><b>Pedido enviado</b><small>{dataBr(pendente.pedido_em)} · para a tesouraria da {informes.igreja}</small></li>
                      <li className="cur"><b>Tesouraria prepara o informe</b><small>Costuma levar alguns dias</small></li>
                      <li><b>Pronto para baixar</b><small>Você recebe um aviso aqui no app</small></li>
                    </ol>
                  </div>
                )}
                {anoLivre && (
                  <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <p className="ed-l">Ano do informe</p>
                    <div className="seg" role="radiogroup" aria-label="Ano">
                      {informes.anos.filter((a) => informes.lista.find((i) => i.ano === a)?.status === 'nenhum').map((a) => <label key={a}><input type="radio" name="ad-ano" checked={(pedirAno ?? anoLivre) === a} onChange={() => setPedirAno(a)} />{a}</label>)}
                    </div>
                    <button type="button" className="btn pri" style={{ minHeight: 52 }} onClick={() => { setPedirAno(pedirAno ?? anoLivre); setSolicitar(true); }}>Solicitar informe de {pedirAno ?? anoLivre}</button>
                    <p className="list-n" style={{ fontSize: 13 }}>O informe de {new Date().getFullYear()} sai em janeiro, depois que o ano fechar.</p>
                  </div>
                )}
                {informes.lista.some((i) => i.status === 'pronto') && (
                  <>
                    <p className="ad-cap">Prontos</p>
                    <div className="card ad-list">
                      {informes.lista.filter((i) => i.status === 'pronto').map((i) => (
                        <button key={i.ano} type="button" className="ad-li" onClick={() => verInforme(i.ano)}><span>Informe de {i.ano}<small>Entregue pela tesouraria em {dataBr(i.pronto_em)}</small></span><span className="tag tag-ok" style={{ flex: '0 0 auto' }}>Ver</span></button>
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : <p className="ma-carreg">Carregando...</p>}
          </>
        )}
      </main>

      {mostraNav && (
        <nav className="mnav" aria-label="Navegação principal">
          {nav.map((k) => {
            const [label, Icon, telas] = ND[k]!;
            const on = telas.includes(tela);
            return <button key={k} type="button" className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => ir(k, false)}><Icon className="i" aria-hidden="true" /><span>{label}</span></button>;
          })}
        </nav>
      )}
      {tela === 'editEst' && (
        <div className="hn-ebar"><button type="button" className="btn" onClick={() => { setRasc(null); voltar(); }}>Cancelar</button><button type="button" className="btn pri" disabled={ocupado} onClick={salvarEstrutura}>Salvar cifra</button></div>
      )}

      {/* Evento */}
      <Modal open={!!evSel} onClose={() => setEvSel(null)} sheet title={evSel?.titulo} subtitle={evSel ? quando(evSel.data, evSel.hora) : undefined}>
        {evSel && (
          <>
            <div className="mx-b">
              <span className={TAG[evSel.origem][0]} style={{ alignSelf: 'flex-start' }}>{TAG[evSel.origem][1]}</span>
              <div className="vw">
                {evSel.local && <div className="vw-r"><MapPin className="i" aria-hidden="true" /><div><small>Local</small><span className="vw-v">{evSel.local}</span></div></div>}
                {(evSel.grupo?.descricao || evSel.igreja?.descricao) && <div className="vw-r top"><Type className="i" aria-hidden="true" /><div><small>Descrição</small><span className="vw-v txt">{evSel.grupo?.descricao || evSel.igreja?.descricao}</span></div></div>}
              </div>
              {!!evSel.grupo?.repertorio.length && (
                <div><p className="ed-l" style={{ marginBottom: 6 }}>Repertório</p><div className="ad-rep">{evSel.grupo.repertorio.map((r, i) => <span key={chave(r)} onClick={() => { setEvSel(null); abrirHino(r); }} style={{ cursor: 'pointer' }}><i>{i + 1}</i>{r.titulo}</span>)}</div></div>
              )}
              {evSel.grupo?.pedir_presenca && evSel.data >= hoje && (
                <div><div className="sec-row" style={{ marginBottom: 8 }}><p className="ed-l">Você vai?</p><span className="list-n">{evSel.grupo.vao} {evSel.grupo.vao === 1 ? 'vai' : 'vão'}{evSel.grupo.nao_vao ? ` · ${evSel.grupo.nao_vao} não ${evSel.grupo.nao_vao === 1 ? 'vai' : 'vão'}` : ''}</span></div>
                  <div className="ad-pres"><button type="button" className={evSel.grupo.minha === 'nao' ? 'on' : ''} aria-pressed={evSel.grupo.minha === 'nao'} onClick={() => presenca('nao')}>Não vou</button><button type="button" className={evSel.grupo.minha === 'vai' ? 'on' : ''} aria-pressed={evSel.grupo.minha === 'vai'} onClick={() => presenca('vai')}>Vou</button></div></div>
              )}
              {evSel.igreja && <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Da agenda da igreja. Quem edita é a secretaria, pelo Ceifeiro.</span></p>}
            </div>
            {evSel.grupo && regente ? (
              <div className="mx-f">
                <button type="button" className="btn ghost" style={{ color: '#b42318' }} onClick={() => { const g = evSel.grupo!; setConfirmar({ titulo: `Cancelar ${g.titulo}?`, texto: 'O grupo recebe um aviso no app.', botao: 'Cancelar evento', acao: async () => { await appApi.delete(`/grupo/agenda/${g.id}`); setEvSel(null); carregarAgendaGrupo(); flash('Evento cancelado'); } }); }}>Cancelar evento</button>
                <button type="button" className="btn pri" onClick={() => { const g = evSel.grupo!; setForm({ id: g.id, tipo: g.tipo, titulo: g.titulo, data: g.data, hora: g.hora, local: g.local, descricao: g.descricao ?? '', pedir_presenca: g.pedir_presenca, na_igreja: g.na_igreja, repertorio: g.repertorio }); }}>Editar</button>
              </div>
            ) : <div className="mx-f"><button type="button" className="btn pri" onClick={() => setEvSel(null)}>Entendi</button></div>}
          </>
        )}
      </Modal>

      {/* Novo / editar evento */}
      <Modal open={!!form} onClose={() => setForm(null)} sheet title={form?.id ? 'Editar na agenda' : 'Novo na agenda'} subtitle="Os componentes recebem um aviso no app.">
        {form && (
          <>
            <div className="mx-b">
              <div className="chips" role="radiogroup" aria-label="Tipo">
                <label><input type="radio" name="an-tp" checked={form.tipo === 'ensaio'} onChange={() => setForm({ ...form, tipo: 'ensaio' })} />Ensaio</label>
                <label><input type="radio" name="an-tp" checked={form.tipo === 'apresentacao'} onChange={() => setForm({ ...form, tipo: 'apresentacao' })} />Apresentação</label>
              </div>
              <label className="sr" htmlFor="an-tit">Título</label>
              <input id="an-tit" className="ed-tit" placeholder="Título (ex.: Ensaio de domingo)" maxLength={120} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
              <div className="vw">
                <div className="ed-r"><Calendar className="i" aria-hidden="true" /><label className="ed-l" htmlFor="an-dt">Data</label><div className="ed-dt"><input id="an-dt" className="ed-in" type="date" min={hoje} value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /><input className="ed-in" type="time" aria-label="Horário" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></div></div>
                <div className="ed-r"><MapPin className="i" aria-hidden="true" /><label className="ed-l" htmlFor="an-lc">Local</label><input id="an-lc" className="ed-in" maxLength={150} placeholder="Ex.: Templo Sede" value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} /></div>
                <div className="ed-r"><Type className="i" aria-hidden="true" /><label className="ed-l" htmlFor="an-ds">Descrição</label><input id="an-ds" className="ed-in" maxLength={500} placeholder="Opcional" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
                <div className="ed-r"><Music className="i" aria-hidden="true" /><span className="ed-l">Repertório</span><button type="button" className="btn ghost" style={{ justifyContent: 'flex-start', paddingLeft: 0 }} onClick={() => setAddHino({ q: '', lista: [], categoria: 'Louvor', paraRep: true })}>+ Escolher hinos</button></div>
              </div>
              {!!form.repertorio.length && (
                <div className="ad-rep">{form.repertorio.map((r, i) => <span key={chave(r)}><i>{i + 1}</i><span style={{ flex: 1, padding: 0, border: 0 }}>{r.titulo}</span><button type="button" className="hn-mini dng" aria-label={`Tirar ${r.titulo}`} onClick={() => setForm({ ...form, repertorio: form.repertorio.filter((x) => chave(x) !== chave(r)) })}><X className="i s18" aria-hidden="true" /></button></span>)}</div>
              )}
              <div className="chks">
                <label className="chk"><input type="checkbox" checked={form.pedir_presenca} onChange={(e) => setForm({ ...form, pedir_presenca: e.target.checked })} />Pedir confirmação de presença</label>
                <label className="chk"><input type="checkbox" checked={form.na_igreja} onChange={(e) => setForm({ ...form, na_igreja: e.target.checked })} />Mostrar também na agenda da igreja</label>
              </div>
              {form.id && <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Mudar a data ou o horário zera as respostas de presença: cada um confirma de novo.</span></p>}
            </div>
            <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancelar</button><button type="button" className="btn pri" disabled={ocupado || form.titulo.trim().length < 3 || !form.data || !form.hora || form.local.trim().length < 2} onClick={salvarEvento}>Salvar</button></div>
          </>
        )}
      </Modal>

      {/* Opções do hino */}
      <Modal open={menuHino && !!hino} onClose={() => setMenuHino(false)} sheet title="Opções do hino" subtitle={hino?.titulo}>
        <div className="mx-b">
          {hino?.letra && (
            <div className="vw"><div className="vw-r"><Type className="i" aria-hidden="true" /><div style={{ flex: 1 }}><small>Tamanho da letra</small><div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}><button type="button" className="btn" aria-label="Diminuir letra" onClick={() => setFonte((f) => Math.max(13, f - 2))}>A−</button><b style={{ font: '700 20px var(--font-poppins),sans-serif', color: '#0f172a', minWidth: 32, textAlign: 'center' }}>{fonte}</b><button type="button" className="btn" aria-label="Aumentar letra" onClick={() => setFonte((f) => Math.min(30, f + 2))}>A+</button></div></div></div></div>
          )}
          <p className="ed-l">Adicionar à playlist</p>
          {playlists === null && <button type="button" className="btn" onClick={carregarPlaylists}>Ver minhas playlists</button>}
          {playlists && (
            <div className="card ad-list" style={{ boxShadow: 'none' }}>
              {playlists.map((p) => <button key={p.id_playlist} type="button" className="ad-li" onClick={() => noPlaylist(p.id_playlist, p.nome)}><span className="ic" style={{ background: '#22503C', color: '#fff' }}><Folder className="i s20" aria-hidden="true" /></span><span>{p.nome}<small>{p.hinos.length} hinos</small></span><Plus className="chev" aria-hidden="true" /></button>)}
            </div>
          )}
          <button type="button" className="btn" onClick={() => { setMenuHino(false); setNovaPl({ nome: '', descricao: '', addHino: true }); }}><Plus className="i s18" aria-hidden="true" />Nova playlist com este hino</button>
        </div>
      </Modal>

      {/* Nova playlist */}
      <Modal open={!!novaPl} onClose={() => setNovaPl(null)} sheet title="Nova playlist" subtitle="Junte hinos para um culto ou ocasião.">
        {novaPl && (
          <>
            <div className="mx-b">
              <label className="sr" htmlFor="ap-n">Nome da playlist</label><input id="ap-n" className="ed-tit" placeholder="Nome da playlist" maxLength={80} value={novaPl.nome} onChange={(e) => setNovaPl({ ...novaPl, nome: e.target.value })} />
              <div className="vw"><div className="ed-r"><Type className="i" aria-hidden="true" /><label className="ed-l" htmlFor="ap-d">Descrição</label><input id="ap-d" className="ed-in" placeholder="Opcional" maxLength={150} value={novaPl.descricao} onChange={(e) => setNovaPl({ ...novaPl, descricao: e.target.value })} /></div></div>
            </div>
            <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setNovaPl(null)}>Cancelar</button><button type="button" className="btn pri" disabled={novaPl.nome.trim().length < 2} onClick={criarPlaylist}>Criar</button></div>
          </>
        )}
      </Modal>

      {/* Acorde */}
      <Modal open={!!acSel && !!rasc} onClose={() => setAcSel(null)} sheet title={acSel && rasc ? (acSel.j >= 0 ? `Trocar acorde · ${nomes[acSel.p]}` : `Novo acorde · ${nomes[acSel.p]}`) : ''} subtitle={rasc ? `Campo harmônico de ${TONS[rasc.tom]}` : undefined}>
        {acSel && rasc && (
          <>
            <div className="mx-b">
              <div className="hn-cg" role="radiogroup" aria-label="Acordes">
                {GRAUS.map((g, i) => {
                  const on = acSel.j >= 0 && rasc.partes[acSel.p]?.c?.[acSel.j] === i;
                  return <button key={i} type="button" role="radio" className={on ? 'on' : ''} aria-checked={on} onClick={() => { setR((r) => { const c = r.partes[acSel.p].c ?? (r.partes[acSel.p].c = []); if (acSel.j >= 0) c[acSel.j] = i; else c.push(i); }); setAcSel(null); }}>{acorde(rasc.tom, i)}<small>{g[2]}</small></button>;
                })}
              </div>
              <p className="mx-note"><Info className="i s20" aria-hidden="true" style={{ flex: '0 0 20px' }} /><span>Os acordes mudam juntos quando você troca o tom do grupo.</span></p>
            </div>
            {acSel.j >= 0 && <div className="mx-f"><button type="button" className="btn" style={{ color: '#b42318' }} onClick={() => { setR((r) => { r.partes[acSel.p].c?.splice(acSel.j, 1); }); setAcSel(null); }}>Remover acorde</button><button type="button" className="btn pri" onClick={() => setAcSel(null)}>Pronto</button></div>}
          </>
        )}
      </Modal>

      {/* Solicitar informe */}
      <Modal open={solicitar && pedirAno != null} onClose={() => setSolicitar(false)} sheet title={`Solicitar informe de ${pedirAno}`} subtitle={`O pedido vai para a tesouraria da ${eu.igreja}.`}>
        <div className="mx-b">
          <div className="vw">
            <div className="vw-r"><IdCard className="i" aria-hidden="true" /><div><small>Contribuinte</small><span className="vw-v">{eu.nome} · {eu.cod_membro}</span></div></div>
            <div className="vw-r"><Bell className="i" aria-hidden="true" /><div><small>Aviso quando ficar pronto</small><span className="vw-v">Aqui no app</span></div></div>
          </div>
          <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Entram só as contribuições registradas com o seu nome.</span></p>
        </div>
        <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setSolicitar(false)}>Cancelar</button><button type="button" className="btn pri" onClick={async () => { try { await appApi.post('/informes', { ano: pedirAno }); setSolicitar(false); setPedirAno(null); const { data } = await appApi.get<Informes>('/informes'); setInformes(data); flash('Pedido enviado à tesouraria'); } catch (e) { falha(e, 'Não foi possível pedir o informe.'); } }}>Enviar pedido</button></div>
      </Modal>

      {/* Informe pronto */}
      <Modal open={!!informeDoc} onClose={() => setInformeDoc(null)} size="wide" sheet title={informeDoc ? `Informe de ${informeDoc.d.ano}` : ''} subtitle={eu.igreja}>
        {informeDoc && (
          <>
            <div className="mx-b"><div style={{ overflow: 'auto' }}><div style={{ zoom: 0.42 }}><InformeDoc d={informeDoc.d} c={informeDoc.c} parcial={false} /></div></div>
              <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>Na janela de impressão, escolha <b>Salvar como PDF</b> para baixar.</span></p></div>
            <div className="mx-f"><button type="button" className="btn ghost" onClick={() => setInformeDoc(null)}>Fechar</button><button type="button" className="btn pri" onClick={() => imprimir(`informe-${informeDoc.d.ano}-${eu.nome}`)}><Download className="i s18" aria-hidden="true" />Baixar PDF</button></div>
          </>
        )}
      </Modal>

      {/* Adicionar componente */}
      <Modal open={!!addComp} onClose={() => setAddComp(null)} sheet title="Adicionar componente" subtitle="Membros da igreja que ainda não estão no grupo.">
        {addComp && (
          <div className="mx-b">
            <div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Nome do membro" aria-label="Buscar membro" value={addComp.q} onChange={(e) => setAddComp({ ...addComp, q: e.target.value, lista: e.target.value.trim().length < 2 ? [] : addComp.lista })} autoFocus /></div>
            {addComp.lista.length ? (
              <div className="card ad-list" style={{ boxShadow: 'none' }}>
                {addComp.lista.map((m) => <button key={m.id_membro} type="button" className="ad-li" onClick={() => porComponente(m)}><span className="av" aria-hidden="true" style={{ flex: '0 0 36px', width: 36, height: 36, fontSize: 13 }}>{iniciais(m.nome)}</span><span>{m.nome}<small>{m.dep_nome ?? 'Sem departamento'}</small></span><Plus className="chev" aria-hidden="true" /></button>)}
              </div>
            ) : <p className="list-n">{addComp.q.trim().length < 2 ? 'Digite pelo menos 2 letras do nome.' : 'Ninguém com esse nome fora do grupo.'}</p>}
          </div>
        )}
      </Modal>

      {/* Adicionar hino (hinário do grupo ou repertório) */}
      <Modal open={!!addHino} onClose={() => setAddHino(null)} sheet title={addHino?.paraRep ? 'Escolher hinos' : 'Adicionar ao hinário do grupo'} subtitle="Busque pelo número, título ou autor.">
        {addHino && (
          <>
            <div className="mx-b">
              <div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder="Número ou título" aria-label="Buscar hino" value={addHino.q} onChange={(e) => setAddHino({ ...addHino, q: e.target.value, lista: e.target.value.trim() ? addHino.lista : [] })} autoFocus /></div>
              {!addHino.paraRep && <div className="chips" role="radiogroup" aria-label="Categoria">{CATEGORIAS.map((c) => <label key={c}><input type="radio" name="ah-cat" checked={addHino.categoria === c} onChange={() => setAddHino({ ...addHino, categoria: c })} />{c}</label>)}</div>}
              {!!addHino.lista.length && (
                <div className="card ad-list" style={{ boxShadow: 'none' }}>
                  {addHino.lista.map((h) => {
                    const ja = addHino.paraRep ? form?.repertorio.some((x) => chave(x) === chave(h)) : hinGrupo?.some((x) => chave(x) === chave(h));
                    return (
                      <button key={chave(h)} type="button" className="ad-li" disabled={ja} onClick={async () => {
                        if (addHino.paraRep) { if (form && form.repertorio.length < 20) setForm({ ...form, repertorio: [...form.repertorio, h] }); return; }
                        try { await appApi.post('/grupo/hinario', { hinario: h.hinario, numero: h.numero, categoria: addHino.categoria }); carregarHinGrupo(); flash(`${h.titulo} entrou em ${addHino.categoria}`); } catch (e) { falha(e, 'Não foi possível adicionar.'); }
                      }}>
                        <span className="ic" style={{ font: '800 13px var(--font-nunito),sans-serif' }}>{marcaHino(h)}</span><span>{h.titulo}<small>{subHino(h)}</small></span>{ja ? <Check className="chev" style={{ color: 'var(--marca)' }} aria-hidden="true" /> : <Plus className="chev" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
              {addHino.paraRep && form && <p className="list-n">{form.repertorio.length} de 20 hinos no repertório.</p>}
            </div>
            <div className="mx-f"><button type="button" className="btn pri" onClick={() => setAddHino(null)}>Pronto</button></div>
          </>
        )}
      </Modal>

      {/* Confirmação genérica */}
      <Modal open={!!confirmar} onClose={() => setConfirmar(null)} sheet title={confirmar?.titulo}>
        {confirmar && (
          <>
            <div className="mx-b"><p style={{ fontSize: 15, lineHeight: 1.55, color: '#334155' }}>{confirmar.texto}</p></div>
            <div className="mx-f">
              {confirmar.botao ? (
                <>
                  <button type="button" className="btn ghost" onClick={() => setConfirmar(null)}>Voltar</button>
                  <button type="button" className="btn pri" disabled={ocupado} onClick={async () => { setOcupado(true); try { await confirmar.acao(); setConfirmar(null); } catch (e) { falha(e, 'Não foi possível concluir.'); } finally { setOcupado(false); } }}>{confirmar.botao}</button>
                </>
              ) : <button type="button" className="btn pri" onClick={() => setConfirmar(null)}>Entendi</button>}
            </div>
          </>
        )}
      </Modal>

      <Modal open={termos} onClose={() => setTermos(false)} size="lg" sheet title="Privacidade e termos" subtitle="A sua igreja cuida dos seus dados; o Ceifeiro guarda para ela.">
        <div className="mx-b term"><TermosConteudo /></div>
        <div className="mx-f"><button type="button" className="btn pri" onClick={() => setTermos(false)}>Fechar</button></div>
      </Modal>

      {toast && <div className="toast success" role="status" style={{ position: 'fixed', left: 16, right: 16, bottom: 92, margin: '0 auto', maxWidth: 480, zIndex: 80 }}>{toast}</div>}

      {/* Só na impressão: carteirinha (A4 para recortar) e informe */}
      {typeof document !== 'undefined' && tela === 'carteirinha' && cart && createPortal(
        <div className="ct-print a4" aria-hidden="true">
          <style>{'@page{size:A4 portrait;margin:15mm}'}</style>
          <FolhaCartao doc={docDoCartao} d={cart} validade={validade} />
        </div>, document.body)}
      {typeof document !== 'undefined' && informeDoc && createPortal(
        <div className="ia-print" aria-hidden="true"><style>{'@page{size:A4 portrait;margin:0}'}</style><InformeDoc d={informeDoc.d} c={informeDoc.c} parcial={false} /></div>, document.body)}
    </div>
  );
}
