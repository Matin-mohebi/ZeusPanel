export interface PaletteItem { id: string; title: string; subtitle?: string; path: string; keywords?: string; action?: () => void }

/** Case-insensitive subsequence match so "usr" finds "Users" and Persian
 *  substrings match directly. Returns a score (higher is better) or -1. */
export function scoreMatch(query: string, text: string): number {
  const q = query.trim().toLowerCase(); const t = text.toLowerCase()
  if (!q) return 0
  const idx = t.indexOf(q)
  if (idx === 0) return 100
  if (idx > 0) return 80 - Math.min(idx, 20)
  let pos = 0; let score = 40
  for (const ch of q) {
    const found = t.indexOf(ch, pos)
    if (found === -1) return -1
    if (found === pos) score += 2
    pos = found + 1
  }
  return score
}

export function filterPaletteItems<T extends PaletteItem>(items: T[], query: string, limit = 9): T[] {
  if (!query.trim()) return items.slice(0, limit)
  return items
    .map(item => ({ item, score: Math.max(scoreMatch(query, item.title), scoreMatch(query, item.keywords || ''), scoreMatch(query, item.subtitle || '')) }))
    .filter(entry => entry.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(entry => entry.item)
}
