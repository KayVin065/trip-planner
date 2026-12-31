# trip-planner
Trip planning site to organize epic quests and jolly journeys. Primarily used for road trips in the US to National Parks, but it'll probably be expanded later on.

## Running locally

- `npm run dev` runs the site. Pages that call the parks APIs (Research) need the API functions too:
- `vercel dev` (the global CLI, `npm i -g vercel`; not `npx vercel dev`, whose newer version fails with EPERM symlink errors on Windows) runs the site plus the `api/` functions. The functions get their keys from the Vercel project (Development scope), so sign in once with `vercel login`.
- `npm test` runs the unit tests. `npx supabase db push --remote` applies new migrations.
