// Planilhas com os dados guardados no Ceifeiro, uma aba para cada parte: tudo da igreja (POST /exportacao)
// e tudo de um membro (GET /membro/:id/dados). Só monta as abas; quem baixa é a tela.
import type { Aba, CelulaXlsx } from '@/app/components/importacao/planilha';
import { nomeCargo, nomeSituacao, nomeVinculo } from '../membro/ficha.ts';

type Valor = string | number | null;
type Linha = Record<string, Valor>;
type Hino = { ordem: number; hinario: string; numero: number };
type Parte = { k: string; obs?: string; c?: number[] };
type Listas = 'usuarios' | 'membros' | 'departamentos' | 'visitantes' | 'visitante_contatos' | 'financas' | 'orcamento' | 'informes_enviados' | 'informes_pedidos'
  | 'cartas' | 'eventos' | 'avisos' | 'escalas' | 'visitas' | 'visita_participantes' | 'estoque' | 'pedidos' | 'grupo_presencas' | 'app_pedidos' | 'atividades';
export type DadosIgreja = Record<Listas, Linha[]> & {
  igreja: Linha;
  grupo_agenda: (Linha & { hinos: Hino[] | null })[];
  grupo_hinos: (Linha & { partes: Parte[] | null })[];
};

/** Resposta ao pedido de acesso do titular. app: null quando não há nada dela no app; conta: null se o acesso foi tirado. */
export type DadosMembro = {
  membro: Linha;
  app: { conta: Linha | null; favoritos: Linha[]; recentes: Linha[]; playlists: Linha[]; presencas: Linha[]; informes_pedidos: number[] } | null;
} & Record<'contribuicoes' | 'visitantes_convidados' | 'informes_enviados' | 'cartas' | 'escalas' | 'visitas', Linha[]>;

const NOMES: Record<string, Record<string, string>> = {
  consentimento: { assinado: 'Ficha assinada', verbal: 'Verbal', online: 'Online', importacao: 'Declarado na importação' },
  departamento: { geral: 'Geral', louvor: 'Louvor' },
  etapa: { prim: 'Primeira visita', cont: 'Contato feito', volt: 'Voltou', memb: 'Virou membro' },
  contato: { ligacao: 'Ligação', whatsapp: 'WhatsApp', visita: 'Visita', voltou: 'Voltou', membro: 'Virou membro' },
  carta: { rec: 'Recomendação', mud: 'Mudança', apr: 'Apresentação' },
  escala: { pend: 'Aguardando', ok: 'Confirmado', troca: 'Pediu troca' },
  sentido: { vai: 'Nossa visita', vem: 'Visita recebida' },
  transporte: { carro: 'Carro próprio', van: 'Van da igreja', onibus: 'Ônibus fretado' },
  visita: { aguarda: 'Aguardando resposta', ok: 'Confirmada', sugerida: 'Outra data sugerida', cancelada: 'Cancelada' },
  presenca: { vai: 'Vai', nao: 'Não vai', sem: 'Sem resposta' },
  agenda: { ensaio: 'Ensaio', apresentacao: 'Apresentação' },
  hinario: { harpa: 'Harpa Cristã', ccb: 'Hinário 5 CCB', geral: 'Hinos Cristãos' },
  parte: { intro: 'Introdução', estrofe: 'Estrofe', coro: 'Coro', ponte: 'Ponte', inter: 'Interlúdio', final: 'Final' },
  pessoa: { membro: 'Membro', congregado: 'Congregado', visitante: 'Visitante' },
  pedido: { pendente: 'Pendente', aprovado: 'Aprovado', recusado: 'Recusado' },
};
const TONS = ['Dó', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];
const GRAUS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'V7', 'I7'];

