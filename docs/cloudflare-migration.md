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

The static asset deployment is available at https://routeview.mell0wx.workers.dev/ for migration verification. Check homepage, demo scene, trace, I/O patch, Send Matrix, Troubleshoot, report and exports, responsive layout, canonical metadata, and /robots.txt and /sitemap.xml. Do not submit a fictional waitlist registration; verify the configured form remains unchanged.

## Cutover gate

- Verify the exact existing CNAME for routeview.mell0wx.tech and save its type, target, proxy status and TTL for rollback.
- Connect the custom hostname to the routeview Worker in the Cloudflare account that owns mell0wx.tech. The authorized DNS change should affect only routeview.mell0wx.tech. Do not modify apex, other subdomains, mail, zone nameservers or Vercel resources.
- Check production TLS, app loading, sample workflows and DNS. If the hostname fails, restore the prior DNS record and leave Vercel active.
- Configure Cloudflare's Git integration for this repository's main branch, using the Cloudflare-specific build and SPA static assets. Verify against a known commit before considering continuous deployment complete.

Do not decommission the Vercel project until the custom hostname and future deployment path are verified.
