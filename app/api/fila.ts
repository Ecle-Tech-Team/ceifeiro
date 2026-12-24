// O que a pessoa já viu acontecer e o servidor ainda precisa gravar: uma linha excluída, uma
// presença marcada, um favorito. Um por vez, na ordem dos toques, sem prender a navegação.
// Só entra aqui o que o servidor aceita duas vezes com o mesmo resultado (marcar como X,
// excluir), porque sem resposta o envio é repetido. Cadastros (POST) ficam de fora.

export type EstadoFila = {
  pendentes: number;
  /** Parou depois das tentativas; espera a pessoa ou a volta da conexão. */
  parada: boolean;
};

type Envio = {
  enviar: () => Promise<unknown>;
  /** Exclusão: numa nova tentativa, "não existe mais" (403/404) quer dizer que a anterior deu certo. */
  exclusao?: boolean;
  ok: (resposta: unknown) => void;
  /** Recusado pelo servidor, ou descartado pela pessoa (erro null). */
  falhou: (erro: unknown) => void;
};

export const FILA_VAZIA: EstadoFila = { pendentes: 0, parada: false };
const esperar = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

export const statusDe = (erro: unknown) => (erro as { response?: { status?: number } } | null)?.response?.status;

// O servidor respondeu e não vai mudar de ideia. 5xx, 408, 429 e falta de resposta valem nova tentativa.
const definitivo = (erro: unknown) => {
  const status = statusDe(erro);
  return status !== undefined && status < 500 && status !== 408 && status !== 429;
};

export function criarFila(esperas = [0, 800, 2500]) {
  let fila: Envio[] = [];
  let estado = FILA_VAZIA;
  let rodando = false;
  const ouvintes = new Set<() => void>();
  const mudar = (parada = estado.parada) => {
    estado = { pendentes: fila.length, parada };
    ouvintes.forEach((o) => o());
  };

  // Devolve o que avisar no fim, ou null se nenhuma tentativa teve resposta.
  async function tentar(e: Envio, repetido: boolean): Promise<(() => void) | null> {
    for (let i = 0; i < esperas.length; i += 1) {
      if (esperas[i]) await esperar(esperas[i]);
      try {
        const resposta = await e.enviar();
        return () => e.ok(resposta);
      } catch (erro) {
        if (e.exclusao && (repetido || i > 0) && [403, 404].includes(statusDe(erro) ?? 0)) return () => e.ok(undefined);
        if (definitivo(erro)) return () => e.falhou(erro);
      }
    }
    return null;
  }

  const repetidos = new WeakSet<Envio>();
  async function rodar() {
    if (rodando) return;
    rodando = true;
    mudar(false);
    while (fila.length) {
      const atual = fila[0];
      const fim = await tentar(atual, repetidos.has(atual));
      if (fila[0] !== atual) continue; // descartado enquanto era enviado
      if (!fim) {
        repetidos.add(atual);
        mudar(true);
        break;
      }
      fila = fila.slice(1);
      fim();
      mudar();
    }
    rodando = false;
  }

  return {
    incluir(e: Envio) {
      fila = [...fila, e];
      mudar();
      if (!estado.parada) void rodar();
    },
    tentarDeNovo() {
      if (fila.length) void rodar();
    },
    /** Desiste do que não foi salvo: as telas voltam ao que está no servidor. */
    descartar() {
      const antes = fila;
      fila = [];
      antes.forEach((e) => e.falhou(null));
      mudar(false);
    },
    /** Antes de sair da conta: espera o que falta, até o limite. */
    async esvaziar(limite = 4000) {
      const fim = Date.now() + limite;
      while (fila.length && !estado.parada && Date.now() < fim) await esperar(50);
    },
    ouvir(o: () => void) {
      ouvintes.add(o);
      return () => { ouvintes.delete(o); };
    },
    ver: () => estado,
  };
}

export const fila = criarFila();
