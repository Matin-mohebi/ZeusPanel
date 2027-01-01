export function toCsv(rows: Array<Array<string | number>>): string {
  const cell = (v: string | number) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** Minimal RFC-4180-ish CSV parser (quotes, commas, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some(c => c.trim() !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some(c => c.trim() !== '')) rows.push(row)
  return rows
}

export interface ProductImportRow { name: string; sku: string; category: string; price: number; stock: number; status: string }

/** Validates a products CSV (header: name,sku,category,price,stock,status). */
export function parseProductCsv(text: string): { rows: ProductImportRow[]; errors: string[] } {
  const table = parseCsv(text)
  const errors: string[] = []; const rows: ProductImportRow[] = []
  if (!table.length) return { rows, errors: ['Empty CSV file'] }
  const header = table[0].map(h => h.trim().toLowerCase())
  const idx = (name: string) => header.indexOf(name)
  for (const required of ['name', 'sku', 'category', 'price']) {
    if (idx(required) === -1) errors.push(`Missing column: ${required}`)
  }
  if (errors.length) return { rows, errors }
  table.slice(1).forEach((cells, i) => {
    const get = (name: string) => (cells[idx(name)] || '').trim()
    const price = Number(get('price')); const stock = idx('stock') === -1 ? 0 : Number(get('stock') || 0)
    const status = (idx('status') === -1 ? 'active' : get('status').toLowerCase() || 'active')
    if (get('name').length < 2) { errors.push(`Row ${i + 2}: name is too short`); return }
    if (get('sku').length < 2) { errors.push(`Row ${i + 2}: sku is too short`); return }
    if (!get('category')) { errors.push(`Row ${i + 2}: category is required`); return }
    if (!(price >= 0)) { errors.push(`Row ${i + 2}: invalid price`); return }
    if (!Number.isInteger(stock) || stock < 0) { errors.push(`Row ${i + 2}: invalid stock`); return }
    if (!['active', 'draft', 'archived'].includes(status)) { errors.push(`Row ${i + 2}: invalid status`); return }
    rows.push({ name: get('name'), sku: get('sku'), category: get('category'), price, stock, status })
  })
  return { rows, errors }
}
