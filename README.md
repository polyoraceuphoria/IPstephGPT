# IPStephGPT

IPStephGPT is a patent investigation workbench. Scan public software and patent sources, attach dated evidence to claim charts in LOLgotchaLOL, and prepare a case packet for patent counsel.

The [artwork guide](artwork/README.md) links to the approved Stephanie illustration, social card, app icons, and earlier concepts.

## Run

Use Node.js 24. Install dependencies with `npm ci`. Run `npm run dev` for development or `npm run build` followed by `npm start` for a built app. The default port is 3000. The production server accepts `PORT`.

## Coverage

- **Discovery** searches Product Hunt public feeds, Show HN, weekly GitHub Trending, GitHub repositories and available README excerpts, Google Patents, and arXiv. Per-source coverage and query limits appear in every scan.
- **LOLgotchaLOL** loads public patent publications and available claim text. Automated claim mappings are research leads. Review them against the exact product version and authoritative patent records.
- **Agents** run recurring scans and retain per-source outcomes and changed records. Create a watch, choose a cadence, and select **Run now** for its first scan.
- **Cases and Counsel** support editable case stages, evidence snapshots, claim review, notes, attorney directory links, and a downloadable Markdown review packet.

Optional server environment variables are `IPCYCLONE_GITHUB_TOKEN`, `IPCYCLONE_PRODUCT_HUNT_TOKEN`, `IPCYCLONE_EXA_API_KEY` (or `EXA_API_KEY`), and `IPCYCLONE_REA_DOMAIN`. G2 has a manual search path until indexed access is configured. REA needs its source domain.

Case drafts, saved evidence, and on-demand scan history are stored in the current browser. Watch configuration and run history are stored in `.valhalla/watches.json` by default. Set `VALHALLA_WATCH_FILE` to change that path. Use one server process per watch file. Scheduled runs require the server to stay up. Run this build in a private environment.

## Install and share

Serve the production build over HTTPS for installation. On iPhone or iPad, choose **Install app** for Safari’s Add to Home Screen instructions. The installed web app keeps its shell and local workspace available offline after the initial online load. Live scans and watch controls use the server when connected.

Set `VITE_VALHALLA_PUBLIC_URL` to the HTTPS origin with no trailing slash before building to emit absolute social preview URLs. **Share** can copy the app link or download the card. Public social preview crawlers require access to both the page and image.

## Production hosting

For a persistent deployment, connect this repository to a Railway Node service. Use `npm ci && npm run build` for the build and `npm start` to start the service. Keep one instance running and attach a volume at `/data`. Set `VALHALLA_WATCH_FILE=/data/watches.json` so watches survive restarts. Railway supplies `PORT`.

Set `VITE_VALHALLA_PUBLIC_URL` during the build to the final HTTPS origin. Put authenticated access in front of the case and watch workspace before making the service reachable to others. A separate public landing page can carry the social card. Cases and evidence currently use browser storage scoped to the app’s origin.

The interface uses [Kinetic Enterprise UI Kit 2.4.0](https://github.com/polyoraceuphoria/kinetic-enterprise-ui-kit).
