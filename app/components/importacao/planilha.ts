// Leitura e escrita de planilhas sem biblioteca externa.
// - .csv: separador ; , ou tab, aspas no padrão do Excel, UTF-8 ou Windows-1252 (Excel em português).
// - .xlsx: é um zip de XMLs. Abrimos o zip com DecompressionStream (nativo do navegador) e lemos a
//   primeira aba com DOMParser. Datas do Excel chegam como número de série e viram AAAA-MM-DD.
// - Escrita: .xlsx mínimo (zip sem compressão) para o modelo e para as linhas com problema.
// O .xls antigo (binário do Excel 97-2003) não é lido: pedimos para salvar como .xlsx.

export type Celula = string | number;
export type Planilha = { tabela: Celula[][]; base1904: boolean };

export class PlanilhaError extends Error {}

export const MAX_LINHAS = 2000;

/* ------------------------------------------------------------------ leitura */

export async function lerArquivo(arquivo: File): Promise<Planilha> {
  const nome = arquivo.name.toLowerCase();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK": .xlsx
  if (zip) return lerXlsx(bytes);
  if (nome.endsWith('.xls') || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    throw new PlanilhaError('Arquivos .xls antigos não são lidos. Abra no Excel e use "Salvar como" .xlsx ou .csv.');
  }
  if (nome.endsWith('.xlsx')) throw new PlanilhaError('Não conseguimos abrir esse arquivo. Confira se é uma planilha do Excel (.xlsx).');
  return { tabela: lerCsv(decodificar(bytes)), base1904: false };
}

function decodificar(bytes: Uint8Array): string {
  let texto: string;
  try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { texto = new TextDecoder('windows-1252').decode(bytes); }
  return texto.replace(/^﻿/, '');
}

export function lerCsv(texto: string): string[][] {
  const primeira = texto.slice(0, texto.search(/\r?\n|$/));
  const conta = (c: string) => primeira.split(c).length - 1;
  const sep = [';', ',', '\t'].reduce((a, b) => (conta(b) > conta(a) ? b : a), ';');
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += c;
  }
  if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

type Entrada = { metodo: number; tamanho: number; inicio: number };

