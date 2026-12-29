'use client'
import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { Bug, Church, Download, History, KeyRound, LogOut, Mail, MessageCircle, ShieldCheck, UserRoundX } from 'lucide-react';

import { MobileShell } from '@/app/components/mobile/MobileParts';
import { useConfiguracoes } from '@/app/components/configuracoes/useConfiguracoes';
import perfilCeifeiro from '@/public/images/Ceifeiro 1.png';

function Perfil() {
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('');
  useEffect(() => { setNome(sessionStorage.getItem('nome') || ''); setCargo(sessionStorage.getItem('cargo') || ''); }, []);
  return (
    <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0' }}>
      <div style={{ maxWidth: 992, margin: '0 auto' }}>
        <div style={{ margin: '0 16px 12px', display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', border: '1px solid #C9DDD3', borderRadius: 16, background: '#EAF2EEb3' }}>
          <span style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, flexShrink: 0, border: '1px solid #C9DDD3', borderRadius: 999, background: '#fff' }}>
            <Image src={perfilCeifeiro} alt="" width={36} height={36} style={{ width: 36, height: 36, objectFit: 'contain' }} />
          </span>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 11, letterSpacing: '.05em', textTransform: 'uppercase', color: '#64748b' }}>Meu perfil</p>
            <p className="t3" style={{ fontSize: 15, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nome}</p>
            <p style={{ fontSize: 12, color: '#475569' }}>{cargo}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ConfiguracoesMobile() {
  const { abrir, modais, pastor } = useConfiguracoes({ sheet: true });
  return (
    <MobileShell aba="nenhum" acimaDoConteudo={<Perfil />} after={<ToastContainer />}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h1 className="mtitle">Configurações</h1>
        <button type="button" onClick={abrir.logout} aria-label="Encerrar Sessão" title="Encerrar Sessão"
          style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, border: 0, borderRadius: 12, background: '#ef4444', color: '#fff' }}>
          <LogOut className="i" aria-hidden="true" />
        </button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <button type="button" className="mopt" onClick={abrir.dados}><Church className="i" aria-hidden="true" /><span>Dados da Igreja<small>Visualizar dados da igreja</small></span></button>
        <button type="button" className="mopt" onClick={abrir.email}><Mail className="i" aria-hidden="true" /><span>Alterar Email<small>Novo email</small></span></button>
        <button type="button" className="mopt" onClick={abrir.senha}><KeyRound className="i" aria-hidden="true" /><span>Alterar Senha<small>Nova senha</small></span></button>
        <button type="button" className="mopt" onClick={abrir.bug}><Bug className="i" aria-hidden="true" /><span>Relatar Bug<small>Descreva o seu bug</small></span></button>
        <button type="button" className="mopt dead" aria-disabled="true" title="Em breve"><MessageCircle className="i" aria-hidden="true" /><span>Solicitar Suporte<small>Em breve</small></span></button>
        <button type="button" className="mopt" onClick={abrir.termos}><ShieldCheck className="i" aria-hidden="true" /><span>Privacidade<small>Termos de privacidade</small></span></button>
        {pastor && <button type="button" className="mopt" onClick={abrir.exportar}><Download className="i" aria-hidden="true" /><span>Exportar dados<small>Planilha com tudo da igreja</small></span></button>}
        {pastor && <button type="button" className="mopt" onClick={abrir.atividades}><History className="i" aria-hidden="true" /><span>Registro de atividades<small>Quem exportou ou apagou dados</small></span></button>}
        <button type="button" className="mopt red" onClick={abrir.apagar}><UserRoundX className="i" aria-hidden="true" /><span>Apagar Conta<small>Deletar sua conta</small></span></button>
      </div>
      {modais}
    </MobileShell>
  );
}
