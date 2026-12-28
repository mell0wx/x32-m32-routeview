# Cloudflare hosting migration

RouteView is a static React SPA. The scene remains in the browser; the existing Formspree waitlist endpoint is unchanged.

## Build and stage

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build:cloudflare
```

Deploy only the generated dist directory with Workers Static Assets, Worker name routeview, SPA not-found handling, and no Worker script or bindings. The Cloudflare build omits the Vercel analytics integration while retaining canonical URLs on routeview.mell0wx.tech. The ordinary npm run build remains suitable for the Vercel rollback deployment.

Production is at https://routeview.mell0wx.tech/ and the owner-account Worker is available at https://routeview.ejalexander-ea.workers.dev/. The separate staging deployment at https://routeview.mell0wx.workers.dev/ is retained. Check homepage, demo scene, trace, I/O patch, Send Matrix, Troubleshoot, report and exports, responsive layout, canonical metadata, and /robots.txt and /sitemap.xml. Do not submit a fictional waitlist registration; verify the configured form remains unchanged.

## Cutover gate

- Verify the exact existing CNAME for routeview.mell0wx.tech and save its type, target, proxy status and TTL for rollback.
- Connect the custom hostname to the routeview Worker in the Cloudflare account that owns mell0wx.tech. The authorized DNS change should affect only routeview.mell0wx.tech. Do not modify apex, other subdomains, mail, zone nameservers or Vercel resources.
- Check production TLS, app loading, sample workflows and DNS. If the hostname fails, restore the prior DNS record and leave Vercel active.
- Configure Cloudflare's Git integration for this repository's main branch, using the Cloudflare-specific build and SPA static assets. Verify against a known commit before considering continuous deployment complete.

Do not decommission the Vercel project until the custom hostname and future deployment path are verified.

## Production status

The custom hostname has been cut over to the owner-account Worker and verified using the live Cloudflare-specific bundle, canonical metadata and demo troubleshooting. The prior DNS-only Vercel CNAME was saved for rollback; Vercel remains intact. The repository's Wrangler configuration declares only the existing RouteView custom hostname and static SPA assets. Cloudflare Workers Builds is connected to the existing GitHub repository and main branch. The first Git-triggered deployment must pass independently before continuous deployment is treated as complete.

Workers Builds: connect only mell0wx/x32-m32-routeview, production branch main, build command `npm run lint && npm run typecheck && npm test && npm run build:cloudflare`, deploy command `npx --yes wrangler@4.177.0 deploy`. Disable preview deployments initially. Confirm the built version and public smoke test before declaring deployment successful.