function indiceZip(bytes: Uint8Array): Map<string, Entrada> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new PlanilhaError('Não conseguimos abrir esse arquivo. Confira se é uma planilha do Excel (.xlsx).');
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const nomes = new TextDecoder();
  const mapa = new Map<string, Entrada>();
  for (let n = 0; n < total && dv.getUint32(p, true) === 0x02014b50; n++) {
    const metodo = dv.getUint16(p + 10, true);
    const tamanho = dv.getUint32(p + 20, true);
    const tn = dv.getUint16(p + 28, true);
    const te = dv.getUint16(p + 30, true);
    const tc = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = nomes.decode(bytes.subarray(p + 46, p + 46 + tn));
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    mapa.set(nome.replace(/^\//, ''), { metodo, tamanho, inicio });
    p += 46 + tn + te + tc;
  }
  return mapa;
}

async function abrirEntrada(bytes: Uint8Array, e: Entrada): Promise<string> {
  const dados = bytes.slice(e.inicio, e.inicio + e.tamanho);
  if (e.metodo === 0) return new TextDecoder().decode(dados);
  if (e.metodo !== 8) throw new PlanilhaError('Formato de planilha não suportado.');
  const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(fluxo).text();
}

const xml = (texto: string) => new DOMParser().parseFromString(texto, 'application/xml');
const tags = (no: Document | Element, nome: string) => Array.from(no.getElementsByTagNameNS('*', nome));

function colunaDe(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, '').toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

async function lerXlsx(bytes: Uint8Array): Promise<Planilha> {
  const zip = indiceZip(bytes);
  const ler = async (nome: string) => { const e = zip.get(nome); return e ? abrirEntrada(bytes, e) : null; };

  // Primeira aba do livro (pela ordem do workbook.xml), com o caminho tirado dos relacionamentos.
  const livro = await ler('xl/workbook.xml');
  if (!livro) throw new PlanilhaError('Não conseguimos abrir esse arquivo. Confira se é uma planilha do Excel (.xlsx).');
  const docLivro = xml(livro);
  const data1904 = tags(docLivro, 'workbookPr').some((e) => ['1', 'true'].includes(e.getAttribute('date1904') ?? ''));
  let caminho = 'xl/worksheets/sheet1.xml';
  const aba = tags(docLivro, 'sheet')[0];
  const rid = aba && Array.from(aba.attributes).find((a) => a.localName === 'id')?.value;
  const rels = rid ? await ler('xl/_rels/workbook.xml.rels') : null;
  if (rels) {
    const alvo = tags(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
    if (alvo) caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, '')}`;
  }
  const folha = await ler(caminho);
  if (!folha) throw new PlanilhaError('A planilha não tem nenhuma aba com dados.');

  const comum = await ler('xl/sharedStrings.xml');
  const textos = comum ? tags(xml(comum), 'si').map(textoDe) : [];

  const linhas: Celula[][] = [];
  for (const row of tags(xml(folha), 'row')) {
    const r = Number(row.getAttribute('r')) || linhas.length + 1;
    const valores: Celula[] = [];
    let col = 0;
    for (const c of tags(row, 'c')) {
      const ref = c.getAttribute('r');
      if (ref) col = colunaDe(ref);
      const tipo = c.getAttribute('t');
      const v = tags(c, 'v')[0]?.textContent ?? '';
      let valor: Celula = '';
      if (tipo === 's') valor = textos[Number(v)] ?? '';
      else if (tipo === 'inlineStr') valor = tags(c, 'is')[0] ? textoDe(tags(c, 'is')[0]) : '';
      else if (tipo === 'b') valor = v === '1' ? 'sim' : 'não';
      else if (tipo === 'str' || tipo === 'e') valor = v;
      else if (v !== '') valor = Number(v);
      valores[col++] = valor;
    }
    linhas[r - 1] = Array.from(valores, (x) => x ?? '');
  }
  return { tabela: Array.from(linhas, (x) => x ?? []), base1904: data1904 };
}

// Texto de um <si>/<is>, juntando os trechos com formatação (<r><t>) e ignorando a fonética (<rPh>).
function textoDe(no: Element): string {
  return tags(no, 't').filter((t) => (t.parentElement?.localName ?? '') !== 'rPh').map((t) => t.textContent ?? '').join('');
}

// Série do Excel (dias desde 30/12/1899, ou 01/01/1904 no Excel antigo do Mac) para AAAA-MM-DD.
export function dataDaSerie(serie: number, base1904 = false): string | null {
  if (!Number.isFinite(serie) || serie < 1 || serie > 80000) return null;
  const base = base1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(base + Math.floor(serie) * 86400000).toISOString().slice(0, 10);
}

/* --------------------------------------------- colunas da planilha de membros */

export type LinhaMembro = {
  linha: number;
  nome: string;
  celular: string;
  nascimento: string;
  departamento: string;
  novo_convertido: string;
  codigo: string;
  vinculo: string;
  batismo: string;
  cargo: string;
  consagrado_em: string;
};

type Campo = Exclude<keyof LinhaMembro, 'linha'>;

export const COLUNAS: [Campo, string][] = [
  ['nome', 'Nome'], ['celular', 'Celular'], ['nascimento', 'Nascimento'],
  ['departamento', 'Departamento'], ['novo_convertido', 'Novo convertido'], ['codigo', 'Código'],
  ['vinculo', 'Vínculo'], ['batismo', 'Batismo'], ['cargo', 'Cargo'], ['consagrado_em', 'Consagração'],
];

const DATAS = new Set<Campo>(['nascimento', 'batismo', 'consagrado_em']);

const chave = (t: unknown) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const APELIDOS: Record<Campo, string[]> = {
  nome: ['nome', 'nome completo', 'membro', 'nome do membro'],
  celular: ['celular', 'telefone', 'whatsapp', 'fone', 'numero', 'contato', 'celular whatsapp', 'tel'],
  nascimento: ['nascimento', 'data de nascimento', 'data nascimento', 'dt nascimento', 'nasc', 'aniversario', 'data de aniversario'],
  departamento: ['departamento', 'ministerio', 'depto', 'grupo'],
  novo_convertido: ['novo convertido', 'convertido', 'novo'],
  vinculo: ['vinculo', 'tipo', 'tipo de membro', 'categoria'],
  batismo: ['batismo', 'data do batismo', 'data de batismo', 'dt batismo', 'batizado em'],
  cargo: ['cargo', 'cargo ministerial', 'cargo na igreja'],
  consagrado_em: ['consagracao', 'consagrado em', 'data da consagracao', 'data de consagracao', 'ordenacao'],
  codigo: ['codigo', 'cod', 'cod membro', 'codigo do membro', 'matricula'],
};

function campoDe(titulo: unknown): Campo | null {
  const k = chave(titulo);
  if (!k) return null;
  for (const [campo, nomes] of Object.entries(APELIDOS) as [Campo, string[]][]) if (nomes.includes(k)) return campo;
  return null;
}

function textoCelula(valor: Celula | undefined, campo: Campo, base1904: boolean): string {
  if (typeof valor === 'number') {
    if (DATAS.has(campo)) return dataDaSerie(valor, base1904) ?? String(valor);
    return Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
  }
  return String(valor ?? '').trim();
}

// Acha a linha de títulos (nas 10 primeiras) e transforma o resto em linhas de membro.
// Linhas totalmente em branco são puladas; o número da linha é o mesmo que aparece no Excel.
export function linhasDeMembros({ tabela, base1904 }: Planilha): LinhaMembro[] {
  const inicio = tabela.slice(0, 10).findIndex((l) => l.some((c) => campoDe(c) === 'nome'));
  if (inicio < 0) throw new PlanilhaError('Não achamos a coluna "Nome". Use os títulos do modelo na primeira linha.');
  const mapa = new Map<Campo, number>();
  tabela[inicio].forEach((c, i) => { const campo = campoDe(c); if (campo && !mapa.has(campo)) mapa.set(campo, i); });

  const saida: LinhaMembro[] = [];
  for (let i = inicio + 1; i < tabela.length; i++) {
    const l = tabela[i] ?? [];
    const item = { linha: i + 1 } as LinhaMembro;
    for (const [campo] of COLUNAS) item[campo] = mapa.has(campo) ? textoCelula(l[mapa.get(campo)!], campo, base1904) : '';
    if (COLUNAS.every(([campo]) => !item[campo])) continue;
    saida.push(item);
  }
  if (saida.length === 0) throw new PlanilhaError('A planilha não tem membros abaixo dos títulos.');
  if (saida.length > MAX_LINHAS) throw new PlanilhaError(`A planilha tem ${saida.length.toLocaleString('pt-BR')} membros. Envie até ${MAX_LINHAS.toLocaleString('pt-BR')} por vez.`);
  return saida;
}

/* ------------------------------------------------------------------ escrita */

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Zip sem compressão (método 0): suficiente para planilhas pequenas e aceito pelo Excel.
function zipar(arquivos: [string, string][]): Uint8Array {
  const enc = new TextEncoder();
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const [nome, conteudo] of arquivos) {
    const n = enc.encode(nome);
    const d = enc.encode(conteudo);
    const crc = crc32(d);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint16(10, hora, true); local.setUint16(12, dia, true);
    local.setUint32(14, crc, true); local.setUint32(18, d.length, true); local.setUint32(22, d.length, true);
    local.setUint16(26, n.length, true); local.setUint16(28, 0, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true); cd.setUint16(12, hora, true); cd.setUint16(14, dia, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, d.length, true); cd.setUint32(24, d.length, true);
    cd.setUint16(28, n.length, true); cd.setUint32(42, pos, true);
    partes.push(new Uint8Array(local.buffer), n, d);
    central.push(new Uint8Array(cd.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tamanhoCentral = central.reduce((s, b) => s + b.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true); fim.setUint32(16, pos, true);
  const todos = [...partes, ...central, new Uint8Array(fim.buffer)];
  const saida = new Uint8Array(todos.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of todos) { saida.set(b, o); o += b.length; }
  return saida;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // Caracteres de controle não são aceitos no XML do Excel.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const letra = (i: number): string => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

// Em cada aba a primeira linha é de títulos (negrito, congelada); larguras em caracteres.
// colunasTexto: colunas formatadas como texto, para o Excel não mexer em celular e datas digitados.
// Célula de planilha: texto, número (soma no Excel), valor em reais ou data (AAAA-MM-DD).
export type CelulaXlsx = string | number | { reais: number } | { data: string };
export type Aba = { nome: string; titulos: string[]; linhas: CelulaXlsx[][]; larguras: number[]; colunasTexto?: number[] };

// Estilos: 0 normal, 1 negrito (cabeçalho), 2 texto (@), 3 reais (#.##0,00), 4 data (dd/mm/aaaa).
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
  + `<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]&quot;-R$&quot; #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>`
  + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>`
  + `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>`
  + `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>`
  + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
  + `<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`
  + `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>`
  + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

// Data AAAA-MM-DD → número de série do Excel (dias desde 30/12/1899).
const serie = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000); };

function celulaXml(v: CelulaXlsx, ref: string, texto: boolean) {
  if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
  if (v && typeof v === 'object' && 'reais' in v) return `<c r="${ref}" s="3"><v>${v.reais}</v></c>`;
  if (v && typeof v === 'object' && 'data' in v && /^\d{4}-\d{2}-\d{2}$/.test(v.data)) return `<c r="${ref}" s="4"><v>${serie(v.data)}</v></c>`;
  const t = typeof v === 'string' ? v : '';
  return `<c r="${ref}" t="inlineStr"${texto ? ' s="2"' : ''}><is><t xml:space="preserve">${esc(t)}</t></is></c>`;
}

function folhaXml({ titulos, linhas, larguras, colunasTexto = [] }: Aba) {
  const cab = `<row r="1">${titulos.map((t, i) => `<c r="${letra(i)}1" t="inlineStr" s="1"><is><t xml:space="preserve">${esc(t)}</t></is></c>`).join('')}</row>`;
  const corpo = linhas.map((l, n) => `<row r="${n + 2}">${l.map((v, i) => celulaXml(v ?? '', `${letra(i)}${n + 2}`, colunasTexto.includes(i))).join('')}</row>`).join('');
  const cols = larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${colunasTexto.includes(i) ? ' style="2"' : ''}/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="${NS}" xmlns:r="${NS_R}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${cols}</cols><sheetData>${cab}${corpo}</sheetData></worksheet>`;
}

