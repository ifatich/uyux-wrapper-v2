// Each response can contain several poll choices. Count each choice once per respondent.
export function summarizePersonality(section) {
  const totals = new Map()
  const items = section?.items || []
  let respondents = 0
  for (const item of items) {
    const choices = String(item.text || '').split(/,\s*(?=The\s)/i)
    const seen = new Set()
    for (const choice of choices) {
      const match = choice.trim().match(/^(The\s+[^–—]+?)\s*[–—]\s*(.+?)[.,]?$/i)
      if (!match) continue
      const label = match[1].trim()
      const key = label.toLocaleLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const entry = totals.get(key) || { label, description: match[2].replace(/[.,]+$/, '').trim(), count: 0 }
      entry.count++
      totals.set(key, entry)
    }
    if (seen.size) respondents++
  }
  const traits = [...totals.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, 3)
  return { respondents, traits }
}

export function personalityDescription(name, traits) {
  if (!traits.length) return ''
  const details = traits.map(trait => trait.description.replace(/^[A-Z]/, letter => letter.toLowerCase()))
  const joined = details.length === 1 ? details[0] : `${details.slice(0, -1).join(', ')} dan ${details.at(-1)}`
  return `Menurut rekan kerja, ${name} ${joined}.`
}
