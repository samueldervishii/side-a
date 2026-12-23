# Side A

[![CI](https://github.com/samueldervishii/side-a/actions/workflows/ci.yml/badge.svg)](https://github.com/samueldervishii/side-a/actions/workflows/ci.yml)

A journal for the good moments, shaped like a record player. Every win cuts one groove, every month is a new record, and pressing play goes back through them.

![Side A on Ubuntu](docs/side-a.png)

- A win is a line of text, a picture, or both. On the computer it can also have a song
- Each picture gives its groove its own colour, so no two months look alike
- Wins without a song get a small tune made from their words
- On the computer everything is plain files in `Documents/Side A`. No account, and it works offline

## Install on Ubuntu

For Ubuntu on a 64-bit Intel or AMD computer (amd64):

```
curl -fL -o /tmp/side-a.deb https://github.com/samueldervishii/side-a/releases/latest/download/side-a_amd64.deb && sudo apt install /tmp/side-a.deb
```

Run the same command again to update. Your wins stay. **About**, **Check for updates** tells you when there is a newer version. `sudo apt remove side-a` removes the app and leaves your wins.

You can also download the `.deb` yourself from the [Releases page](../../releases).

### Check the download (optional)

Releases are signed on GitHub. To check that the file was built there from this code, use the [GitHub CLI](https://cli.github.com), signed in. Run only the `curl` part of the command first, then this, then the `sudo apt install` part:

```
gh attestation verify /tmp/side-a.deb -R samueldervishii/side-a
```

Without it, run `sha256sum /tmp/side-a.deb` and compare the result with `SHA256SUMS` on the Releases page.

## Use it on a phone too (optional)

There is no shared server. To sync, you run your own copy of the small site in this repository, on free plans:

1. Fork this repository and import the fork on [Vercel](https://vercel.com/new)
2. Add two environment variables there:
   - `MONGODB_URI`: the connection string of a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster. Give its user access to the `side_a` database only, and allow connections from anywhere, since Vercel's addresses change
   - `SIDE_A_KEY`: a long random key, from `openssl rand -hex 24`
3. On the computer, press **Sync** and enter the site's address and the key
4. On the phone, open the site, add it to the home screen, open it from there, press **Sync** and enter the key

Anyone with the key can read and change your wins, so keep it private. Text and pictures are stored in your own database and are not end-to-end encrypted. Songs are never uploaded.

If a win is changed in two places, the latest change is kept. With sync on, delete wins in the app and not in the folder, or they come back.

## The code

- `shared/` the app itself, the same on both, with the sync engine in `sync.js`
- `desktop/` the Electron part, and `build.sh`, which makes the `.deb`
- `web/` the phone part
- `api/` the sync API

Run the site here with `npm run build && MONGODB_URI=... SIDE_A_KEY=... node test/server.mjs`. Changes are in [CHANGELOG.md](CHANGELOG.md).

How to help and how releases are made: [CONTRIBUTING.md](CONTRIBUTING.md). How your wins are protected, and how to report a problem privately: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The fonts, Figtree and Unbounded, are under the SIL Open Font License.
