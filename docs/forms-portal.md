# Forms portal

The forms portal shares the Top100 Next.js app and is served at
`forms.top100afl.com`. Its root lists live Formbricks link surveys, plus the
public opportunities feed when that separate feature is enabled. Each live
survey gets a short path based on its name, such as `Project100 Manager` at
`/project100-manager`.

## Dokploy setup

1. Point `forms.top100afl.com` at the existing Top100 Next.js service in Dokploy
   and enable HTTPS for the domain. Do not point this hostname directly at
   Formbricks; the Top100 app owns the landing page and short form URLs.
2. Set `FORMS_PORTAL_DOMAIN=forms.top100afl.com` on the frontend service. The
   Next.js proxy rewrites `/` to the forms directory and short paths to the
   matching form page.
3. Deploy Formbricks separately at `forms-engine.top100afl.com` with persistent
   storage. Set its public URL to `https://forms-engine.top100afl.com`.
4. Create a dedicated Formbricks management API key with read-only survey-list
   access and scope it to the public applications workspace. Set it as
   `FORMBRICKS_API_KEY` on the Top100 frontend, and set
   `FORMBRICKS_BASE_URL=https://forms-engine.top100afl.com`. The key remains
   server-side. The directory reads the surveys every 60 seconds and lists only
   link surveys whose status is `inProgress`.
5. Publish an application survey as a link survey in that workspace. Its name
   produces the short path: `Project100Manager` becomes `/project100manager`,
   while `Project100 Manager` becomes `/project100-manager`. The form is then
   listed at the portal root automatically. Duplicate generated paths are
   omitted to avoid routing one survey over another.
6. Set `TALENT_DISCOVERY_ENABLED=true` only after reviewing and enabling the
   existing talent-network release gate. That gate affects other talent-network
   routes and data, in addition to the public opportunities feed.

Form responses are stored by Formbricks. They are not mirrored into Top100's
opportunities or Project100 tables by this portal. Configure a Formbricks
webhook before relying on Top100-side application review or status tracking.

If the API key is not configured, the portal can still show the legacy
Project100 form when `FORMBRICKS_PROJECT100_EMBED_URL` is set. Do not put
management API keys in browser-visible variables.
