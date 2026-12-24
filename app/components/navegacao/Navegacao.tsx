'use client'
import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

import '@/app/api/api';
import { adiantar, atualizar, esquecerTudo, soltarAntigos } from '@/app/api/dados';
import { fila, FILA_VAZIA } from '@/app/api/fila';
import { leiturasDe, telasProvaveis } from '@/app/api/rotas';
import { lerSessao, ouvirAbas } from '@/app/utils/sessao';

/** Fora por mais que isto (ex.: respondendo no WhatsApp): a tela se atualiza na volta. */
const AUSENCIA = 20_000;
/** Tela parada por este tempo: hora de trazer as próximas mais prováveis. */
const CALMARIA = 1_500;

const economizando = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

// Fica no layout, uma vez só para o sistema inteiro: adianta as próximas telas, atualiza a que está
// aberta quando a pessoa volta e avisa quando algo não pôde ser salvo.
export default function Navegacao() {
  const pathname = usePathname();
  const { pendentes, parada } = useSyncExternalStore(fila.ouvir, fila.ver, () => FILA_VAZIA);
  const [semRede, setSemRede] = useState(false);
  const comSessao = !!pathname?.startsWith('/pages/');

  // O dedo ou o mouse chegou num link: busca os dados dele antes do clique terminar.
  useEffect(() => {
    const aoApontar = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (link && link.origin === location.origin) void adiantar(leiturasDe(link.pathname, lerSessao()));
    };
    const eventos = ['pointerover', 'touchstart', 'focusin'] as const;
    eventos.forEach((e) => document.addEventListener(e, aoApontar, { passive: true }));
    return () => eventos.forEach((e) => document.removeEventListener(e, aoApontar));
  }, []);

  useEffect(() => {
    if (!pathname || pendentes || economizando()) return;
    const sessao = lerSessao();
    const provaveis = telasProvaveis(sessao);
    // Só dentro do sistema: nem no login, nem na TV, nem no app do membro.
    if (!leiturasDe(pathname, sessao).length) return;
    const espera = setTimeout(() => {
      if (!document.hidden && navigator.onLine) void adiantar(provaveis.flatMap((tela) => leiturasDe(tela, sessao)));
    }, CALMARIA);
    return () => clearTimeout(espera);
  }, [pathname, pendentes]);

  useEffect(() => {
    let saiu = 0;
    const aoMudar = () => {
      if (document.hidden) saiu = Date.now();
      else if (saiu && Date.now() - saiu > AUSENCIA && navigator.onLine) void atualizar();
    };
    const aoVoltarRede = () => { setSemRede(false); fila.tentarDeNovo(); void atualizar(); };
    const aoCairRede = () => setSemRede(true);
    setSemRede(!navigator.onLine);
    document.addEventListener('visibilitychange', aoMudar);
    window.addEventListener('online', aoVoltarRede);
    window.addEventListener('offline', aoCairRede);
    return () => {
      document.removeEventListener('visibilitychange', aoMudar);
      window.removeEventListener('online', aoVoltarRede);
      window.removeEventListener('offline', aoCairRede);
    };
  }, []);

  // Nada da conta anterior pode sobrar nesta aba: nem na memória, nem na página que o botão
  // voltar traria pronta (bfcache).
  useEffect(() => {
    const limpeza = setInterval(soltarAntigos, 60_000);
    const pararDeOuvir = ouvirAbas(() => {
      esquecerTudo();
      try { sessionStorage.clear(); } catch { /* armazenamento indisponível */ }
      if (!location.pathname.startsWith('/pages/apresentacao')) location.replace('/pages/login');
    });
    const aoMostrar = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener('pageshow', aoMostrar);
    return () => { clearInterval(limpeza); pararDeOuvir(); window.removeEventListener('pageshow', aoMostrar); };
  }, []);

  // Fechar a aba agora perderia o que ainda está a caminho.
  useEffect(() => {
    if (!pendentes) return;
    const segurar = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [pendentes]);

  if (parada && pendentes) {
    return (
      <div className="rede-aviso" role="alert">
        <p>Não deu para falar com o servidor. {pendentes === 1 ? '1 alteração ainda não foi salva' : `${pendentes} alterações ainda não foram salvas`}.</p>
        <div>
          <button type="button" className="btn" onClick={() => fila.tentarDeNovo()}>Tentar agora</button>
          <button type="button" className="rede-descartar" onClick={() => fila.descartar()}>Descartar</button>
        </div>
      </div>
    );
  }
  if (semRede && comSessao) return <div className="rede-aviso" role="status"><p>Sem conexão. Você está vendo os últimos dados carregados.</p></div>;
  return null;
}
