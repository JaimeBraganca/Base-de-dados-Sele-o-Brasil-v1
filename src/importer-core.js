// Nucleo partilhado de validacao/normalizacao de jogadores.
// Usado pelo ecra /importar, pelo formulario e (copiado) pela edge function import-players.
export const TABLES = {
  mercado: 'players_mercado',
  cbf: 'players',
  fpf: 'players_portugal',
  'ligas-portugal': 'players_ligas_portugal',
  'ligas-brasil': 'players_ligas_brasil',
}
export const COLUMNS = ['nome','posicao','clube','ano','nivel','nacionalidade','representante','referenciador','recrutador','telefone','instagram','instagram_link','link','video','foto','notas','altura','contrato_ate','salario','valor_transferencia','valor_emprestimo','mercado_alvo','data_insercao']
export const POSICOES = ['Guarda-Redes','Defesa Central','Lateral Dir.','Lateral Esq.','M\u00e9dio Defensivo','M\u00e9dio-Centro','M\u00e9dio Ofensivo','Extremo Dir.','Extremo Esq.','Ponta de Lan\u00e7a']
export const NIVEIS = ['A+','A','A/B','B+','B','B-','B/C']

const strip = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const normKey = strip

const HEADER_ALIASES = {
  nome: ['nome','name','jogador','player','atleta'],
  posicao: ['posicao','position','pos'],
  clube: ['clube','club','equipa','team'],
  ano: ['ano','ano nascimento','nascimento','year','idade','birth year','ano de nascimento'],
  nivel: ['nivel','level','rating','classificacao'],
  nacionalidade: ['nacionalidade','nationality','pais'],
  representante: ['representante','agente','agent','empresario'],
  referenciador: ['referenciador','referenciado por','referenciado','scout'],
  recrutador: ['recrutador'],
  telefone: ['telefone','telemovel','phone','contacto'],
  instagram: ['instagram','ig','insta'],
  instagram_link: ['instagram link','link instagram'],
  link: ['link','url','perfil','transfermarkt','soccerwiki'],
  video: ['video','videos'],
  foto: ['foto','photo','imagem','image'],
  notas: ['notas','observacoes','obs','notes','comentarios'],
  altura: ['altura','height'],
  contrato_ate: ['contrato ate','contrato','contract until','fim contrato'],
  salario: ['salario','salary'],
  valor_transferencia: ['valor transferencia','transferencia','valor transfer','transfer fee'],
  valor_emprestimo: ['valor emprestimo','emprestimo','loan'],
  mercado_alvo: ['mercado alvo','mercado','target market'],
  data_insercao: ['data insercao','data','data de insercao','inserido em'],
}
const ALIAS_MAP = {}
for (const [col, list] of Object.entries(HEADER_ALIASES)) list.forEach(a => { ALIAS_MAP[strip(a)] = col })

// Mapeia um cabecalho livre para uma coluna conhecida (ou null).
export function mapHeader(h) { return ALIAS_MAP[strip(h)] || null }

const POS_ALIASES = {
  'gr': 'Guarda-Redes', 'guarda redes': 'Guarda-Redes', 'goalkeeper': 'Guarda-Redes', 'gk': 'Guarda-Redes',
  'dc': 'Defesa Central', 'defesa central': 'Defesa Central', 'central': 'Defesa Central', 'cb': 'Defesa Central',
  'ld': 'Lateral Dir.', 'lateral dir': 'Lateral Dir.', 'lateral direito': 'Lateral Dir.', 'rb': 'Lateral Dir.',
  'le': 'Lateral Esq.', 'lateral esq': 'Lateral Esq.', 'lateral esquerdo': 'Lateral Esq.', 'lb': 'Lateral Esq.',
  'md': 'M\u00e9dio Defensivo', 'medio defensivo': 'M\u00e9dio Defensivo', 'cdm': 'M\u00e9dio Defensivo',
  'mc': 'M\u00e9dio-Centro', 'medio centro': 'M\u00e9dio-Centro', 'medio': 'M\u00e9dio-Centro', 'cm': 'M\u00e9dio-Centro',
  'mo': 'M\u00e9dio Ofensivo', 'medio ofensivo': 'M\u00e9dio Ofensivo', 'cam': 'M\u00e9dio Ofensivo',
  'ed': 'Extremo Dir.', 'extremo dir': 'Extremo Dir.', 'extremo direito': 'Extremo Dir.', 'rw': 'Extremo Dir.',
  'ee': 'Extremo Esq.', 'extremo esq': 'Extremo Esq.', 'extremo esquerdo': 'Extremo Esq.', 'lw': 'Extremo Esq.',
  'pl': 'Ponta de Lan\u00e7a', 'ponta de lanca': 'Ponta de Lan\u00e7a', 'avancado': 'Ponta de Lan\u00e7a', 'st': 'Ponta de Lan\u00e7a', 'cf': 'Ponta de Lan\u00e7a',
}
POSICOES.forEach(p => { POS_ALIASES[strip(p)] = p })
const NIVEL_MAP = {}
NIVEIS.forEach(n => { NIVEL_MAP[n.toLowerCase().replace(/\s+/g, '')] = n })

