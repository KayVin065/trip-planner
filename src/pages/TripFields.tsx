import type { Label, TripValues } from '../store'

/** The shared inputs of the create and edit trip forms. Read them with readTripFields. */
export default function TripFields({ labels, trip }: { labels: Label[]; trip: TripValues }) {
  return (
    <>
      <label>Name <input name="name" defaultValue={trip.name} /></label>{' '}
      <label>Start <input name="startDate" type="date" defaultValue={trip.startDate} /></label>{' '}
      <label>End <input name="endDate" type="date" defaultValue={trip.endDate} /></label>
      <br />
      <label>Preferred group budget $ <input name="preferredBudget" type="number" min="0" step="0.01" defaultValue={trip.preferredBudget ?? ''} /></label>{' '}
      <label>Maximum $ <input name="maxBudget" type="number" min="0" step="0.01" defaultValue={trip.maxBudget ?? ''} /></label>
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

/** Empty number input means "not set". */
export const numOrNull = (v: FormDataEntryValue | null) => (v == null || v === '' ? null : Number(v))

export function readTripFields(form: HTMLFormElement): TripValues {
  const f = new FormData(form)
  return {
    name: String(f.get('name')),
    startDate: String(f.get('startDate')),
    endDate: String(f.get('endDate')),
    labelIds: f.getAll('labelIds').map(String),
    preferredBudget: numOrNull(f.get('preferredBudget')),
    maxBudget: numOrNull(f.get('maxBudget')),
  }
}

export function fmtDay(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}
