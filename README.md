# Side A

A record of the good moments. One win is one groove, one month is one record. Text, a picture, and on the computer a song.

- `shared/` the app itself, the same on both, with the sync engine in `sync.js`
- `desktop/` the Ubuntu app (Electron): files in `Documents/Side A`. `npm run deb` builds the .deb
- `web/` the phone app: works offline, kept in the browser's database
- `api/` the sync API on Vercel, with MongoDB. Songs are never uploaded

## Set up
Vercel environment variables: `MONGODB_URI` (the Atlas connection string) and `SIDE_A_KEY` (`openssl rand -hex 24`, typed once on each device). Optional: `MONGODB_DB`, `side_a` if left out.

For each win the latest change is kept. A deleted win leaves only its id behind, so it does not come back from another device.

Try it here: `npm run build && MONGODB_URI=... SIDE_A_KEY=... node test/server.mjs`
