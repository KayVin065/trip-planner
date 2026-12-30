import { proxy } from './_proxy.js'

// National Park Service API: https://www.nps.gov/subjects/developer/api-documentation.htm
export default proxy({
  base: 'https://developer.nps.gov/api/v1',
  paths: ['parks', 'alerts', 'campgrounds'],
  params: ['q', 'parkCode', 'stateCode', 'limit', 'start'],
  headers: { 'X-Api-Key': process.env.NPS_API_KEY ?? '' },
})