const texto = (v: Valor | undefined) => (v == null ? '' : String(v));
const nome = (grupo: string, v: Valor) => (v == null ? '' : NOMES[grupo][v] ?? String(v));
const simNao = (v: Valor) => (v ? 'Sim' : 'Não');
const hora = (v: Valor) => texto(v).slice(0, 5);
const numero = (v: Valor): CelulaXlsx => (v == null ? '' : Number(v));
const reais = (v: Valor): CelulaXlsx => (v == null ? '' : { reais: Number(v) });
const dataBr = (v: Valor) => texto(v).slice(0, 10).split('-').reverse().join('/');
// O Excel não tem datas antes de 1900: essas vão como texto.
const dia = (v: Valor): CelulaXlsx => (v == null ? '' : texto(v) >= '1900-03-01' ? { data: texto(v).slice(0, 10) } : dataBr(v));
// Momento gravado em UTC, no horário de Brasília.
const formato = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const momento = (v: Valor) => (v == null ? '' : formato.format(new Date(v)).replace(',', ''));
const consentimento = (l: Linha) => (l.consentimento_em && l.consentimento_forma ? `${nome('consentimento', l.consentimento_forma)} em ${dataBr(l.consentimento_em)}` : 'Sem registro');
const hino = (h: { hinario: Valor; numero: Valor }) => `${nome('hinario', h.hinario)} ${h.numero}`;
const cifra = (partes: Parte[] | null) => (partes ?? [])
  .map((p) => `${nome('parte', p.k)}${p.obs ? ` (${p.obs})` : ''}: ${(p.c ?? []).map((g) => GRAUS[g] ?? g).join(' ')}`.trim()).join('\n');

// Uma célula do Excel aceita até 32.767 caracteres: o que passa continua na linha de baixo, na mesma coluna.
const PEDACO = /[\s\S]{1,16000}/gu;
function dividir(linha: CelulaXlsx[]): CelulaXlsx[][] {
  if (!linha.some((c) => typeof c === 'string' && c.length > 32000)) return [linha];
  const partes = linha.map((c) => (typeof c === 'string' ? c.match(PEDACO) ?? [''] : [c]));
  return Array.from({ length: Math.max(...partes.map((p) => p.length)) }, (_, i) => partes.map((p) => p[i] ?? ''));
}

type Coluna<L> = [titulo: string, largura: number, valor: (l: L) => CelulaXlsx, comoTexto?: 'texto'];
function aba<L>(titulo: string, linhas: L[] | undefined, colunas: Coluna<L>[]): Aba {
  return {
    nome: titulo,
    titulos: colunas.map(([t]) => t),
    larguras: colunas.map(([, w]) => w),
    colunasTexto: colunas.flatMap(([, , , t], i) => (t ? [i] : [])),
    linhas: (linhas ?? []).flatMap((l) => dividir(colunas.map(([, , valor]) => valor(l)))),
  };
}
const campo = (k: string) => (l: Linha) => texto(l[k]);
const CARTAS: Coluna<Linha>[] = [
  ['Número', 12, (l) => `${l.ano}/${texto(l.numero).padStart(3, '0')}`, 'texto'], ['Tipo', 16, (l) => nome('carta', l.tipo)], ['Igreja de destino', 34, campo('destino')],
  ['Observação', 40, campo('observacao')], ['Emitida em', 12, (l) => dia(l.emitida_em)], ['Válida até', 12, (l) => dia(l.validade)], ['Emitida por', 28, campo('emitida_por')],
];