export function normPosicao(v) { return POS_ALIASES[strip(v)] || null }
export function normNivel(v) {
  const k = String(v).toLowerCase().replace(/\s+/g, '')
  return NIVEL_MAP[k] || null
}

// Valida e normaliza uma linha. Devolve { data, errors, warnings }.
// Erros bloqueiam a linha; avisos deixam passar.
export function normalizeRow(raw) {
  const data = {}, errors = [], warnings = []
  for (const col of COLUMNS) {
    let v = raw[col]
    if (v === undefined || v === null) continue
    v = String(v).trim()
    if (v === '' || v === '-') continue
    data[col] = v
  }
  if (!data.nome) errors.push('Nome em falta')
  if (data.posicao) {
    const p = normPosicao(data.posicao)
    if (p) data.posicao = p
    else { warnings.push('Posicao desconhecida: ' + data.posicao); delete data.posicao }
  }
  if (data.nivel) {
    const n = normNivel(data.nivel)
    if (n) data.nivel = n
    else { warnings.push('Nivel desconhecido: ' + data.nivel); delete data.nivel }
  }
  if (data.ano) {
    let y = parseInt(String(data.ano).replace(/\D/g, '').slice(0, 4), 10)
    const cur = new Date().getFullYear()
    if (y >= 1 && y < 100) y += y > (cur % 100) ? 1900 : 2000
    if (y >= 1970 && y <= cur) data.ano = y
    else { warnings.push('Ano invalido: ' + data.ano); delete data.ano }
  }
  if (data.instagram) {
    const ig = data.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '')
    data.instagram = ig
    if (!data.instagram_link) data.instagram_link = 'https://www.instagram.com/' + ig + '/'
  }
  for (const k of ['link', 'video', 'foto']) {
    if (data[k] && !/^(https?:\/\/|data:)/i.test(data[k])) { warnings.push(k + ' sem http(s): ignorado'); delete data[k] }
  }
  if (!data.data_insercao) data.data_insercao = new Date().toISOString().split('T')[0]
  return { data, errors, warnings }
}

// Chave de duplicado: nome + ano (ano opcional se nao existir de um dos lados).
export function dupKey(nome) { return strip(nome) }
export function findDuplicate(row, existing) {
  const k = dupKey(row.nome)
  if (!k) return null
  return existing.find(p => dupKey(p.nome) === k && (!row.ano || !p.ano || Number(p.ano) === Number(row.ano))) || null
}

// Parser de CSV/TSV (separador detectado) para texto colado ou ficheiros .csv
export function parseDelimited(text) {
  text = text.replace(/^\ufeff/, '')
  const first = text.split(/\r?\n/)[0] || ''
  const sep = [['\t', first.split('\t').length], [';', first.split(';').length], [',', first.split(',').length]].sort((a, b) => b[1] - a[1])[0][0]
  const rows = []; let cur = [], f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === sep) { cur.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; cur.push(f); f = ''; if (cur.some(x => x.trim() !== '')) rows.push(cur); cur = [] }
    else f += c
  }
  cur.push(f); if (cur.some(x => x.trim() !== '')) rows.push(cur)
  return rows
}

// Converte matriz (1a linha = cabecalhos) em objetos com colunas conhecidas.
export function matrixToObjects(matrix) {
  if (!matrix.length) return { objects: [], ignored: [] }
  const map = matrix[0].map(mapHeader)
  const ignored = matrix[0].filter((h, i) => !map[i] && String(h).trim())
  const objects = matrix.slice(1).map(r => { const o = {}; map.forEach((c, i) => { if (c && r[i] != null) o[c] = r[i] }); return o })
  return { objects, ignored }
}
