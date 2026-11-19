function parts(timestamp: number) {
  const fields = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp))
  const field = (name: string) => fields.find((entry) => entry.type === name)?.value ?? ''
  return {
    year: field('year'),
    month: field('month'),
    day: field('day'),
    hour: field('hour'),
    minute: field('minute'),
  }
}

export function formatUConnInput(iso: string): string {
  const timestamp = Date.parse(iso)
  if (!Number.isFinite(timestamp)) return ''
  const value = parts(timestamp)
  return `${value.year}-${value.month}-${value.day}T${value.hour}:${value.minute}`
}

export function parseUConnInput(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return ''
  const nominal = Date.parse(`${value}:00Z`)
  if (!Number.isFinite(nominal) || new Date(nominal).toISOString().slice(0, 16) !== value) return ''
  let candidate = nominal
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = formatUConnInput(new Date(candidate).toISOString())
    if (local === value) return new Date(candidate).toISOString()
    candidate += nominal - Date.parse(`${local}:00Z`)
  }
  // Nonexistent wall times during the spring DST transition are not accepted.
  return ''
}
