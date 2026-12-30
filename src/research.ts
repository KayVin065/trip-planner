// Shapes of the parts of the NPS and RIDB responses the Research page uses.

export type NpsPark = {
  parkCode: string
  fullName: string
  states: string
  designation: string
  url: string
  operatingHours: { name: string; description: string; standardHours: Record<string, string> }[]
}

export type NpsAlert = { id: string; parkCode: string; title: string; category: string; url: string }

export type RidbFacility = {
  FacilityID: string
  FacilityName: string
  FacilityTypeDescription: string
  Reservable: boolean
  FacilityLatitude: number
  FacilityLongitude: number
}

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

/** "All day" style hours collapse to one line; otherwise one entry per day that differs. */
export function hoursSummary(standardHours: Record<string, string>): string {
  const values = days.map((d) => standardHours[d] ?? 'Closed')
  if (values.every((v) => v === values[0])) return `Every day: ${values[0]}`
  return days.map((d, i) => `${d.slice(0, 3)} ${values[i]}`).join(', ')
}

export const campgroundUrl = (f: RidbFacility) => `https://www.recreation.gov/camping/campgrounds/${f.FacilityID}`
