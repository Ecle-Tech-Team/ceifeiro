'use client'
import React, { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, ChevronDown, House, Package, Search, Settings, Users } from 'lucide-react';

import { Modal } from '@/app/components/ui/Modal';
import { useClickOutside } from '@/app/components/ui/PageParts';
import AssinaturaAviso from '@/app/components/assinatura/AssinaturaAviso';
import logo from '@/public/marca/svg/ceifeiro-icone.svg';

type Aba = 'inicio' | 'eventos' | 'visitantes' | 'pedidos' | 'nenhum';

const ABAS: { id: Exclude<Aba, 'nenhum'>; label: string; href: string; Icon: React.ElementType }[] = [
  { id: 'inicio', label: 'Início', href: '/pages/inicioMobile', Icon: House },
  { id: 'eventos', label: 'Eventos', href: '/pages/eventosMobile', Icon: Calendar },
  { id: 'visitantes', label: 'Visitantes', href: '/pages/visitantesMobile', Icon: Users },
  { id: 'pedidos', label: 'Pedidos', href: '/pages/pedidosMobile', Icon: Package },
];

// Moldura do app do ceifeiro: topo com logo e configurações, conteúdo e menu inferior.
export function MobileShell({ aba, children, acimaDoConteudo, after }: {
  aba: Aba; children: React.ReactNode; acimaDoConteudo?: React.ReactNode; after?: React.ReactNode;
}) {
  const pathname = usePathname();
  const emConfig = pathname?.startsWith('/pages/configuracoesMobile');
  return (
    <div className="mpage">
      <header className="mtop">
        <Image src={logo} alt="Ceifeiro" width={40} height={40} priority />
        <Link href="/pages/configuracoesMobile" aria-label="Configurações" title="Configurações" aria-current={emConfig ? 'page' : undefined}>
          <Settings className="i" style={{ width: 22, height: 22 }} aria-hidden="true" />
        </Link>
      </header>
      <AssinaturaAviso celular />
      {acimaDoConteudo}
      <main className="mbody">{children}</main>
      <nav className="mnav" aria-label="Navegação principal">
        {ABAS.map(({ id, label, href, Icon }) => (
          <Link key={id} href={href} className={aba === id ? 'on' : ''} aria-current={aba === id ? 'page' : undefined}>
            <Icon className="i" aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {after}
    </div>
  );
}

// Título da tela; com "links", ganha a seta que abre um menu (ex.: Eventos ↔ Avisos).
export function MobileTitle({ titulo, links }: { titulo: string; links?: { label: string; href: string }[] }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, useCallback(() => setAberto(false), []));
  if (!links?.length) return <h1 className="mtitle">{titulo}</h1>;
  return (
    <div className="ttl-row" ref={ref}>
      <h1 className="mtitle">{titulo}</h1>
      <button type="button" className="ttl-btn" aria-label="Menu de navegação" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        <ChevronDown className="i" aria-hidden="true" />
      </button>
      {aberto && <div className="menu left" style={{ width: 180 }}>{links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}</div>}
    </div>
  );
}

// Campo de busca do celular: mostra o termo atual e abre a pesquisa num modal.
export function MobileSearch({ termo, placeholder, titulo, subtitulo, exemplo, onPesquisar }: {
  termo: string; placeholder: string; titulo: string; subtitulo: string; exemplo: string; onPesquisar: (termo: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState(termo);
  const abrir = () => { setRascunho(termo); setAberto(true); };
  const pesquisar = (event?: React.FormEvent) => { event?.preventDefault(); onPesquisar(rascunho.trim()); setAberto(false); };
  return (
    <>
      <button type="button" className="mbusca" onClick={abrir} aria-label={`Abrir pesquisa: ${placeholder.replace(/\.+$/, '')}`}>
        <Search className="i s20" aria-hidden="true" /><span>{termo ? `“${termo}”` : placeholder}</span>
      </button>
      <Modal open={aberto} onClose={() => setAberto(false)} sheet as="form" onSubmit={pesquisar} title={titulo} subtitle={subtitulo}>
        <div className="mx-b">
          <div className="search"><Search className="i" aria-hidden="true" /><input type="text" placeholder={exemplo} aria-label="Termo de pesquisa" value={rascunho} onChange={(e) => setRascunho(e.target.value)} /></div>
        </div>
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={() => { onPesquisar(''); setRascunho(''); setAberto(false); }}>Limpar</button>
          <button type="submit" className="btn pri">Pesquisar</button>
        </div>
      </Modal>
    </>
  );
}

// Texto normalizado para a busca (sem acento e sem maiúsculas).
export const normalizar = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
