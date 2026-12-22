# Contributing

Bug reports and ideas are welcome as issues, and small fixes as pull requests. For something large, open an issue first so the work is not wasted.

You need Node 24, and a MongoDB for the tests (`docker run -p 27017:27017 mongo:8`).

```
npm ci
npm run lint
MONGODB_URI=mongodb://127.0.0.1:27017 npm test
npm run build    # the phone app, in dist/
npm run deb      # the Ubuntu app, in desktop/
```

Add a line to `CHANGELOG.md` under **Unreleased** for anything people will notice.

## Versions

Side A uses [semantic versioning](https://semver.org): the last number for fixes, the middle one for new things, the first one when something people rely on stops working the way it did. What must keep working is the files in `Documents/Side A` and the sync API.

## Releasing

1. In `CHANGELOG.md`, turn **Unreleased** into the new version with today's date
2. `npm version 1.4.0 --no-git-tag-version`, commit and push
3. On GitHub: Actions, Release, **Run workflow**
