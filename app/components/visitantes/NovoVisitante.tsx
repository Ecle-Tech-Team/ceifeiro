"use client";
import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Calendar, Church, Phone, Users } from "lucide-react";

import { EditRow, Modal } from "@/app/components/ui/Modal";
import { CamposConsentimento, hojeIso, type Forma } from "@/app/components/lgpd/consentimento";
import { apiMessage } from "@/app/components/ui/PageParts";
import { formatPhone, isValidPhone } from "@/app/utils/phone";
import api from "@/app/api/api";

// Cadastro de visitante: o mesmo no app do obreiro (celular) e no acompanhamento (computador).
type Membro = { id_membro: number; nome: string };
type Igreja = { id_igreja: number; nome: string };

const Vazio = () => <span aria-hidden="true" />;
const vazio = { nome: "", cristao: "", celular: "", convidado: "", data: "", congregacao: "", ministerio: "", igreja: "", forma: "" as Forma | "", em: "" };

export function NovoVisitante({ open, onClose, onSaved, sheet = false }: { open: boolean; onClose: () => void; onSaved: () => void | Promise<void>; sheet?: boolean }) {
  const [d, setD] = useState(vazio);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.get("/visitante/membros").then(({ data }) => setMembros(Array.isArray(data) ? data : [])).catch(() => {});
    api.get("/visitante/igreja").then(({ data }) => setIgrejas(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (open) setD({ ...vazio, data: hojeIso(), em: hojeIso(), igreja: sessionStorage.getItem("id_igreja") || "" });
  }, [open]);

  const set = (k: keyof typeof vazio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const aviso = (msg: string) => void toast.warn(msg, { position: "top-center" });

  const cadastrar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!d.nome.trim()) return aviso("Informe o nome do visitante.");
    if (!d.cristao) return aviso("Informe se o visitante é cristão.");
    if (!d.data) return aviso("Informe a data da visita.");
    if (d.celular.trim() && !isValidPhone(d.celular)) return aviso("Celular inválido. Use DDD + número, por exemplo (11) 98765-4321.");
    if (!d.forma || !d.em) return aviso("Registre como o visitante consentiu com o uso dos dados.");
    setEnviando(true);
    try {
      await api.post("/visitante", {
        nome: d.nome.trim(),
        cristao: d.cristao,
        celular: d.celular.trim() || null,
        data_visita: d.data,
        congregacao: d.congregacao.trim() || null,
        ministerio: d.ministerio.trim() || null,
        convidado_por: d.convidado ? Number(d.convidado) : null,
        id_igreja: Number(d.igreja || sessionStorage.getItem("id_igreja")),
        consentimento_em: d.em,
        consentimento_forma: d.forma,
      });
      onClose();
      toast.success("Visitante cadastrado com sucesso!", { position: "top-center", autoClose: 1500 });
      await onSaved();
    } catch (error) {
      toast.error(apiMessage(error, "Não foi possível cadastrar o visitante."), { position: "top-center", autoClose: 4000 });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} sheet={sheet} as="form" onSubmit={cadastrar} title="Novo visitante" subtitle="Registre quem visitou a igreja hoje.">
      <div className="mx-b">
        <label className="sr" htmlFor="v-nome">Nome do visitante</label>
        <input id="v-nome" className="ed-tit" maxLength={150} placeholder="Nome do visitante" value={d.nome} onChange={set("nome")} />
        <div className="ed-f"><span className="ed-l" id="v-cr-l">É cristão?</span>
          <div className="chips" role="radiogroup" aria-labelledby="v-cr-l">
            {["Sim", "Não"].map((op) => <label key={op}><input type="radio" name="v-cr" value={op} checked={d.cristao === op} onChange={set("cristao")} />{op}</label>)}
          </div>
        </div>
        <div className="vw">
          <EditRow icon={Phone} label="Celular" htmlFor="v-cel">
            <input id="v-cel" className="ed-in" type="tel" inputMode="tel" placeholder="Opcional" value={d.celular} onChange={(e) => setD((x) => ({ ...x, celular: formatPhone(e.target.value) }))} />
          </EditRow>
          <EditRow icon={Users} label="Convidado por" htmlFor="v-conv">
            <select id="v-conv" className="ed-in" value={d.convidado} onChange={set("convidado")}>
              <option value="">Sem membro</option>
              {membros.map((m) => <option key={m.id_membro} value={m.id_membro}>{m.nome}</option>)}
            </select>
          </EditRow>
          <EditRow icon={Calendar} label="Visita" htmlFor="v-data"><input id="v-data" className="ed-in" type="date" max={hojeIso()} value={d.data} onChange={set("data")} /></EditRow>
          <EditRow icon={Church} label="Congregação" htmlFor="v-cong"><input id="v-cong" className="ed-in" maxLength={200} placeholder="Se frequenta outra igreja" value={d.congregacao} onChange={set("congregacao")} /></EditRow>
          <EditRow icon={Vazio} label="Ministério" htmlFor="v-min"><input id="v-min" className="ed-in" maxLength={150} placeholder="Opcional" value={d.ministerio} onChange={set("ministerio")} /></EditRow>
          <EditRow icon={Vazio} label="Realizadora" htmlFor="v-igr">
            <select id="v-igr" className="ed-in" value={d.igreja} onChange={set("igreja")}>
              {igrejas.length === 0 && <option value={d.igreja}>Minha igreja</option>}
              {igrejas.map((i) => <option key={i.id_igreja} value={i.id_igreja}>{i.nome}</option>)}
            </select>
          </EditRow>
          <CamposConsentimento id="v-cons" forma={d.forma} em={d.em} onForma={(v) => setD((x) => ({ ...x, forma: v }))} onEm={(v) => setD((x) => ({ ...x, em: v }))} />
        </div>
      </div>
      <div className="mx-f">
        <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn pri" disabled={!d.nome.trim() || enviando}>Cadastrar</button>
      </div>
    </Modal>
  );
}
