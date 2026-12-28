#!/usr/bin/env bash
# Puts the web version of the app on https://www.mashouse.studio/app/ (same accounts as the phone app).
# Run from the app folder after:  npx expo export --platform web   (and copy the .htaccess into dist, see below)
set -e
K="C:/Users/JD/Documents/New project 4/.deploy-keys/mashouse_github_actions_siteground_ed25519"
H=u4-tvqwqtej8qbs@c1108516.sgvps.net
R=/home/customer/www/mashouse.studio/public_html
test -f dist/index.html && test -f dist/.htaccess
tar --force-local -C dist -czf mh-web.tgz .
scp -q -i "$K" -P 18765 mh-web.tgz $H:/home/customer/mh-web.tgz
rm -f mh-web.tgz
# New files go in beside the old ones, then the folders swap, so the page is never half-uploaded.
ssh -i "$K" -p 18765 -o BatchMode=yes $H "mkdir $R/app.new && tar -C $R/app.new -xzf /home/customer/mh-web.tgz && mv $R/app /home/customer/backups/app-web-\$(date +%Y%m%d-%H%M%S) && mv $R/app.new $R/app && echo deployed"
