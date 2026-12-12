# Album Quest for iPhone and iPad

This folder turns the Album Quest web app (`../albumquest`) into a real iOS app using Capacitor. The game ships inside the app, so it opens instantly, works full screen and sits on the home screen like any other app. Accounts, songs, sharing and tokens use the same server as the website, so everything stays in sync between the app and legitsmitty.github.io/albumquest.

## What you need

- A Mac with **Xcode 16 or newer** (free from the Mac App Store)
- **Node.js 20 or newer** (nodejs.org)
- An iPhone and a cable, or the iPhone simulator that comes with Xcode
- To put it on the App Store: an **Apple Developer Program** membership ($99 a year)

## Run it on your iPhone

```bash
cd ios-app
npm install
npm run ios
```

`npm run ios` copies the latest Album Quest into the app, updates the Xcode project and opens it in Xcode. Then in Xcode:

1. Click **App** in the left sidebar, then the **Signing & Capabilities** tab.
2. Under **Team**, pick your Apple ID (add it under Xcode > Settings > Accounts if it isn't there). A free Apple ID works for testing on your own phone; the app then expires after 7 days and you just run it again.
3. Plug in your iPhone, pick it at the top of the Xcode window, and press the ▶ button.
4. The first time, your iPhone will ask you to trust the developer: Settings > General > VPN & Device Management.

Whenever you change the web app, run `npm run sync` and press ▶ again.

## Putting it on the App Store

1. Join the Apple Developer Program and create the app in App Store Connect with the bundle ID **com.legitsmitty.albumquest**.
2. In Xcode: set the version under **App > General**, then **Product > Archive**, then **Distribute App**.
3. In App Store Connect add screenshots, a description, a privacy policy link and a support link, then submit for review. TestFlight lets friends try it first.

## Good to know

- **Share links** made in the app point at the website, so anyone can open them without the app.
- **Downloading audio files** from the tape deck may not save on iPhone inside the app; listening, uploading and everything else works.
- The app icon and launch screen are the pixel cassette (`resources/icon-1024.png`).
- The app name, ID and colors are in `capacitor.config.json`.
