# Heardle — just for us

A private, unlimited music guessing game. It runs entirely in the browser with the YouTube IFrame Player API; the catalog and your custom library need no API key or server.

## Run locally

```sh
npm install
npm run dev
```

Run the game logic suite with `npm test`, and make a production build with `npm run build`.

## Publish on GitHub Pages in 3 steps

1. Push this repository to GitHub with the default branch named `main`.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. Push to `main` (or start **Deploy to GitHub Pages** from the Actions tab). The workflow builds and publishes `dist/`; the site URL appears in the workflow deployment.

The workflow sets `VITE_BASE_PATH` to the repository path automatically. For a local build, omit it to use relative paths, or set it to your deployment base path (for example `/my-heardle/`).

## Optional passcode

Open `src/config.ts` and set `PASSCODE` to a non-empty string. Visitors then see a client-side passcode screen. The code is shipped with the site, so this is a casual group gate rather than strong access control. Set it back to `''` to disable the gate. Unlock state is saved in local storage.

## Add catalog songs

Edit `src/data/songs.json`. Each item has this shape:

```json
{
  "id": "pop-new-track",
  "title": "Song Title",
  "artist": "Artist Name",
  "genre": "Pop",
  "youtubeId": "VIDEO_ID_11",
  "startSeconds": 8
}
```

Use the 11-character ID from a YouTube video URL. `startSeconds` moves the clip past silence or an intro. Keep IDs unique and test videos in an embed: rights holders can disable embedding or restrict regions, and the game automatically skips unavailable videos. Genres are inferred from the catalog, so adding a new genre also adds it to the mix selector.

Your in-app custom library is stored locally in that browser. Use **My songs → Export JSON** to share it with friends, who can paste the JSON into the import box on their device.
