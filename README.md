# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS

## Deploy My Studies to Vercel

1. Import the extracted source into a Git repository and import that repository in Vercel. Keep the project root as the root directory.
2. The included `vercel.json` installs with Bun and runs `bun run build`. On Vercel, `vite.config.ts` selects Nitro's Vercel output; Lovable keeps its existing deployment target. Do not deploy only a static `dist` folder: the access checks and content relay require the server.
3. Add the required server secrets to Vercel's environment variables before deploying. Lovable's secret store is not copied to Vercel. Set `ADMIN_PASSCODE`, `ADMIN_SESSION_SECRET`, `FIREBASE_SERVICE_ACCOUNT` (the complete service account JSON), and `MEDIA_SIGNING_SECRET` (a strong private signing key). `FIREBASE_PROJECT_ID` is only needed when the service account JSON omits `project_id`. Never commit secret values or service account files.
4. Redeploy after changing environment variables. Open `/cbxadmin` with your passcode and issue a key that includes the batch you want to open.

The mobile hook already imports `useState` and `useEffect` directly from React; it does not rely on a global `React` name. If an older deployment reports TS2686 for that hook, deploy this source rather than patching an old copy.

A batch response with `BATCH_LOCKED` means the access key does not unlock that batch. `SOURCE_BLOCKED` means the content provider refused the hosting server; changing React imports cannot resolve that restriction. The current app displays the server's explanation instead of only a status number. Source access from Vercel must be checked after deployment; this source archive does not guarantee that the content provider accepts Vercel requests.

The source ZIP excludes repository metadata, installed dependencies, generated output, and environment files. It includes the real logo in `public/`.

## Deploy My Studies to Netlify

1. Import this repository into Netlify with the repository root as the base directory. The included `netlify.toml` sets `bun run build`, the `dist` publish directory, and Node 22. Netlify installs dependencies using `bun.lock`.
2. Netlify sets `NETLIFY=true`; `vite.config.ts` then selects Nitro's Netlify server preset. Nitro generates the server in `.netlify/functions-internal` and public assets in `dist`. Deploy through Netlify's Git build, not a drag-and-drop upload of `dist`: key access, admin actions, and the media relay require the generated server functions. Do not add an SPA catch-all redirect. Keep generated `.netlify` files out of your repository.
3. Before deploying, add `ADMIN_PASSCODE`, `ADMIN_SESSION_SECRET`, `FIREBASE_SERVICE_ACCOUNT` (the complete service account JSON), and `MEDIA_SIGNING_SECRET` as private Netlify environment variables available to functions. Set `FIREBASE_PROJECT_ID` only if the service account JSON omits `project_id`. Lovable secrets do not transfer to Netlify; never put their values in `netlify.toml` or Git.
4. Redeploy after changing environment variables, then open `/cbxadmin` and sign in with your passcode. Issue an access key and check the batches it unlocks. Content-provider acceptance of Netlify servers must be verified on the deployed site; a `SOURCE_BLOCKED` response is separate from the mobile-hook TypeScript error.

The mobile hook uses explicit React imports and its regression test passes; the reported global-React error is not present in this source. Deploy the latest revision, clearing Netlify's build cache if it still reports an older copy.
