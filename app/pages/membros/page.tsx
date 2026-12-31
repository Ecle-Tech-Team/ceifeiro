"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { Award, BadgeCheck, Cake, Calendar, Church, Download, Hash, IdCard, Pencil, Phone, Plus, ShieldCheck, Sparkles, Trash2, Upload, UserPlus, UserRound, Users } from "lucide-react";

import { ConfirmDialog, EditRow, Modal, ViewRow } from "@/app/components/ui/Modal";
import ImportarMembros from "@/app/components/importacao/ImportarMembros";
import CarteirinhaModal, { type Documento } from "@/app/components/carteirinha/Carteirinha";
import { AvisoDuplicado, AvisoForaDoRol, CampoSituacao, CamposMinisterio, CampoVinculo, EtiquetasFicha } from "@/app/components/membro/CamposFicha";
import { acharDuplicado, dadosDaFicha, duplicadoDe, fichaDe, fichaVazia, nomeCargo, nomeSituacao, nomeVinculo, noRol, temCredencial, type Duplicado, type Ficha, type FichaMembro } from "@/app/components/membro/ficha";
import { apiMessage, Carregando, initials, PageShell, useAvisoDeFalha, Pager, SearchBox, SortMenu } from "@/app/components/ui/PageParts";
import { birthday, brDate } from "@/app/utils/date";
import { displayPhone, formatPhone, isValidPhone } from "@/app/utils/phone";
import { CampoResponsavel, CamposConsentimento, hojeIso, menorDeIdade, textoConsentimento, type Forma } from "@/app/components/lgpd/consentimento";
import { abasDoMembro, nomeDeArquivo, type DadosMembro } from "@/app/components/lgpd/exportacao";
import { baixar, gerarPlanilha } from "@/app/components/importacao/planilha";
import api from "../../api/api";
import { ajuste, atualizar, mudar, noToque, useLista } from "@/app/api/dados";
import { rotas } from "@/app/api/rotas";
import { ehDaMatriz, ehPastor, useSessao } from "@/app/utils/sessao";

import "react-toastify/dist/ReactToastify.css";

interface Membro extends FichaMembro {
  id_membro: number;
  cod_membro: string;
  nome: string;
  numero: string | null;
  birth: string;
  novo_convertido: "Sim" | "Não";
  id_departamento: number | null;
  id_igreja: number;
  responsavel?: string | null;
  consentimento_em?: string | null;
  consentimento_forma?: string | null;
}
interface Departamento { id_departamento: number; nome: string }

type Sort = "recent" | "oldest" | "name-asc" | "name-desc" | "niver";
type Filtro = "todos" | "membros" | "congregados" | "obreiros" | "fora";
type Form = Ficha & { cod: string; nome: string; tel: string; nasc: string; dep: string; novo: "Sim" | "Não"; forma: Forma | ""; em: string; resp: string };

const SORTS: [Sort, string][] = [["recent", "Adicionados recentemente"], ["oldest", "Adicionados antigamente"], ["name-asc", "Nome A-Z"], ["name-desc", "Nome Z-A"], ["niver", "Aniversário (jan → dez)"]];
// Quem saiu do rol só aparece na última aba.
const FILTROS: [Filtro, string, (m: Membro) => boolean][] = [
  ["todos", "Todos", noRol],
  ["membros", "Membros", (m) => noRol(m) && m.vinculo !== "congregado"],
  ["congregados", "Congregados", (m) => noRol(m) && m.vinculo === "congregado"],
  ["obreiros", "Obreiros", (m) => noRol(m) && !!m.cargo],
  ["fora", "Fora do rol", (m) => !noRol(m)],
];
const vazio = (): Form => ({ ...fichaVazia(), cod: "", nome: "", tel: "", nasc: "", dep: "", novo: "Não", forma: "", em: hojeIso(), resp: "" });
const POR_PAGINA = 10;
const toastConfig = { position: "top-center" as const, autoClose: 1800, theme: "colored" as const };
const COLS = "minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)";

