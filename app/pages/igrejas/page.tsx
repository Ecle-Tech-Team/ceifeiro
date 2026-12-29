"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { toast, ToastContainer } from "react-toastify";
import { Building2, ChartColumn, Church, Info, Map as MapIcon, MapPin, Plus, TriangleAlert, UserCheck, UserRound, Users } from "lucide-react";

import NovaFilialModal from "@/app/components/filiais/NovaFilialModal";
import ConvitePastorModal from "@/app/components/filiais/ConvitePastorModal";
import { Modal, ViewRow } from "@/app/components/ui/Modal";
import { initials, PageShell, SearchBox, SortMenu, Carregando } from "@/app/components/ui/PageParts";
import { useLista } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";
import { useSessao } from "@/app/utils/sessao";

import "react-toastify/dist/ReactToastify.css";

interface Igreja { id_igreja: number; nome: string; cnpj: string; data_fundacao: string; ministerio: string; setor: string; cep: string; endereco: string; bairro: string; cidade: string; id_matriz: number | null }
interface Situacao { id_igreja: number; total_membros: number; total_ceifeiros: number; total_departamentos: number; total_pastores: number; pastor_nome: string | null; convite_expira_em: string | null }
type Sort = "nome" | "cidade" | "recent";

const SORTS: [Sort, string][] = [["nome", "Nome A-Z"], ["cidade", "Cidade"], ["recent", "Adicionadas recentemente"]];
const total = (n?: number) => (n == null ? "—" : n.toLocaleString("pt-BR"));

