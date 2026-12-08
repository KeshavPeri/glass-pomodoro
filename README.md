# Glass Pomodoro

A calm Pomodoro timer that sits on top of your music. Your album art fills the screen, the background takes its colours from the artwork, and a small glass timer rests at the top.

![Glass Pomodoro](docs/screenshot.png)

It is free, open source, and has no accounts, ads or tracking.

## Two ways to use it

**In your browser (any device).** Open **[keshavperi.github.io/glass-pomodoro](https://keshavperi.github.io/glass-pomodoro/)**. The timer works fully, and you can install it like an app from your browser's menu ("Install" or "Add to Home Screen"). The music panel shows a sample song here, because a web page can't reach Apple Music.

**As a Mac app (connects to Apple Music).** Download the `.dmg` from the [latest release](https://github.com/KeshavPeri/glass-pomodoro/releases/latest):

- Apple Silicon Macs (M1, M2, M3, M4 and later): `Glass-Pomodoro-x.y.z-arm64.dmg`
- Intel Macs: `Glass-Pomodoro-x.y.z-x64.dmg`

The Mac app shows what is playing in Apple Music, controls it, fades your music out for breaks and back in for focus, puts the countdown in your menu bar, and keeps your Mac awake during focus.

## Opening the Mac app the first time

The app isn't signed with a paid Apple Developer account, so macOS will warn you the first time. This is normal for free open-source apps.

1. Open the `.dmg` and drag **Glass Pomodoro** into **Applications**.
2. Open it. macOS says it can't check the app. Press **Done**.
3. Go to **System Settings › Privacy & Security**, scroll down, and press **Open Anyway** next to Glass Pomodoro. Confirm with your password.

If macOS says the app "is damaged", run this once in Terminal, then open it again:

```
xattr -dr com.apple.quarantine "/Applications/Glass Pomodoro.app"
```

The first time it talks to Apple Music, macOS asks whether Glass Pomodoro may control Music. Press **OK**. If you pressed Don't Allow by mistake, turn it back on in **System Settings › Privacy & Security › Automation**.

## Shortcuts

| Key | What it does |
| --- | --- |
| Space | Play or pause music |
| T | Start or pause the timer |
| F | Full screen |
| Esc | Close settings |
| ⌥⇧P | Start or pause the timer from any app (Mac app) |
| ⌘P, ⌘⇧N | Start/pause, skip to next (Mac app) |
| ⌘← ⌘→ ⌘↑ ⌘↓ | Previous, next song, volume up, down (Mac app) |

Closing the window keeps the timer running in the menu bar. Quit with ⌘Q.

## Settings

Press the gear to change focus length, short and long breaks, how many sessions before a long break, whether breaks and focus start by themselves, whether music pauses during breaks, keep-awake, and the chime. Settings are saved on your device.

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/KeshavPeri/glass-pomodoro.git
cd glass-pomodoro
npm install
npm start
```

`npm start` opens the Mac app. `npm run web` serves the browser version at a local address. `npm run dist` builds the `.dmg` files into `dist/` (on a Mac).

## How it is built

- `web/index.html` is the whole app: one HTML file with no framework and no build step. It is also the web version.
- `electron/` wraps that same page as a Mac app with [Electron](https://www.electronjs.org). `music.js` talks to Apple Music through macOS scripting (`osascript`). `preload.js` is the only bridge between the page and the Mac.
- `.github/workflows/pages.yml` publishes `web/` to GitHub Pages on every push to `main`.
- `.github/workflows/release.yml` builds the Mac app and attaches it to a GitHub Release whenever the version in `package.json` changes on `main`. To ship a new version:

```
npm version patch --no-git-tag-version
git commit -am "Release"
git push
```

Everything runs on free tiers: GitHub Pages for the website and GitHub Actions for the Mac builds.

## Privacy

Nothing leaves your device except two things: the web version loads the Inter font from Google Fonts, and the Mac app asks Apple's public iTunes Search API for album art when Music doesn't have it.

## Licence

MIT. Use it, change it, share it.

Made by [Keshav Peri](https://github.com/KeshavPeri), built with Claude.
