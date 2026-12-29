import { addDays, itemEnd, type ItineraryItem, type Trip } from './store'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const compact = (s: string) => s.replace(/-|:/g, '')

// RFC 5545: lines longer than 75 octets are folded with CRLF + space
function fold(line: string): string {
  const out = []
  let rest = line
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 75
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 75) cut--
    out.push(rest.slice(0, cut))
    rest = ' ' + rest.slice(cut)
  }
  out.push(rest)
  return out.join('\r\n')
}

/** Times are written as floating local time, matching how the app stores them. */
export function toIcs(trip: Trip, items: ItineraryItem[], now = new Date()): string {
  const stamp = compact(now.toISOString().slice(0, 19)) + 'Z'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//trip-planner//EN', `X-WR-CALNAME:${esc(trip.name)}`]
  for (const item of items) {
    lines.push('BEGIN:VEVENT', `UID:${item.id}@trip-planner`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(item.title)}`)
    if (item.kind !== 'lodging' && item.startTime) {
      lines.push(`DTSTART:${compact(item.date)}T${compact(item.startTime)}00`)
      lines.push(`DTEND:${compact(item.date)}T${compact(item.endTime ?? item.startTime)}00`)
    } else {
      // all-day events end on the day after the last day
      const end = item.kind === 'lodging' ? itemEnd(item) : addDays(item.date, 1)
      lines.push(`DTSTART;VALUE=DATE:${compact(item.date)}`, `DTEND;VALUE=DATE:${compact(end)}`)
    }
    if (item.location) lines.push(`LOCATION:${esc(item.location)}`)
    const desc = [item.confirmation && `Confirmation: ${item.confirmation}`, item.notes].filter(Boolean).join('\n')
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`)
    if (item.link) lines.push(`URL:${item.link}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