export default function Igrejas() {
  const sessao = useSessao();
  const { lista: igrejas, carregando } = useLista<Igreja>(rotas.igrejas(sessao));
  const { lista: situacoes } = useLista<Situacao>(rotas.filiais);
  const situacao: Record<number, Situacao> = useMemo(() => Object.fromEntries(situacoes.map((s) => [s.id_igreja, s])), [situacoes]);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Sort>("nome");

  const [sel, setSel] = useState<Igreja | null>(null);
  const totais = sel ? situacao[sel.id_igreja] : undefined;
  const [novaAberta, setNovaAberta] = useState(false);
  const [convite, setConvite] = useState<{ id_igreja: number; nome: string; nova?: boolean } | null>(null);

  const pastorMatriz = sessao?.cargo === "Pastor Matriz";

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const cmp: Record<Sort, (a: Igreja, b: Igreja) => number> = {
      nome: (a, b) => (a.id_matriz == null ? -1 : b.id_matriz == null ? 1 : a.nome.localeCompare(b.nome)),
      cidade: (a, b) => `${a.cidade} ${a.bairro}`.localeCompare(`${b.cidade} ${b.bairro}`),
      recent: (a, b) => b.id_igreja - a.id_igreja,
    };
    return igrejas.filter((i) => !termo || `${i.nome} ${i.cidade} ${i.bairro} ${i.setor} ${i.cnpj}`.toLowerCase().includes(termo)).sort(cmp[ordem]);
  }, [igrejas, busca, ordem]);

  const pastorDe = (i: Igreja) => situacao[i.id_igreja]?.pastor_nome || null;

  return (
    <PageShell
      crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Membros", href: "/pages/membros" }, { label: "Igrejas" }]}
      title="Igrejas"
      titleLinks={[{ label: "Membros", href: "/pages/membros" }, { label: "Ceifeiros", href: "/pages/ceifeiros" }, { label: "Departamentos", href: "/pages/departamentos" }]}
      after={(
        <>
          <Modal open={!!sel} onClose={() => setSel(null)} size="lg" title="Detalhes da igreja" subtitle={sel ? `CNPJ ${sel.cnpj}` : ""}>
            {sel && (
              <div className="mx-b">
                <div className="pf"><span className="av" aria-hidden="true"><Church className="i" /></span><div><h3 className="xc-tit">{sel.nome}</h3><span className={sel.id_matriz == null ? "tag tag-mat" : "tag tag-loc"}>{sel.id_matriz == null ? "Matriz" : "Filial"}</span></div></div>
                <div className="vw cols">
                  <ViewRow icon={UserRound} label="Pastor">{pastorDe(sel) || "Sem pastor"}</ViewRow>
                  <ViewRow icon={MapPin} label="Local">{sel.bairro} · {sel.cidade}</ViewRow>
                  <ViewRow icon={MapIcon} label="Setor">{sel.setor || "—"}</ViewRow>
                </div>
                <div className="vw cols">
                  <ViewRow icon={Users} label="Membros">{total(totais?.total_membros)}</ViewRow>
                  <ViewRow icon={UserCheck} label="Ceifeiros">{total(totais?.total_ceifeiros)}</ViewRow>
                  <ViewRow icon={Building2} label="Departamentos">{total(totais?.total_departamentos)}</ViewRow>
                </div>
                {sel.id_matriz != null && <p className="mx-note"><Info className="i s20" aria-hidden="true" /><span>A lista de pessoas fica só com esta igreja.</span></p>}
              </div>
            )}
          </Modal>

          <NovaFilialModal
            isOpen={novaAberta}
            onClose={() => setNovaAberta(false)}
            onCreated={(filial) => { setNovaAberta(false); setConvite({ ...filial, nova: true }); }}
          />
          <ConvitePastorModal
            filial={convite}
            onClose={() => { if (convite?.nova) toast.success("Filial cadastrada!", { position: "top-center", autoClose: 1800 }); setConvite(null); }}
          />
          <ToastContainer />
        </>
      )}
    >
      <div className="toolbar">
        <SearchBox value={busca} onChange={setBusca} placeholder="Pesquisar igrejas..." />
        <SortMenu options={SORTS} value={ordem} onChange={setOrdem} />
        {pastorMatriz && igrejas.length > 1 && <Link href="/pages/relatorioRede" className="btn" style={{ minHeight: 48 }}><ChartColumn className="i s20" aria-hidden="true" />Relatório da rede</Link>}
        {pastorMatriz && <button type="button" className="btn-add" onClick={() => setNovaAberta(true)}><Plus className="i s20" aria-hidden="true" />Nova Igreja</button>}
      </div>

      {carregando ? <Carregando /> : lista.length === 0 ? (
        <div className="card empty">
          <h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Nenhuma igreja encontrada</h3>
          <p style={{ marginTop: 6 }}>{busca ? "Tente ajustar sua busca" : "Cadastre a primeira filial"}</p>
        </div>
      ) : (
        <div className="cards">
          {lista.map((i) => {
            const info = situacao[i.id_igreja];
            const pastor = pastorDe(i);
            const ehMatriz = i.id_matriz == null;
            return (
              <article key={i.id_igreja} className="card lc">
                <button type="button" className="hit" aria-label={`Ver ${i.nome}`} onClick={() => setSel(i)} />
                <div className="lc-top">
                  <span className="av" aria-hidden="true"><Church className="i" /></span>
                  <span className={ehMatriz ? "tag tag-mat" : "tag tag-loc"}>{ehMatriz ? "Matriz" : `Filial${i.setor ? ` · ${i.setor}` : ""}`}</span>
                </div>
                <h3 className="lc-tit">{i.nome}</h3>
                <p className="xc-meta"><MapPin className="i" aria-hidden="true" /><span>{i.bairro} · {i.cidade}</span></p>
                <div className="lc-foot row">
                  {pastor ? (
                    <span className="lc-person"><span className="av sm" aria-hidden="true">{initials(pastor)}</span><span><small>Pastor</small>{pastor}</span></span>
                  ) : info?.convite_expira_em ? (
                    <>
                      <span className="lc-warn"><TriangleAlert className="i" aria-hidden="true" />Convite até {format(new Date(info.convite_expira_em), "dd/MM")}</span>
                      {pastorMatriz && <button type="button" className="btn lc-act" onClick={() => setConvite({ id_igreja: i.id_igreja, nome: i.nome })}>Novo link</button>}
                    </>
                  ) : (
                    <>
                      <span className="lc-warn"><TriangleAlert className="i" aria-hidden="true" />Sem pastor</span>
                      {pastorMatriz && !ehMatriz && <button type="button" className="btn pri lc-act" onClick={() => setConvite({ id_igreja: i.id_igreja, nome: i.nome })}>Convidar pastor</button>}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
