"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Calendar, Package, Plus, Tag } from "lucide-react";

import { MobileSearch, MobileShell, MobileTitle, normalizar } from "@/app/components/mobile/MobileParts";
import { SortMenu, apiMessage } from "@/app/components/ui/PageParts";
import { EditRow, Modal } from "@/app/components/ui/Modal";
import { brDate } from "@/app/utils/date";
import api from "@/app/api/api";

interface Pedido {
  id_pedido: number;
  nome_produto: string;
  categoria_produto: string;
  quantidade: number;
  data_pedido: string;
  status_pedido: string | null;
  data_entrega?: string | null;
  motivo_recusa?: string | null;
}

type Ordem = "recent" | "oldest" | "name-asc" | "name-desc" | "data";
const ORDENS: [Ordem, string][] = [["recent", "Adicionados recentemente"], ["oldest", "Adicionados antigamente"], ["name-asc", "Nome A-Z"], ["name-desc", "Nome Z-A"], ["data", "Data do Pedido"]];
const CATEGORIAS = ["Limpeza", "Cozinha", "Descartável", "Material de Construção", "Eletrônico", "Eletroeletrônico", "Móvel"];
const badge = (s?: string | null) => (s === "Entregue" ? "badge b-ok" : s === "Recusado" ? "badge b-rec" : "badge b-and");
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function PedidosMobile() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [termo, setTermo] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("recent");
  const [novo, setNovo] = useState(false);
  const [d, setD] = useState({ nome: "", cat: "", qtd: "1", data: hoje() });
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get(`/pedido/${sessionStorage.getItem("id_igreja")}`);
      setPedidos(Array.isArray(data) ? data : []);
    } catch {
      setPedidos([]);
    } finally {
      setCarregado(true);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const lista = useMemo(() => {
    const q = normalizar(termo);
    const filtrados = pedidos.filter((p) => normalizar(`${p.nome_produto} ${p.categoria_produto} ${brDate(p.data_pedido)}`).includes(q));
    const cmp: Record<Ordem, (a: Pedido, b: Pedido) => number> = {
      recent: (a, b) => b.id_pedido - a.id_pedido,
      oldest: (a, b) => a.id_pedido - b.id_pedido,
      "name-asc": (a, b) => a.nome_produto.localeCompare(b.nome_produto),
      "name-desc": (a, b) => b.nome_produto.localeCompare(a.nome_produto),
      data: (a, b) => String(b.data_pedido).localeCompare(String(a.data_pedido)),
    };
    return [...filtrados].sort(cmp[ordem]);
  }, [pedidos, termo, ordem]);

  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const abrirNovo = () => { setD({ nome: "", cat: "", qtd: "1", data: hoje() }); setNovo(true); };
  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    const quantidade = Number(d.qtd);
    if (!d.nome.trim() || !d.cat || !d.data) return void toast.warn("Preencha o item, a categoria e a data.", { position: "top-center" });
    if (!Number.isInteger(quantidade) || quantidade < 1) return void toast.warn("A quantidade precisa ser um número inteiro maior que zero.", { position: "top-center" });
    setEnviando(true);
    try {
      await api.post("/pedido", { nome_produto: d.nome.trim(), categoria_produto: d.cat, quantidade, data_pedido: d.data });
      setNovo(false);
      setOrdem("recent");
      toast.success("Pedido enviado com sucesso!", { position: "top-center", autoClose: 1500 });
      await carregar();
    } catch (error) {
      toast.error(apiMessage(error, "Não foi possível enviar o pedido."), { position: "top-center", autoClose: 4000 });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <MobileShell aba="pedidos" after={<ToastContainer />}>
      <MobileTitle titulo="Pedidos" />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 48px", gap: 8 }}>
        <MobileSearch termo={termo} onPesquisar={setTermo} placeholder="Pesquisar pedidos..." titulo="Pesquisar pedidos" subtitulo="Busque por nome, categoria ou data." exemplo="Ex.: Detergente, Limpeza, 12/11" />
        <SortMenu options={ORDENS} value={ordem} onChange={setOrdem} />
        <button type="button" className="btn-add" style={{ gridColumn: "1 / -1" }} onClick={abrirNovo}><Plus className="i s20" aria-hidden="true" />Novo Pedido</button>
      </div>

      {carregado && lista.length === 0 && <p className="card empty">{termo ? "Nenhum pedido encontrado." : "Nenhum pedido feito ainda."}</p>}
      {lista.map((p) => (
        <div key={p.id_pedido} className="card" style={{ display: "flex", flexDirection: "column", gap: 6, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h3 className="t1" style={{ fontSize: 18, color: "#000", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.nome_produto}</h3>
            <span className={badge(p.status_pedido)}>{p.status_pedido || "Em Andamento"}</span>
          </div>
          <p style={{ fontSize: 14, color: "#475569" }}>{p.categoria_produto} · {p.quantidade} un. · {brDate(p.data_pedido)}</p>
          {p.status_pedido === "Entregue" && p.data_entrega && <p style={{ fontSize: 14, color: "#166b1a" }}>Entregue em {brDate(p.data_entrega)}</p>}
          {p.status_pedido === "Recusado" && p.motivo_recusa && <p style={{ fontSize: 14, color: "#b42318" }}>Motivo: {p.motivo_recusa}</p>}
        </div>
      ))}

      <Modal open={novo} onClose={() => setNovo(false)} sheet as="form" onSubmit={enviar} title="Novo pedido" subtitle="Peça materiais para a igreja.">
        <div className="mx-b">
          <label className="sr" htmlFor="pn-nome">O que você precisa?</label>
          <input id="pn-nome" className="ed-tit" maxLength={150} placeholder="O que você precisa?" value={d.nome} onChange={set("nome")} />
          <div className="vw">
            <EditRow icon={Tag} label="Categoria" htmlFor="pn-cat">
              <select id="pn-cat" className="ed-in" value={d.cat} onChange={set("cat")}>
                <option value="">Selecione</option>
                {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </EditRow>
            <EditRow icon={Package} label="Quantidade" htmlFor="pn-qtd"><input id="pn-qtd" className="ed-in" type="number" min={1} step={1} inputMode="numeric" value={d.qtd} onChange={set("qtd")} /></EditRow>
            <EditRow icon={Calendar} label="Data" htmlFor="pn-data"><input id="pn-data" className="ed-in" type="date" value={d.data} onChange={set("data")} /></EditRow>
          </div>
        </div>
        <div className="mx-f">
          <button type="button" className="btn ghost" onClick={() => setNovo(false)}>Cancelar</button>
          <button type="submit" className="btn pri" disabled={!d.nome.trim() || enviando}>Enviar pedido</button>
        </div>
      </Modal>
    </MobileShell>
  );
}
