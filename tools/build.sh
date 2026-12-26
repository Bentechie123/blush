#!/bin/bash
# Packs Blush.app for Intel Macs, from macOS or Linux. RCODESIGN points at the rcodesign tool (cargo install apple-codesign).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf out/Blush-darwin-x64 out/Blush.zip
npx electron-packager . Blush --platform=darwin --arch=x64 --out=out --overwrite --asar \
  --app-bundle-id=com.techben.blush --icon=src/assets/Blush.icns --app-category-type=public.app-category.lifestyle \
  --extend-info=tools/info.plist --ignore='^/(test|tools|out|README.md|node_modules)' --quiet
APP=out/Blush-darwin-x64/Blush.app
# English only: drops the other languages' menus to save space.
find "$APP" -name '*.lproj' ! -name 'en.lproj' -prune -exec rm -rf {} +
"${RCODESIGN:-rcodesign}" sign "$APP" > out/sign.log 2>&1 || { tail -20 out/sign.log; exit 1; }
(cd out/Blush-darwin-x64 && zip -qryX -9 ../Blush.zip Blush.app)
ls -la out/Blush.zip
