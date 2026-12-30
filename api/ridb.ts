import { proxy } from './_proxy.js'

// Recreation.gov RIDB API: https://ridb.recreation.gov/docs
export default proxy({
  base: 'https://ridb.recreation.gov/api/v1',
  paths: ['facilities', 'recareas'],
  params: ['query', 'activity', 'state', 'limit', 'offset', 'lastupdated'],
  headers: { apikey: process.env.RIDB_API_KEY ?? '' },
})