/** As abas da planilha. Parte sem nada cadastrado também aparece, só com os títulos. */
export function abasDaIgreja(d: DadosIgreja, geradoEm = new Date()): Aba[] {
  const i = d.igreja;
  const cadastro: [string, CelulaXlsx][] = [
    ['Nome', texto(i.nome)], ['CNPJ', texto(i.cnpj)], ['Matriz', i.matriz == null ? 'Esta igreja não tem matriz' : texto(i.matriz)], ['Ministério', texto(i.ministerio)],
    ['Setor', texto(i.setor)], ['Fundação', i.data_fundacao == null ? '' : dataBr(i.data_fundacao)], ['CEP', texto(i.cep)], ['Endereço', texto(i.endereco)],
    ['Bairro', texto(i.bairro)], ['Cidade', texto(i.cidade)], ['Saldo atual', reais(i.saldo_atual)],
    ['Termos aceitos', i.termos_aceitos_em == null ? '' : `Versão ${texto(i.termos_versao)}, em ${momento(i.termos_aceitos_em)}`],
    ['Planilha gerada em', momento(geradoEm.toISOString())],
  ];
  return [
    { nome: 'Igreja', titulos: ['Campo', 'Valor'], larguras: [22, 50], linhas: cadastro },
    // Mesmos títulos do modelo de importação, para a lista poder voltar ao sistema.
    aba('Membros', d.membros, [
      ['Nome', 34, campo('nome')], ['Celular', 18, campo('numero'), 'texto'], ['Nascimento', 14, (l) => dia(l.birth)], ['Departamento', 20, campo('departamento')],
      ['Novo convertido', 16, campo('novo_convertido')], ['Código', 12, campo('cod_membro'), 'texto'],
      ['Vínculo', 14, (l) => nomeVinculo(texto(l.vinculo))], ['Batismo', 14, (l) => dia(l.batismo ?? null)], ['Cargo', 16, (l) => nomeCargo(texto(l.cargo))], ['Consagração', 14, (l) => dia(l.consagrado_em ?? null)],
      ['Situação', 14, (l) => nomeSituacao(texto(l.situacao))], ['Situação desde', 15, (l) => dia(l.situacao_em ?? null)], ['Responsável', 28, campo('responsavel')],
      ['Consentimento', 32, consentimento], ['Cadastrado em', 17, (l) => momento(l.criado_em ?? null)], ['Celular no app', 18, campo('app_celular'), 'texto'], ['No app desde', 17, (l) => momento(l.app_desde)],
      ['Último acesso ao app', 20, (l) => momento(l.app_ultimo_acesso)],
    ]),
    aba('Usuários do sistema', d.usuarios, [
      ['Nome', 34, campo('nome')], ['Email', 34, campo('email')], ['Cargo', 18, campo('cargo')], ['Código', 12, campo('cod_membro'), 'texto'], ['Nascimento', 14, (l) => dia(l.birth)],
    ]),
    aba('Departamentos', d.departamentos, [
      ['Nome', 28, campo('nome')], ['Tipo', 10, (l) => nome('departamento', l.tipo)], ['Aniversário', 14, (l) => dia(l.birth)], ['Congresso', 14, (l) => dia(l.data_congresso)],
      ['Regente', 28, campo('regente')], ['Membros', 10, (l) => numero(l.membros)],
    ]),
    aba('Visitantes', d.visitantes, [
      ['Nome', 34, campo('nome')], ['Celular', 18, campo('celular'), 'texto'], ['Cristão', 10, campo('cristao')], ['Data da visita', 14, (l) => dia(l.data_visita)],
      ['Congregação', 28, campo('congregacao')], ['Ministério', 24, campo('ministerio')], ['Convidado por', 28, campo('convidado_por')],
      ['Etapa', 16, (l) => nome('etapa', l.etapa)], ['Virou membro em', 16, (l) => dia(l.membro_em)], ['Consentimento', 32, consentimento],
    ]),
    aba('Contatos com visitantes', d.visitante_contatos, [
      ['Data', 12, (l) => dia(l.data)], ['Visitante', 34, campo('visitante')], ['Tipo', 14, (l) => nome('contato', l.tipo)], ['Anotação', 50, campo('nota')], ['Registrado por', 28, campo('autor')],
    ]),
    aba('Financeiro', d.financas, [
      ['Data', 12, (l) => dia(l.data)], ['Tipo', 10, campo('tipo')], ['Categoria', 26, campo('categoria')], ['Descrição', 40, campo('descricao')],
      ['Contribuinte', 30, campo('contribuinte')], ['Valor', 16, (l) => reais(l.tipo === 'Saída' ? -Number(l.valor) : l.valor)],
    ]),
    aba('Orçamento', d.orcamento, [
      ['Ano', 8, (l) => numero(l.ano)], ['Tipo', 10, campo('tipo')], ['Categoria', 28, campo('categoria')], ['Previsto', 16, (l) => reais(l.valor)],
    ]),
    aba('Informes enviados', d.informes_enviados, [
      ['Ano', 8, (l) => numero(l.ano)], ['Membro', 34, campo('membro')], ['Total', 16, (l) => reais(l.total)], ['Enviado em', 17, (l) => momento(l.enviado_em)],
    ]),
    aba('Informes pedidos no app', d.informes_pedidos, [
      ['Ano', 8, (l) => numero(l.ano)], ['Membro', 34, campo('membro')], ['Pedido em', 17, (l) => momento(l.criado_em)],
    ]),
    aba('Cartas', d.cartas, [CARTAS[0], CARTAS[1], ['Membro', 34, campo('membro')], ...CARTAS.slice(2)]),
    aba('Eventos', d.eventos, [
      ['Nome', 34, campo('nome')], ['Início', 12, (l) => dia(l.data_inicio)], ['Hora', 8, (l) => hora(l.horario_inicio)], ['Fim', 12, (l) => dia(l.data_fim)], ['Hora do fim', 12, (l) => hora(l.horario_fim)],
      ['Local', 30, campo('local')], ['Para toda a rede', 16, (l) => simNao(l.is_global)],
    ]),
    aba('Avisos', d.avisos, [
      ['Criado em', 17, (l) => momento(l.data_criacao)], ['Título', 34, campo('titulo')], ['Texto', 70, campo('conteudo')], ['Para toda a rede', 16, (l) => simNao(l.is_global)],
    ]),
    aba('Escalas', d.escalas, [
      ['Data', 12, (l) => dia(l.data)], ['Hora', 8, (l) => hora(l.hora)], ['Culto', 28, campo('titulo')], ['Função', 16, campo('funcao')], ['Pessoa', 34, campo('membro')],
      ['Situação', 14, (l) => nome('escala', l.status)], ['Motivo da troca', 40, campo('motivo')],
    ]),
    aba('Visitas entre igrejas', d.visitas, [
      ['Data', 12, (l) => dia(l.data)], ['Hora', 8, (l) => hora(l.hora)], ['Sentido', 16, (l) => nome('sentido', l.sentido)], ['Outra igreja', 34, campo('outra')], ['Departamento', 20, campo('dep_nome')],
      ['Ocasião', 28, campo('ocasiao')], ['Líder', 28, campo('lider')], ['Transporte', 16, (l) => nome('transporte', l.transporte)], ['Saída', 28, campo('saida')],
      ['Situação', 22, (l) => nome('visita', l.status)], ['Data sugerida', 14, (l) => dia(l.sug_data)], ['Hora sugerida', 14, (l) => hora(l.sug_hora)], ['Recado', 40, campo('mensagem')],
      ['Quantos vão', 12, (l) => numero(l.vao)],
    ]),
    aba('Quem vai nas visitas', d.visita_participantes, [
      ['Data', 12, (l) => dia(l.data)], ['Igreja visitada', 34, campo('destino')], ['Ocasião', 28, campo('ocasiao')], ['Pessoa', 34, campo('membro')], ['Resposta', 14, (l) => nome('presenca', l.status)],
    ]),
    aba('Estoque', d.estoque, [
      ['Código', 12, campo('cod_produto'), 'texto'], ['Produto', 34, campo('nome_produto')], ['Categoria', 24, campo('categoria')], ['Quantidade', 12, (l) => numero(l.quantidade)],
      ['Validade', 12, (l) => dia(l.validade)], ['Preço unitário', 16, (l) => reais(l.preco_unitario)],
    ]),
    aba('Pedidos', d.pedidos, [
      ['Data', 12, (l) => dia(l.data_pedido)], ['Produto', 34, campo('nome_produto')], ['Categoria', 24, campo('categoria_produto')], ['Quantidade', 12, (l) => numero(l.quantidade)],
      ['Situação', 14, campo('status_pedido')], ['Entregue em', 12, (l) => dia(l.data_entrega)], ['Motivo da recusa', 40, campo('motivo_recusa')],
    ]),
    aba('Agenda do louvor', d.grupo_agenda, [
      ['Data', 12, (l) => dia(l.data)], ['Hora', 8, (l) => hora(l.hora)], ['Grupo', 20, campo('grupo')], ['Tipo', 14, (l) => nome('agenda', l.tipo)], ['Título', 30, campo('titulo')], ['Local', 28, campo('local')],
      ['Descrição', 40, campo('descricao')], ['Hinos', 50, (l) => [...(l.hinos ?? [])].sort((a, b) => a.ordem - b.ordem).map(hino).join(', ')],
    ]),
    aba('Presença no louvor', d.grupo_presencas, [
      ['Data', 12, (l) => dia(l.data)], ['Grupo', 20, campo('grupo')], ['Título', 30, campo('titulo')], ['Pessoa', 34, campo('membro')], ['Resposta', 14, (l) => nome('presenca', l.status)],
    ]),
    aba('Hinos do louvor', d.grupo_hinos, [
      ['Grupo', 20, campo('grupo')], ['Hino', 24, (l) => hino({ hinario: l.hinario, numero: l.numero })], ['Categoria', 14, campo('categoria')], ['Tom', 8, (l) => (l.tom == null ? '' : TONS[Number(l.tom)] ?? '')],
      ['BPM', 8, (l) => numero(l.bpm)], ['Compasso', 10, campo('compasso'), 'texto'], ['Anotação', 40, campo('nota')], ['Estrutura e cifra', 60, (l) => cifra(l.partes)],
    ]),
    aba('Pedidos de acesso ao app', d.app_pedidos, [
      ['Nome', 34, campo('nome')], ['Nascimento', 14, (l) => dia(l.nascimento)], ['Celular', 18, campo('celular'), 'texto'], ['Tipo', 14, (l) => nome('pessoa', l.tipo)],
      ['Situação', 14, (l) => nome('pedido', l.status)], ['Pedido em', 17, (l) => momento(l.criado_em)], ['Decidido em', 17, (l) => momento(l.decidido_em)],
    ]),
    aba('Registro de atividades', d.atividades, [
      ['Quando', 17, (l) => momento(l.criado_em)], ['Quem', 30, (l) => texto(l.usuario ?? 'Usuário removido')], ['O que fez', 40, campo('descricao')], ['Detalhe', 40, campo('detalhe')], ['Nº do registro', 14, (l) => numero(l.alvo_id)],
    ]),
  ];
}

