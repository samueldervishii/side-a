# Security

## Reporting a problem

Please report it privately: open the **Security** tab of this repository and press **Report a vulnerability**. Do not open a public issue. You can expect a first answer within a week.

Fixes are made for the latest version only.

## How Side A protects what you write

**On the computer**
- Wins are plain files in `Documents/Side A`. They are not encrypted, so anyone who can open your account can read them
- The page cannot reach the disk or the network by itself. It runs sandboxed, with Node turned off, and can only ask for a fixed list of actions, each of which checks what it is given
- The sync key is stored encrypted by the system keyring where there is one, in a file only you can read, and is never given to the page
- Side A contacts the internet only for sync, if you turn it on, and when you press **Check for updates**

**Sync**
- Each person runs their own site and database. There is no shared server, and nothing is sent to the authors
- Every request needs the key. It is compared in constant time, and the API refuses to run with a key shorter than 24 characters
- Traffic is encrypted. In the database your text and pictures are readable to anyone with the database login: there is no end-to-end encryption
- Pictures are redrawn before they are saved, which removes the location and camera details
- On the phone, the key and the wins are in the browser's storage for the site

**Releases**
- They are built on GitHub from the tagged code, with a `SHA256SUMS` file. Releases made while this repository is public also carry signed proof of where they were built: `gh attestation verify side-a_*_amd64.deb -R samueldervishii/side-a`

## If your key leaks

Change `SIDE_A_KEY` on Vercel, deploy again, and enter the new key on each device under **Sync**, **Change key**. No wins are lost.
