'use client'
import React from 'react';
import { ToastContainer } from 'react-toastify';
import { Bug, Church, Download, History, KeyRound, LogOut, Mail, MessageCircle, ShieldCheck, UserRoundX } from 'lucide-react';

import { PageShell } from '@/app/components/ui/PageParts';
import { useConfiguracoes } from '@/app/components/configuracoes/useConfiguracoes';

export default function Configuracoes() {
  const { abrir, modais, pastor } = useConfiguracoes();
  return (
    <PageShell
      crumbs={[{ label: 'Início', href: '/pages/inicio' }, { label: 'Configurações' }]}
      title="Configurações"
      titleAside={<button type="button" className="out" onClick={abrir.logout}>Encerrar Sessão<LogOut className="i" aria-hidden="true" /></button>}
      after={<ToastContainer />}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
        <button type="button" className="opt" onClick={abrir.dados}><Church className="i" aria-hidden="true" />Dados da Igreja<small>Visualizar dados da igreja</small></button>
        <button type="button" className="opt" onClick={abrir.email}><Mail className="i" aria-hidden="true" />Alterar Email<small>Novo email</small></button>
        <button type="button" className="opt" onClick={abrir.senha}><KeyRound className="i" aria-hidden="true" />Alterar Senha<small>Nova senha</small></button>
        <button type="button" className="opt" onClick={abrir.bug}><Bug className="i" aria-hidden="true" />Relatar Bug<small>Descreva o seu bug</small></button>
        <button type="button" className="opt dead" aria-disabled="true" title="Em breve"><MessageCircle className="i" aria-hidden="true" />Solicitar Suporte<small>Em breve</small></button>
        <button type="button" className="opt" onClick={abrir.termos}><ShieldCheck className="i" aria-hidden="true" />Privacidade<small>Termos de privacidade</small></button>
        {pastor && <button type="button" className="opt" onClick={abrir.exportar}><Download className="i" aria-hidden="true" />Exportar dados<small>Planilha com tudo da igreja</small></button>}
        {pastor && <button type="button" className="opt" onClick={abrir.atividades}><History className="i" aria-hidden="true" />Registro de atividades<small>Quem exportou ou apagou dados</small></button>}
        <button type="button" className="opt red" onClick={abrir.apagar}><UserRoundX className="i" aria-hidden="true" />Apagar Conta<small>Deletar sua conta</small></button>
      </div>

      {modais}
    </PageShell>
  );
}