/** Tudo sobre um membro. As abas do app só aparecem quando há algo da pessoa nele. */
export function abasDoMembro(d: DadosMembro, geradoEm = new Date()): Aba[] {
  const m = d.membro;
  const conta = d.app?.conta;
  const hinoDe = (l: Linha) => (l.numero == null ? '' : hino({ hinario: l.hinario, numero: l.numero }));
  const cadastro: [string, CelulaXlsx][] = [
    ['Igreja', texto(m.igreja)], ['Nome', texto(m.nome)], ['Código', texto(m.cod_membro)], ['Celular', texto(m.numero)], ['Nascimento', m.birth == null ? '' : dataBr(m.birth)],
    ['Novo convertido', texto(m.novo_convertido)], ['Departamento', texto(m.departamento)], ['Vínculo', nomeVinculo(texto(m.vinculo))], ['Batismo', m.batismo == null ? '' : dataBr(m.batismo)],
    ['Cargo', nomeCargo(texto(m.cargo))], ['Consagração', m.consagrado_em == null ? '' : dataBr(m.consagrado_em)],
    ['Situação', `${nomeSituacao(texto(m.situacao))}${m.situacao_em == null ? '' : ` desde ${dataBr(m.situacao_em)}`}`], ['Responsável', texto(m.responsavel)], ['Consentimento', consentimento(m)],
    ['Cadastrado em', momento(m.criado_em ?? null)], ['Usa o app', simNao(conta ? 1 : 0)],
    ...(conta ? [
      ['Celular no app', texto(conta.celular)], ['No app desde', momento(conta.criado_em)], ['Último acesso ao app', momento(conta.ultimo_acesso)], ['Termos do app aceitos em', momento(conta.termos_em)],
      ['Hinário preferido', nome('hinario', conta.hinario)], ['Notificações do app', simNao(conta.notificacoes)],
    ] as [string, CelulaXlsx][] : []),
    ...(d.app?.informes_pedidos.length ? [['Informes pedidos no app', d.app.informes_pedidos.join(', ')]] as [string, CelulaXlsx][] : []),
    ['Gerado em', momento(geradoEm.toISOString())],
  ];
  return [
    { nome: 'Cadastro', titulos: ['Campo', 'Valor'], larguras: [26, 50], linhas: cadastro, colunasTexto: [1] },
    aba('Contribuições', d.contribuicoes, [
      ['Data', 12, (l) => dia(l.data)], ['Categoria', 26, campo('categoria')], ['Valor', 14, (l) => reais(l.valor)], ['Descrição', 40, campo('descricao')],
    ]),
    aba('Visitantes convidados', d.visitantes_convidados, [['Nome', 36, campo('nome')], ['Data da visita', 16, (l) => dia(l.data_visita)]]),
    aba('Informes enviados', d.informes_enviados, [['Ano', 8, (l) => numero(l.ano)], ['Enviado em', 17, (l) => momento(l.enviado_em)], ['Total', 14, (l) => reais(l.total)]]),
    aba('Cartas', d.cartas, CARTAS),
    aba('Escalas', d.escalas, [
      ['Data', 12, (l) => dia(l.data)], ['Hora', 8, (l) => hora(l.hora)], ['Culto', 28, campo('titulo')], ['Função', 16, campo('funcao')], ['Situação', 14, (l) => nome('escala', l.status)], ['Motivo da troca', 40, campo('motivo')],
    ]),
    aba('Visitas a outras igrejas', d.visitas, [
      ['Data', 12, (l) => dia(l.data)], ['Igreja visitada', 34, campo('destino')], ['Ocasião', 28, campo('ocasiao')], ['Resposta', 14, (l) => nome('presenca', l.status)],
    ]),
    ...(d.app ? [
      aba('Presença no louvor', d.app.presencas, [['Data', 12, (l) => dia(l.data)], ['Título', 34, campo('titulo')], ['Resposta', 14, (l) => nome('presenca', l.status)]]),
      aba('Hinos favoritos', d.app.favoritos, [['Hino', 26, hinoDe]]),
      aba('Hinos vistos', d.app.recentes, [['Hino', 26, hinoDe], ['Visto em', 17, (l) => momento(l.visto_em)]]),
      aba('Playlists', d.app.playlists, [['Playlist', 30, campo('nome')], ['Descrição', 40, campo('descricao')], ['Hino', 26, hinoDe]]),
    ] : []),
  ];
}

/** Nome sem os caracteres que o Windows recusa em arquivos. */
export const nomeDeArquivo = (t: string, vazio: string) => t.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() || vazio;
export const arquivoDaIgreja = (igreja: string, hoje: string) => `Ceifeiro - ${nomeDeArquivo(igreja, 'igreja')} - ${hoje}.xlsx`;
