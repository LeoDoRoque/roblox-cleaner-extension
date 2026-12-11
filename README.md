# Roblox Cleaner Extension

**Browser extensions** for Chrome, Edge, Brave and Firefox: four small extensions that let you clean up your **own** Roblox account in bulk, instead of clicking one item at a time.

| Extension | What it does |
|---|---|
| **Favorites Cleaner** | Remove many favorite games at once |
| **Friends Cleaner** | Unfriend many people at once |
| **Groups Cleaner** | Leave many groups at once (groups you own are skipped) |
| **Following Cleaner** | Unfollow many people at once |

> ⚠️ **Unofficial project.** Not affiliated with, endorsed by, or sponsored by Roblox Corporation. Use at your own risk. Removals can't be undone by the extension.

## Features

- Panel inside roblox.com listing everything with icons/avatars
- Search by name, select visible, deselect all
- Progress bar and a **Stop** button
- Pauses between actions and retries automatically when Roblox rate-limits
- English by default, Portuguese when your browser is in Portuguese

## Install

### Chrome, Edge, Brave

1. Download the `.zip` of the extension you want from [Releases](../../releases) and extract it, or clone this repo.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the extension folder (e.g. `favorites-cleaner`).

### Firefox (121 or newer)

1. Download and extract the extension, or clone this repo.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select the `manifest.json` inside the extension folder.
4. If Firefox asks, allow the extension to access `www.roblox.com` (you can also do this in `about:addons` → the extension → **Permissions**).

Temporary add-ons are removed when Firefox restarts. To keep it installed, the add-on needs to be signed by Mozilla.

You can install all four; each one has its own button in the bottom-right corner of roblox.com.

## Usage

1. Go to [roblox.com](https://www.roblox.com) while logged in.
2. Click the floating button (Favorites, Friends, Groups or Following) or the extension icon.
3. Check what you want to remove and confirm.

## Privacy

The extensions run only on `www.roblox.com` and talk only to Roblox's own APIs, using the session already open in your browser. They don't store, collect or send your password, cookies or any other data anywhere.

## Project structure

Each extension folder shares the same files:

- `core.js` – panel, selection and bulk-removal logic
- `config.js` – what to list and how to remove it (favorites / friends / groups / following)
- `strings.js` – interface text (English and Portuguese)
- `content.css` – panel styling
- `background.js` – toggles the panel when you click the extension icon

## License

[MIT](LICENSE)