// Planilha .xlsx com uma ou mais abas (nomes de aba: até 31 caracteres, sem : \ / ? * [ ]).
export function gerarPlanilha(abas: Aba[]): Blob {
  const nomes = abas.map((a) => a.nome.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31));
  const bytes = zipar([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS_P}"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="${NS_R}"><sheets>${nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS_P}">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${NS_R}/styles" Target="styles.xml"/></Relationships>`],
    ...abas.map((a, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, folhaXml(a)]),
    ['xl/styles.xml', ESTILOS],
  ]);
  return new Blob([bytes as BlobPart], { type: `${CT}.sheet` });
}

export function gerarXlsx(aba: string, titulos: string[], linhas: string[][], larguras: number[], colunasTexto: number[] = []): Blob {
  return gerarPlanilha([{ nome: aba, titulos, linhas, larguras, colunasTexto }]);
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LARGURAS = [34, 18, 14, 20, 16, 12, 14, 14, 16, 14];
const TEXTO = [1, 2, 5, 7, 9]; // celular, código e datas como texto

export function baixarModelo() {
  baixar(gerarXlsx('Membros', COLUNAS.map(([, t]) => t), [], LARGURAS, TEXTO), 'modelo-membros-ceifeiro.xlsx');
}

const dataBr = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d);

// Linhas que ficaram de fora, com o motivo na última coluna. Pode ser corrigida e importada de novo.
export function baixarProblemas(linhas: (LinhaMembro & { motivo: string })[]) {
  const corpo = linhas.map((l) => [...COLUNAS.map(([c]) => (DATAS.has(c) ? dataBr(l[c]) : l[c])), l.motivo]);
  baixar(gerarXlsx('Com problema', [...COLUNAS.map(([, t]) => t), 'Problema'], corpo, [...LARGURAS, 40], TEXTO), 'membros-com-problema.xlsx');
}