export default function Membros() {
  const sessao = useSessao();
  const url = rotas.membros(sessao);
  const { lista: membros, erro, carregando } = useLista<Membro>(url);
  const { lista: departamentos } = useLista<Departamento>(rotas.nomesDepartamentos);
  useAvisoDeFalha(erro, "Erro ao carregar membros.", toastConfig);
  const matriz = ehDaMatriz(sessao);
  const pastor = ehPastor(sessao);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Sort>("recent");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [pagina, setPagina] = useState(1);

  const [modal, setModal] = useState<"det" | "form" | Documento | null>(null);
  const [sel, setSel] = useState<Membro | null>(null);
  const [form, setForm] = useState<Form>(vazio);
  const [exportando, setExportando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<Membro | null>(null);
  const [importando, setImportando] = useState(false);
  const [recusado, setRecusado] = useState<Duplicado | null>(null);

  const nomeDep = useCallback((id: number | null) => departamentos.find((d) => d.id_departamento === id)?.nome || "", [departamentos]);

  const contagem = useMemo(() => Object.fromEntries(FILTROS.map(([k, , vale]) => [k, membros.filter(vale).length])) as Record<Filtro, number>, [membros]);
  // Ao cadastrar: avisa enquanto digita. Se a lista daqui estiver atrasada, a API avisa ao salvar.
  const duplicado = !sel && modal === "form" ? acharDuplicado(membros, form.nome, form.nasc) ?? recusado : null;

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const digitos = termo.replace(/\D/g, "");
    const daAba = FILTROS.find(([k]) => k === filtro)![2];
    const filtrados = membros.filter((m) => daAba(m)).filter((m) => !termo
      || `${m.nome} ${m.cod_membro} ${nomeDep(m.id_departamento)} ${nomeCargo(m.cargo)}`.toLowerCase().includes(termo)
      || (digitos !== "" && String(m.numero ?? "").includes(digitos)));
    const cmp: Record<Sort, (a: Membro, b: Membro) => number> = {
      recent: (a, b) => b.id_membro - a.id_membro,
      oldest: (a, b) => a.id_membro - b.id_membro,
      "name-asc": (a, b) => a.nome.localeCompare(b.nome),
      "name-desc": (a, b) => b.nome.localeCompare(a.nome),
      niver: (a, b) => birthday(a.birth).chave - birthday(b.birth).chave,
    };
    return [...filtrados].sort(cmp[ordem]);
  }, [membros, busca, ordem, filtro, nomeDep]);

  useEffect(() => { setPagina(1); }, [busca, ordem, filtro]);
  useEffect(() => { setRecusado(null); }, [form.nome, form.nasc]);
  const visiveis = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const novo = () => { setSel(null); setForm(vazio()); setModal("form"); };
  const editar = () => {
    if (!sel) return;
    setForm({ ...fichaDe(sel), cod: sel.cod_membro || "", nome: sel.nome || "", tel: formatPhone(sel.numero), nasc: (sel.birth || "").slice(0, 10), dep: sel.id_departamento ? String(sel.id_departamento) : "", novo: sel.novo_convertido === "Sim" ? "Sim" : "Não",
      forma: (["assinado", "verbal", "online"].includes(sel.consentimento_forma ?? "") ? sel.consentimento_forma : "") as Forma | "",
      em: (sel.consentimento_em || "").slice(0, 10) || hojeIso(), resp: sel.responsavel || "" });
    setModal("form");
  };
  const fechar = () => { setModal(null); setSel(null); };
  const voltar = () => setModal(sel ? "det" : null);
  const mudarFicha = (mudou: Partial<Ficha>) => setForm((f) => ({ ...f, ...mudou }));
  const campo = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function salvar(event?: React.FormEvent) {
    event?.preventDefault();
    if (!form.nome.trim() || !form.nasc) return void toast.warn("Preencha nome e nascimento.", toastConfig);
    if (sel && !form.cod.trim()) return void toast.warn("Informe o código.", toastConfig);
    if (form.tel.trim() && !isValidPhone(form.tel)) return void toast.warn("Celular inválido. Use DDD + número, por exemplo (11) 98765-4321.", toastConfig);
    // Cadastro novo exige o consentimento; na edição, sem escolher forma mantém o registro atual (ex.: importação).
    if (!sel && !form.forma) return void toast.warn("Registre como a pessoa consentiu com o uso dos dados.", toastConfig);
    if (form.forma && !form.em) return void toast.warn("Informe a data do consentimento.", toastConfig);
    if (form.forma && menorDeIdade(form.nasc) && !form.resp.trim()) return void toast.warn("Menor de 12 anos: informe o responsável que autorizou.", toastConfig);
    const dados = { cod_membro: form.cod.trim(), nome: form.nome.trim(), numero: form.tel.trim(), birth: form.nasc, novo_convertido: form.novo, id_departamento: form.dep && noRol(form) ? Number(form.dep) : null, ...dadosDaFicha(form, hojeIso()),
      ...(form.forma ? { consentimento_em: form.em, consentimento_forma: form.forma } : {}), responsavel: form.resp.trim() || null };
    setSalvando(true);
    try {
      if (sel) {
        await api.put(`/membro/${sel.id_membro}/${sel.id_igreja}`, dados);
        const novo = { ...sel, ...dados, numero: dados.numero.replace(/\D/g, "") || null };
        mudar<Membro[]>(url, (l) => l.map((m) => (m.id_membro === sel.id_membro ? { ...m, ...novo } : m)));
        setSel(novo);
        setModal("det");
        toast.success("Membro atualizado com sucesso!", toastConfig);
      } else {
        const { data } = await api.post<{ cod_membro: string }>("/membro", { ...dados, confirmar_duplicado: !!duplicado });
        fechar();
        toast.success(`Cadastro salvo com o código ${data.cod_membro}.`, toastConfig);
      }
    } catch (error) {
      const igual = duplicadoDe(error);
      if (igual) { setRecusado(igual); return; }
      toast.error(apiMessage(error, sel ? "Erro na atualização. Tente novamente." : "Erro no cadastro. Tente novamente."), toastConfig);
    } finally {
      setSalvando(false);
    }
  }

  async function exportarDados() {
    if (!sel) return;
    setExportando(true);
    try {
      const { data } = await api.get<DadosMembro>(`/membro/${sel.id_membro}/dados`);
      baixar(gerarPlanilha(abasDoMembro(data)), `Dados de ${nomeDeArquivo(String(data.membro.nome ?? ""), "membro")}.xlsx`);
      toast.success("Planilha com os dados do membro baixada.", toastConfig);
    } catch (error) {
      toast.error(apiMessage(error, "Não foi possível exportar os dados."), toastConfig);
    } finally {
      setExportando(false);
    }
  }

  // Some da lista na hora; se o servidor recusar, volta com o motivo.
  function excluir() {
    if (!paraExcluir) return;
    const id = paraExcluir.id_membro;
    noToque({
      exclusao: true,
      enviar: () => api.delete(`/membro/${id}`),
      ajustes: [ajuste<Membro[]>(url, (l) => l.filter((x) => x.id_membro !== id))],
      ok: () => toast.success("Membro removido com sucesso!", toastConfig),
      falhou: (e) => toast.error(apiMessage(e, "Erro ao remover membro."), toastConfig),
    });
    setParaExcluir(null);
    fechar();
  }

  const titleLinks = [{ label: "Ceifeiros", href: "/pages/ceifeiros" }, { label: "Departamentos", href: "/pages/departamentos" }, ...(matriz ? [{ label: "Igrejas", href: "/pages/igrejas" }] : []), { label: "Aniversariantes do mês", href: "/pages/aniversariantes" }];

  return (
    <PageShell
      crumbs={[{ label: "Início", href: "/pages/inicio" }, { label: "Membros" }]}
      title="Membros"
      titleLinks={titleLinks}
      after={(
        <>
          <Modal open={modal === "det" && !!sel} onClose={fechar} title="Detalhes do membro" subtitle={sel ? `Cód. ${sel.cod_membro}` : ""}>
            {sel && (
              <>
                <div className="mx-b">
                  <div className="pf">
                    <span className="av" aria-hidden="true">{initials(sel.nome)}</span>
                    <div><h3 className="xc-tit">{sel.nome}</h3><div className="mb-tags"><EtiquetasFicha m={sel} />{sel.novo_convertido === "Sim" && <span className="tag tag-ok">Novo convertido</span>}</div></div>
                  </div>
                  <div className="vw">
                    <ViewRow icon={Phone} label="Celular">{displayPhone(sel.numero) || "—"}</ViewRow>
                    <ViewRow icon={Calendar} label="Nascimento">{brDate(sel.birth)} · {birthday(sel.birth).texto.split("· ")[1]}</ViewRow>
                    <ViewRow icon={Church} label="Vínculo">{nomeVinculo(sel.vinculo ?? "membro")}{sel.batismo && ` · batismo em ${brDate(sel.batismo)}`}{sel.situacao && sel.situacao !== "ativo" && ` · ${nomeSituacao(sel.situacao).toLowerCase()} em ${brDate(sel.situacao_em)}`}</ViewRow>
                    {sel.cargo && <ViewRow icon={Award} label="Cargo">{nomeCargo(sel.cargo)}{sel.consagrado_em && ` · consagração em ${brDate(sel.consagrado_em)}`}
                      {pastor && temCredencial(sel) && <button type="button" className="lnk-acao" style={{ marginTop: 6 }} onClick={() => setModal("credencial")}><BadgeCheck className="i s16" aria-hidden="true" />Gerar credencial de obreiro</button>}
                    </ViewRow>}
                    <ViewRow icon={Users} label="Departamento">{nomeDep(sel.id_departamento) || "Sem departamento"}</ViewRow>
                    {sel.responsavel && <ViewRow icon={UserRound} label="Responsável">{sel.responsavel}</ViewRow>}
                    <ViewRow icon={ShieldCheck} label="Consentimento">{textoConsentimento(sel.consentimento_em, sel.consentimento_forma) ?? <span className="tag tag-and">Sem registro</span>}</ViewRow>
                  </div>
                  {pastor && (
                    <button type="button" className="lnk-acao" onClick={exportarDados} disabled={exportando}>
                      <Download className="i s16" aria-hidden="true" />{exportando ? "Gerando planilha…" : "Exportar dados do membro (.xlsx)"}
                    </button>
                  )}
                </div>
                <div className="mx-f split acoes">
                  <button type="button" className="btn dng-g" onClick={() => setParaExcluir(sel)}><Trash2 className="i s18" aria-hidden="true" />Excluir</button>
                  <div className="mx-f-g">
                    {noRol(sel) && <button type="button" className="btn" onClick={() => setModal("carteirinha")}><IdCard className="i s18" aria-hidden="true" />Carteirinha</button>}
                    <button type="button" className="btn pri" onClick={editar}><Pencil className="i s18" aria-hidden="true" />Editar</button>
                  </div>
                </div>
              </>
            )}
          </Modal>

          <Modal open={modal === "form"} onClose={fechar} as="form" onSubmit={salvar} title={sel ? "Editar membro" : "Novo membro"} subtitle={sel ? "Atualize os dados do membro." : "Preencha os dados para cadastrar."}>
            <div className="mx-b">
              <label className="sr" htmlFor="f-nome">Nome completo</label>
              <input id="f-nome" className="ed-tit" placeholder="Nome completo" maxLength={150} value={form.nome} onChange={campo("nome")} />
              <div className="vw">
                <CampoVinculo id="f" ficha={form} onChange={mudarFicha} />
                <EditRow icon={Phone} label="Celular" htmlFor="f-tel">
                  <input id="f-tel" className="ed-in" type="tel" inputMode="numeric" autoComplete="tel" placeholder="(11) 98765-4321" maxLength={20} value={form.tel} onChange={(e) => setForm((f) => ({ ...f, tel: formatPhone(e.target.value) }))} />
                </EditRow>
                <EditRow icon={Calendar} label="Nascimento" htmlFor="f-nasc"><input id="f-nasc" className="ed-in" type="date" value={form.nasc} onChange={campo("nasc")} /></EditRow>
                <CamposConsentimento id="f-cons" forma={form.forma} em={form.em} importado={sel?.consentimento_forma === "importacao"}
                  onForma={(v) => setForm((f) => ({ ...f, forma: v }))} onEm={(v) => setForm((f) => ({ ...f, em: v }))} />
                {(menorDeIdade(form.nasc) || form.resp) && <CampoResponsavel id="f-resp" valor={form.resp} onChange={(v) => setForm((f) => ({ ...f, resp: v }))} />}
              </div>
              {duplicado && <AvisoDuplicado d={duplicado} onAbrir={() => { const m = membros.find((x) => x.id_membro === duplicado.id_membro); if (m) { setSel(m); setModal("det"); } }} />}
              <p className="vw-t">Na igreja {!sel && <small>pode completar depois</small>}</p>
              <div className="vw">
                <CamposMinisterio id="f" ficha={form} onChange={mudarFicha} />
                <EditRow icon={Users} label="Departamento" htmlFor="f-dep">
                  <select id="f-dep" className="ed-in" value={noRol(form) ? form.dep : ""} disabled={!noRol(form)} onChange={campo("dep")}>
                    <option value="">Sem departamento</option>
                    {departamentos.map((d) => <option key={d.id_departamento} value={d.id_departamento}>{d.nome}</option>)}
                  </select>
                </EditRow>
                <EditRow icon={Sparkles} label="Novo convertido" labelId="f-nc-l">
                  <div className="chips" role="radiogroup" aria-labelledby="f-nc-l">
                    {(["Sim", "Não"] as const).map((v) => (
                      <label key={v}><input type="radio" name="f-nc" value={v} checked={form.novo === v} onChange={() => setForm((f) => ({ ...f, novo: v }))} />{v}</label>
                    ))}
                  </div>
                </EditRow>
                <EditRow icon={Hash} label="Código" htmlFor="f-cod"><input id="f-cod" className="ed-in" placeholder={sel ? "Ex.: M-0110" : "Automático, se ficar em branco"} maxLength={16} value={form.cod} onChange={campo("cod")} /></EditRow>
                {sel && <CampoSituacao id="f" ficha={form} onChange={mudarFicha} />}
              </div>
              {sel && noRol(sel) && !noRol(form) && <AvisoForaDoRol />}
            </div>
            <div className="mx-f">
              <button type="button" className="btn ghost" onClick={voltar}>Cancelar</button>
              <button type="submit" className="btn pri" disabled={!form.nome.trim() || salvando}>{sel ? "Salvar alterações" : duplicado ? "É outra pessoa, cadastrar" : form.vinculo === "congregado" ? "Cadastrar congregado" : "Cadastrar membro"}</button>
            </div>
          </Modal>

          <ConfirmDialog
            open={!!paraExcluir}
            onCancel={() => setParaExcluir(null)}
            onConfirm={excluir}
            title="Excluir membro?"
            message={<>“{paraExcluir?.nome}” será removido da lista de membros. As contribuições continuam no financeiro, sem o nome; descrições digitadas à mão não mudam. Essa ação não pode ser desfeita.</>}
          />
          <CarteirinhaModal doc={modal === "credencial" ? "credencial" : "carteirinha"} id_membro={(modal === "carteirinha" || modal === "credencial") && sel ? sel.id_membro : null} nome={sel?.nome ?? ""} onVoltar={() => setModal("det")} onClose={fechar} />
          <ImportarMembros open={importando} onClose={() => setImportando(false)} onImportado={() => void atualizar(url)} />
          <ToastContainer />
        </>
      )}
    >
      <div className="toolbar">
        <SearchBox value={busca} onChange={setBusca} placeholder="Pesquisar membros..." />
        <SortMenu options={SORTS} value={ordem} onChange={setOrdem} />
        <button type="button" className="btn imp-btn" onClick={() => setImportando(true)}><Upload className="i s20" aria-hidden="true" />Importar planilha</button>
        <button type="button" className="btn-add" onClick={novo}><Plus className="i s20" aria-hidden="true" />Novo Membro</button>
      </div>

      <div className="tabs" role="tablist" aria-label="Quem mostrar" style={{ background: "#EFEADF" }}>
        {FILTROS.map(([k, rotulo]) => <button key={k} type="button" role="tab" className={filtro === k ? "on" : ""} aria-selected={filtro === k} onClick={() => setFiltro(k)}>{rotulo}{!carregando && ` (${contagem[k]})`}</button>)}
      </div>

      {carregando ? <Carregando /> : lista.length === 0 ? (
        <div className="card empty">
          <div style={{ display: "grid", placeItems: "center", width: 64, height: 64, margin: "0 auto 12px", borderRadius: 999, background: "#EAF2EE", color: "#2D6A4F" }}><UserPlus className="i s32" aria-hidden="true" /></div>
          <h3 className="t1" style={{ fontSize: 20, color: "#1f2937" }}>Nenhum membro encontrado</h3>
          <p style={{ marginTop: 6 }}>{busca ? "Tente ajustar sua busca ou olhar em outra aba" : membros.length ? "Ninguém nesta aba por enquanto" : "Cadastre o primeiro membro da igreja"}</p>
        </div>
      ) : (
        <>
          <div className="tbl-wrap lite">
            <div className="dt">
              <div className="dt-h" style={{ gridTemplateColumns: COLS }}><span>Membro</span><span>Departamento</span><span>Celular</span><span>Aniversário</span></div>
              {visiveis.map((m) => {
                const niver = birthday(m.birth);
                const dep = nomeDep(m.id_departamento);
                return (
                  <div key={m.id_membro} className="dt-r" style={{ gridTemplateColumns: COLS }}>
                    <button type="button" className="hit" aria-label={`Ver ${m.nome}`} onClick={() => { setSel(m); setModal("det"); }} />
                    <div className="c-mb" data-label="Membro">
                      <div className="mb">
                        <span className="av" aria-hidden="true">{initials(m.nome)}</span>
                        <div>
                          <p className="mb-n"><span className="mb-t">{m.nome}</span><EtiquetasFicha m={m} />{m.novo_convertido === "Sim" && <span className="tag tag-ok">Novo convertido</span>}</p>
                          <p className="mb-c">{m.cod_membro}</p>
                        </div>
                      </div>
                    </div>
                    <span className="c-dep" data-label="Departamento">{dep ? <span className="tag tag-loc">{dep}</span> : <span className="mb-c">—</span>}</span>
                    <span className="c-tel" data-label="Celular">{displayPhone(m.numero) || "—"}</span>
                    <span className="c-niv" data-label="Aniversário">
                      <span className={`niver${niver.mes ? " mes" : ""}`}>{niver.mes && <Cake className="i" aria-hidden="true" />}{niver.texto}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <Pager page={pagina} total={lista.length} perPage={POR_PAGINA} onPage={setPagina} />
        </>
      )}
    </PageShell>
  );
}
