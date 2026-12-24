import React, { useState, useEffect, FormEvent } from "react";
import { CalendarDays, Clock3, Trash2 } from "lucide-react";
import { format } from "date-fns";
import api from "@/app/api/api";

interface Igreja {
  id_igreja: number;
  nome: string;
  id_matriz: number;
  is_global: boolean;
}

interface EventosProps {
  h4?: string;
  h3?: string;
  data_inicio?: string;
  hora_inicio?: string;
  data_fim?: string;
  hora_fim?: string;
  tipo_evento?: string;
  onClick?: (event: FormEvent<Element>) => void;
  onDelete: () => void;
}

export default function EventosCard({
  h3,
  h4,
  data_inicio,
  hora_inicio,
  data_fim,
  hora_fim,
  tipo_evento,
  onClick = () => {},
  onDelete,
}: EventosProps) {
  const cargoUsuario =
    typeof window !== "undefined" ? sessionStorage.getItem("cargo") : null;

  // Condição para mostrar o botão apagar
  const podeApagar =
    tipo_evento !== "matriz" || cargoUsuario === "Pastor Matriz";

  return (
    <main>
      <div className="flex flex-col bg-white rounded-xl shadow-xl px-5 py-5 h-[39vh] w-[33vh]">
        <div className="flex">
          {podeApagar && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="px-2 py-1 bg-red-500 text-white rounded hover:bg-red-600"
            >
<Trash2 width={30} height={40} aria-label="lixo Icon" />
            </button>
          )}
        </div>

        <div className="flex justify-center text-left">
          <h4 className="text-marca text3 text-lg text-left mt-3 truncate">
            Em <span className="text-marca text3 text-xl text-left">{h4}</span>
          </h4>
        </div>

        <h4 className="text-black text3 text-lg text-center pt-1">
          {tipo_evento === "matriz" ? "Evento da Matriz" : "Evento Local"}
        </h4>

        <h3 className="text-black text1 text-3xl mb-4 flex justify-center text-left truncate">
          {h3}
        </h3>

        <div className="flex justify-center">
          <div className="flex flex-col justify-center">
            <div className="flex">
<CalendarDays width={20} height={20} aria-hidden="true" />
              <p className="text-marca text3 ml-1">Início</p>
            </div>
            <p className="text-black text3 text-lg my-2">{data_inicio}</p>
            <div className="flex mt-1">
<Clock3 width={20} height={20} aria-hidden="true" />
              <p className="text-black text3 text-xl ml-1">{hora_inicio}</p>
            </div>
          </div>

          <div className="flex flex-col ml-2">
            <div className="flex">
<CalendarDays width={20} height={20} aria-hidden="true" />
              <p className="text-marca text3 ml-1">Fim</p>
            </div>
            <p className="text-black text3 text-lg my-2">{data_fim}</p>
            <div className="flex mt-1">
<Clock3 width={20} height={20} aria-hidden="true" />
              <p className="text-black text3 text-xl ml-1">{hora_fim}</p>
            </div>
          </div>
        </div>
        <div className="flex justify-center mt-auto">
          <button
            className="bg-marca px-20 py-1.5 text-white text2 text-lg rounded-xl cursor-pointer"
            onClick={onClick}
          >
            Veja Mais
          </button>
        </div>
      </div>
    </main>
  );
}
