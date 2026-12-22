#!/bin/bash
# Makes side-a_<version>_amd64.deb. Needs dpkg-deb and Node, after `npm ci`.
set -e; cd "$(dirname "$0")"; (cd .. && node build.mjs desktop); V=$(node -p "require('./app/package.json').version"); P=pkg
E=../node_modules/electron; [ -d $E/dist ] || node $E/install.js   # the version in package-lock.json, checked against its published checksums
rm -rf $P; mkdir -p $P/DEBIAN $P/opt $P/usr/bin $P/usr/share/applications $P/usr/share/icons/hicolor/512x512/apps $P/usr/share/doc/side-a
cp -r $E/dist $P/opt/side-a; O=$P/opt/side-a
mv $O/electron $O/side-a; rm -rf $O/resources/default_app.asar $O/version; find $O/locales -type f ! -name 'en-US.pak' -delete
cp -r app $O/resources/app; mv $O/LICENSE $O/LICENSE.electron.txt
node harden.mjs $O/side-a
ln -s /opt/side-a/side-a $P/usr/bin/side-a; cp app/icon.png $P/usr/share/icons/hicolor/512x512/apps/side-a.png
cat > $P/usr/share/applications/side-a.desktop <<D
[Desktop Entry]
Type=Application
Name=Side A
Comment=A record of the good moments, one record a month
Exec=/opt/side-a/side-a
Icon=side-a
Terminal=false
Categories=Utility;
Keywords=journal;wins;diary;
StartupWMClass=side-a
Actions=write;

[Desktop Action write]
Name=Write a win
Exec=/opt/side-a/side-a --write
D
cp copyright $P/usr/share/doc/side-a/copyright; gzip -9nc ../CHANGELOG.md > $P/usr/share/doc/side-a/changelog.gz
chmod -R u=rwX,go=rX $P; chmod 4755 $O/chrome-sandbox
cat > $P/DEBIAN/control <<D
Package: side-a
Version: $V
Architecture: amd64
Maintainer: Side A contributors <noreply@github.com>
Homepage: https://github.com/samueldervishii/side-a
Installed-Size: $(du -sk $P --exclude DEBIAN | cut -f1)
Section: utils
Priority: optional
Depends: libgtk-3-0 | libgtk-3-0t64, libnss3, libnspr4, libasound2 | libasound2t64, libgbm1, libdrm2, libxkbcommon0, libatspi2.0-0 | libatspi2.0-0t64, libcups2 | libcups2t64, xdg-utils
Description: A record of the good moments
 Each win (text, a picture or a song) cuts a groove into the month's record.
 Everything is kept as plain files in Documents/Side A.
D
dpkg-deb --root-owner-group -Zxz -b $P side-a_${V}_amd64.deb
