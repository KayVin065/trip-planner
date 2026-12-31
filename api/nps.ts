import { proxy } from './_proxy.js'

type Hours = { name: string; standardHours: unknown; exceptions: unknown }
type Park = { parkCode: string; fullName: string; states: string; designation: string; url: string; description: string; operatingHours: Hours[] }

// National Park Service API: https://www.nps.gov/subjects/developer/api-documentation.htm
export default proxy({
  base: 'https://developer.nps.gov/api/v1',
  paths: ['parks', 'alerts', 'campgrounds'],
  params: ['q', 'parkCode', 'stateCode', 'limit', 'start', 'sort'],
  headers: { 'X-Api-Key': process.env.NPS_API_KEY ?? '' },
  slim: {
    // the site loads the whole catalog once, so drop images, addresses, fees and the rest
    parks: (b: { total: string; data: Park[] }) => ({
      total: b.total,
      data: b.data.map(({ parkCode, fullName, states, designation, url, description, operatingHours }) => ({
        parkCode, fullName, states, designation, url, description,
        operatingHours: operatingHours.map(({ name, standardHours, exceptions }) => ({ name, standardHours, exceptions })),
      })),
    }),
  },
})
