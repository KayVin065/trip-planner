# trip-planner
Trip planning site to organize epic quests and jolly journeys. Primarily used for road trips in the US to National Parks, but it'll probably be expanded later on.

## Running locally

- `npm run dev` runs the site. Pages that call the parks APIs (Research) need the API functions too:
- `npx vercel dev` runs the site plus the `api/` functions. The functions get their keys from the Vercel project (Development scope), so sign in once with `npx vercel login`.
- `npm test` runs the unit tests. `npx supabase db push --remote` applies new migrations.
