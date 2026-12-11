import { TABLES, COLUMNS, parseDelimited, matrixToObjects, normalizeRow, findDuplicate } from './importer-core.js'

const DB_LABELS = { mercado: 'Mercado', cbf: 'CBF Sele\u00e7\u00f5es', fpf: 'FPF Sele\u00e7\u00f5es', 'ligas-portugal': 'Liga Portugal', 'ligas-brasil': 'Brasileir\u00e3o' }
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

export function renderImportPage({ supabase, showToast, goHome, defaultDb }) {
  let rows = [] // {data, errors, warnings, dup, action:'add'|'skip'|'update'}
  let existing = []
  let ignored = []
  const root = document.getElementById('app')
  root.innerHTML = `
  <div class="app-layout">
    <div class="topbar">
      <div class="topbar-left"><span class="topbar-title">Importar jogadores</span></div>
      <div class="topbar-right"><button class="btn-icon" id="imp-back" title="Voltar">&#8592;</button></div>
    </div>
    <div class="imp-wrap">
      <div class="imp-card">
        <label class="imp-label">Base de dados de destino</label>
        <select id="imp-db" class="filter-select">${Object.keys(TABLES).map(k => `<option value="${k}" ${k === defaultDb ? 'selected' : ''}>${DB_LABELS[k]}</option>`).join('')}</select>
        <label class="imp-label">1. Cola os dados (do Excel/Sheets) ou escolhe um ficheiro</label>
        <textarea id="imp-text" class="imp-text" placeholder="Nome&#9;Posi\u00e7\u00e3o&#9;Clube&#9;Ano&#9;N\u00edvel&#10;Jo\u00e3o Silva&#9;Extremo Dir.&#9;Benfica&#9;2005&#9;B+"></textarea>
        <div class="imp-row">
          <input type="file" id="imp-file" accept=".csv,.tsv,.txt,.xlsx,.xls" />
          <button class="btn-add" id="imp-analyze"><span>Analisar</span></button>
          <a href="#" id="imp-template">Descarregar modelo CSV</a>
        </div>
        <p class="imp-hint">A primeira linha tem os cabe\u00e7alhos. Reconhecidos: ${COLUMNS.join(', ')}. Posi\u00e7\u00f5es e n\u00edveis s\u00e3o normalizados (ex.: "ed" = Extremo Dir.).</p>
      </div>
      <div id="imp-result"></div>
    </div>
  </div>
  <div class="toast" id="toast"></div>`

  const $ = id => document.getElementById(id)
  $('imp-back').onclick = goHome
  $('imp-template').onclick = e => {
    e.preventDefault()
    const csv = '\ufeff' + ['nome','posicao','clube','ano','nivel','representante','referenciador','instagram','link','notas'].join(';') + '\nJo\u00e3o Silva;Extremo Dir.;Benfica;2005;B+;Agente X;Chris Haleck;joaosilva;https://...;\n'
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'modelo_importacao.csv'; a.click()
  }
  $('imp-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return
    if (/\.xlsx?$/i.test(f.name)) {
      const XLSX = await import('xlsx')
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' })
      const ws = wb.Sheets[wb.SheetNames[0]]
      const m = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' })
      $('imp-text').value = m.map(r => r.join('\t')).join('\n')
    } else {
      $('imp-text').value = await f.text()
    }
    analyze()
  }
  $('imp-analyze').onclick = analyze
  $('imp-db').onchange = () => { if (rows.length) analyze() }

  async function analyze() {
    const text = $('imp-text').value.trim()
    if (!text) { showToast('Cola dados ou escolhe um ficheiro', 'error'); return }
    const table = TABLES[$('imp-db').value]
    const { data: ex } = await supabase.from(table).select('id,nome,ano,clube')
    existing = ex || []
    const { objects, ignored: ign } = matrixToObjects(parseDelimited(text))
    ignored = ign
    const seen = []
    rows = objects.map(o => {
      const r = normalizeRow(o)
      r.dup = findDuplicate(r.data, existing) || findDuplicate(r.data, seen)
      if (!r.errors.length) seen.push(r.data)
      r.action = r.errors.length ? 'skip' : (r.dup ? 'ask' : 'add')
      return r
    })
    draw()
  }

  function draw() {
    const nAdd = rows.filter(r => r.action === 'add').length
    const nUpd = rows.filter(r => r.action === 'update').length
    const nDup = rows.filter(r => r.action === 'ask').length
    const nErr = rows.filter(r => r.errors.length).length
    $('imp-result').innerHTML = `
    <div class="imp-card">
      <div class="imp-summary"><b>${rows.length}</b> linhas \u00b7 <span class="ok">${nAdd} novas</span> \u00b7 <span class="warn">${nDup} duplicados por decidir</span> \u00b7 <span class="ok">${nUpd} a atualizar</span> \u00b7 <span class="err">${nErr} com erro</span></div>
      ${ignored.length ? `<p class="imp-hint">Colunas ignoradas (n\u00e3o reconhecidas): ${esc(ignored.join(', '))}</p>` : ''}
      <div class="imp-tablewrap"><table class="imp-table"><thead><tr><th>#</th><th>Nome</th><th>Clube</th><th>Ano</th><th>Posi\u00e7\u00e3o</th><th>Estado</th><th>A\u00e7\u00e3o</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="${r.errors.length ? 'row-err' : r.action === 'ask' ? 'row-dup' : ''}">
        <td>${i + 1}</td><td>${esc(r.data.nome)}</td><td>${esc(r.data.clube)}</td><td>${esc(r.data.ano)}</td><td>${esc(r.data.posicao)}</td>
        <td>${r.errors.length ? '<span class="err">' + esc(r.errors.join('; ')) + '</span>' : r.dup ? '<span class="warn">J\u00e1 existe: ' + esc(r.dup.nome) + (r.dup.clube ? ' (' + esc(r.dup.clube) + ')' : '') + '</span>' : 'Novo'}${r.warnings.length ? '<br><small>' + esc(r.warnings.join('; ')) + '</small>' : ''}</td>
        <td>${r.errors.length ? '-' : r.dup ? `<select data-i="${i}" class="imp-act"><option value="ask" ${r.action === 'ask' ? 'selected' : ''}>Decidir\u2026</option><option value="skip" ${r.action === 'skip' ? 'selected' : ''}>Ignorar</option><option value="update" ${r.action === 'update' ? 'selected' : ''}>Atualizar existente</option><option value="add" ${r.action === 'add' ? 'selected' : ''}>Adicionar na mesma</option></select>` : `<select data-i="${i}" class="imp-act"><option value="add" ${r.action === 'add' ? 'selected' : ''}>Adicionar</option><option value="skip" ${r.action === 'skip' ? 'selected' : ''}>Ignorar</option></select>`}</td>
      </tr>`).join('')}
      </tbody></table></div>
      <div class="imp-row">
        ${nDup ? '<button class="btn-icon imp-bulk" data-a="skip" style="width:auto;padding:0 12px">Ignorar todos os duplicados</button><button class="btn-icon imp-bulk" data-a="update" style="width:auto;padding:0 12px">Atualizar todos os duplicados</button>' : ''}
        <button class="btn-add" id="imp-go" ${nDup ? 'disabled' : ''}><span>Importar ${nAdd + nUpd} jogadores</span></button>
      </div>
      ${nDup ? '<p class="imp-hint">Decide cada duplicado para poder importar.</p>' : ''}
    </div>`
    document.querySelectorAll('.imp-act').forEach(s => s.onchange = () => { rows[+s.dataset.i].action = s.value; draw() })
    document.querySelectorAll('.imp-bulk').forEach(b => b.onclick = () => { rows.forEach(r => { if (r.action === 'ask') r.action = b.dataset.a }); draw() })
    const go = $('imp-go'); if (go) go.onclick = run
  }

  async function run() {
    const table = TABLES[$('imp-db').value]
    const go = $('imp-go'); go.disabled = true; go.textContent = 'A importar...'
    const clean = d => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v != null))
    const toAdd = rows.filter(r => r.action === 'add').map(r => clean(r.data))
    let added = 0, updated = 0, failed = 0
    for (let i = 0; i < toAdd.length; i += 100) {
      const { error } = await supabase.from(table).insert(toAdd.slice(i, i + 100))
      if (error) { failed += toAdd.slice(i, i + 100).length; showToast('Erro: ' + error.message, 'error') } else added += toAdd.slice(i, i + 100).length
    }
    for (const r of rows.filter(r => r.action === 'update')) {
      const d = clean(r.data); delete d.data_insercao
      const { error } = await supabase.from(table).update(d).eq('id', r.dup.id)
      if (error) failed++; else updated++
    }
    showToast(`${added} adicionados, ${updated} atualizados${failed ? ', ' + failed + ' falharam' : ''}`, failed ? 'error' : 'success')
    $('imp-result').innerHTML = `<div class="imp-card"><b>Conclu\u00eddo:</b> ${added} adicionados, ${updated} atualizados${failed ? ', ' + failed + ' falharam' : ''}.<div class="imp-row"><button class="btn-add" id="imp-done"><span>Voltar \u00e0 base de dados</span></button></div></div>`
    $('imp-done').onclick = goHome
  }
}
