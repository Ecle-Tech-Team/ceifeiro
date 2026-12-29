// As leituras de cada tela, num lugar só: a tela usa daqui a mesma url que é buscada antes do toque.
// undefined = a sessão ainda não foi lida (carregando); null = sem igreja, nada a buscar.
import { periodo } from '../components/relatorio/periodo';
import { ehDaMatriz, ehPastor, type Sessao } from '../utils/sessao';

type S = Sessao | null;
const daIgreja = (monta: (igreja: string) => string) => (s: S) => (s ? (s.id_igreja ? monta(s.id_igreja) : null) : undefined);

export const rotas = {
  assinatura: '/assinatura',
  planos: '/assinatura/planos',
  faturas: '/assinatura/faturas',
  igreja: daIgreja((i) => `/igreja/${i}`),
  membros: daIgreja((i) => `/membro/igreja/${i}`),
  aniversariantes: (mes: number) => `/membro/aniversariantes/${mes + 1}`,
  departamentos: daIgreja((i) => `/departamento/${i}`),
  nomesDepartamentos: '/departamento',
  ceifeiros: daIgreja((i) => `/cadastro/ceifeiros/${i}`),
  eventos: daIgreja((i) => `/evento/matriz/${i}`),
  avisos: daIgreja((i) => `/avisos/matriz/${i}`),
  visitantes: daIgreja((i) => `/visitante/${i}`),
  acompanhamento: '/visitante/acompanhamento',
  visitanteMembros: '/visitante/membros',
  visitanteIgrejas: '/visitante/igreja',
  pedidos: daIgreja((i) => `/pedido/${i}`),
  pedidosRecebidos: '/pedido/recebidos',
  estoque: daIgreja((i) => `/estoque/${i}`),
  financas: daIgreja((i) => `/financas/${i}`),
  saldo: daIgreja((i) => `/financas/saldo/${i}`),
  orcamento: (ano: number) => `/orcamento/${ano}`,
  informes: (ano: number) => `/financas/informes/${ano}`,
  escalas: '/escala',
  minhasEscalas: '/escala/minhas',
  visitas: '/visita',
  cartas: '/carta',
  acesso: '/acesso',
  igrejas: (s: S) => (s ? (s.id_user ? `/igreja/subordinadasUser/${s.id_user}` : null) : undefined),
  filiais: '/igreja/filiais',
  relatorioRede: (de: string, ate: string) => `/rede/relatorio/${de}/${ate}`,
  subordinadas: (s: S) => (s ? (s.cargo === 'Pastor Matriz' && s.id_igreja ? `/igreja/subordinadas/${s.id_igreja}` : null) : undefined),
  total: {
    membros: daIgreja((i) => `/membro/count/${i}`),
    eventos: daIgreja((i) => `/evento/count/${i}`),
    visitantes: daIgreja((i) => `/visitante/count/${i}`),
    entregues: daIgreja((i) => `/pedido/count/entregue/${i}`),
    andamento: daIgreja((i) => `/pedido/count/em-andamento/${i}`),
    recusados: daIgreja((i) => `/pedido/count/recusados/${i}`),
    pedidos: daIgreja((i) => `/pedido/count/total/${i}`),
  },
};

const anoDeHoje = () => new Date().getFullYear();
const pastor = (s: S, urls: (string | null | undefined)[]) => (ehPastor(s) ? urls : []);

// O que cada tela pede ao abrir. Ficam de fora, de propósito, as leituras que a API registra como
// atividade (exportar dados do membro, emitir recibo): só podem acontecer quando a pessoa pede.
const LEITURAS: Record<string, (s: Sessao) => (string | null | undefined)[]> = {
  '/pages/inicio': (s) => [...['membros', 'eventos', 'visitantes', 'entregues', 'andamento', 'recusados'].map((k) => rotas.total[k as keyof typeof rotas.total](s)),
    ...pastor(s, [rotas.saldo(s)]), rotas.subordinadas(s), rotas.aniversariantes(new Date().getMonth())],
  '/pages/inicioMobile': (s) => [rotas.minhasEscalas, ...['eventos', 'visitantes', 'entregues', 'andamento', 'recusados', 'pedidos'].map((k) => rotas.total[k as keyof typeof rotas.total](s))],
  '/pages/membros': (s) => [rotas.membros(s), rotas.nomesDepartamentos],
  '/pages/aniversariantes': () => [rotas.aniversariantes(new Date().getMonth())],
  '/pages/departamentos': (s) => [rotas.departamentos(s)],
  '/pages/ceifeiros': (s) => [rotas.ceifeiros(s)],
  '/pages/eventos': (s) => [rotas.eventos(s)],
  '/pages/eventosMobile': (s) => [rotas.eventos(s)],
  '/pages/avisos': (s) => [rotas.avisos(s)],
  '/pages/avisosMobile': (s) => [rotas.avisos(s)],
  '/pages/visitantes': () => [rotas.acompanhamento],
  '/pages/visitantesMobile': (s) => [rotas.visitantes(s)],
  '/pages/pedidos': (s) => [rotas.pedidos(s), ...(!s.id_matriz && (ehPastor(s) || ehDaMatriz(s)) ? [rotas.pedidosRecebidos] : [])],
  '/pages/pedidosMobile': (s) => [rotas.pedidos(s)],
  '/pages/estoque': (s) => [rotas.estoque(s)],
  '/pages/financeiro': (s) => pastor(s, [rotas.financas(s), rotas.saldo(s)]),
  '/pages/relatorio': (s) => pastor(s, [rotas.financas(s), rotas.igreja(s)]),
  '/pages/relatorioRede': (s) => (s.cargo === 'Pastor Matriz' ? [rotas.relatorioRede(...periodo('doze'))] : []),
  '/pages/orcamento': (s) => pastor(s, [rotas.orcamento(anoDeHoje())]),
  '/pages/informe': (s) => pastor(s, [rotas.informes(anoDeHoje() - 1)]),
  '/pages/escalas': (s) => pastor(s, [rotas.escalas, rotas.membros(s)]),
  '/pages/escalasMobile': () => [rotas.minhasEscalas],
  '/pages/congregar': (s) => pastor(s, [rotas.visitas, rotas.membros(s)]),
  '/pages/cartas': (s) => pastor(s, [rotas.cartas, rotas.membros(s)]),
  '/pages/acessoApp': (s) => pastor(s, [rotas.acesso]),
  '/pages/configuracoes': (s) => [rotas.igreja(s)],
  '/pages/configuracoesMobile': (s) => [rotas.igreja(s)],
  '/pages/igrejas': (s) => (ehDaMatriz(s) ? [rotas.igrejas(s), rotas.filiais] : []),
};

export const leiturasDe = (pathname: string, s: S) => (s?.id_igreja ? LEITURAS[pathname]?.(s) ?? [] : []);

/** As telas mais usadas de cada cargo: carregadas quando o sistema está parado. */
export function telasProvaveis(s: S): string[] {
  if (!s?.id_igreja) return [];
  if (!ehPastor(s)) return ['/pages/inicioMobile', '/pages/eventosMobile', '/pages/visitantesMobile', '/pages/pedidosMobile', '/pages/escalasMobile'];
  return ['/pages/inicio', '/pages/eventos', ehDaMatriz(s) ? '/pages/igrejas' : '/pages/membros', '/pages/visitantes', '/pages/financeiro', '/pages/pedidos'];
}
