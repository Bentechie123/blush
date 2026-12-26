# Blush

Gives an older Intel Mac the tinted macOS Tahoe look, in pink or any colour. Works on macOS 11 Big Sur and 12 Monterey or later.

- **Dock:** tinted icons, magnification, drag to reorder, left, bottom or right. It can hide the Apple Dock and puts it back when you quit.
- **App library:** a glass panel with every app, search and categories. Opens with ⌥ Space.
- **Widgets:** calendar, weather, clock, battery, note, photo, countdown, to do, greeting, storage. Three sizes, any colour.
- **Icons:** five styles, plus a different colour, name, symbol or emoji for any app.
- **Wallpaper:** painted to match your colour.
- Starts up with the Mac. Turn that off in Settings, General.

## Install

1. Unzip `Blush.zip` and drag **Blush** into Applications.
2. Right-click Blush, choose **Open**, then **Open** again. This is only needed the first time, because the app isn't registered with Apple.
3. If macOS says it is damaged, paste this in Terminal, then open it again: `xattr -cr /Applications/Blush.app`

## If the Apple Dock is ever missing

Open Blush and quit it from the menu bar. Without Blush, paste this in Terminal:

    defaults delete com.apple.dock autohide-delay; defaults write com.apple.dock autohide -bool false; killall Dock

## Limits

macOS doesn't let apps repaint Finder or the Apple Dock, so the new icons show in Blush's own dock and library.

## Working on it

`npm install`, then `npm start`. `npm test` checks the logic; `npm run test:app` drives the real app and needs Playwright. `npm run build` makes `out/Blush.zip`.

Symbols: [Phosphor Icons](https://phosphoricons.com) (MIT). Weather: [Open-Meteo](https://open-meteo.com).
