import type { Label, Trip } from '../store'

/** The shared name/date/label inputs of the create and edit trip forms. Read them with FormData. */
export default function TripFields({ labels, trip }: { labels: Label[]; trip: Omit<Trip, 'id'> }) {
  return (
    <>
      <label>Name <input name="name" defaultValue={trip.name} /></label>{' '}
      <label>Start <input name="startDate" type="date" defaultValue={trip.startDate} /></label>{' '}
      <label>End <input name="endDate" type="date" defaultValue={trip.endDate} /></label>
      <fieldset>
        <legend>Labels</legend>
        {labels.length === 0 && <span>No labels yet.</span>}
        {labels.map((l) => (
          <label key={l.id}>
            <input type="checkbox" name="labelIds" value={l.id} defaultChecked={trip.labelIds.includes(l.id)} />
            <span className="chip" style={{ background: l.color }}>{l.name}</span>
          </label>
        ))}
      </fieldset>
    </>
  )
}

export function readTripFields(form: HTMLFormElement): Omit<Trip, 'id'> {
  const f = new FormData(form)
  return {
    name: String(f.get('name')),
    startDate: String(f.get('startDate')),
    endDate: String(f.get('endDate')),
    labelIds: f.getAll('labelIds').map(String),
  }
}

export function fmtDay(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}
