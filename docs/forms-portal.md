# Forms portal

The forms portal shares the Top100 Next.js app and is served at `forms.top100afl.com`.
The public root lists published application forms and, when enabled, the public
opportunities feed. Short URLs such as `/project100` embed their published form
from the self-hosted Formbricks service.

## Dokploy setup

1. Point `forms.top100afl.com` at the existing Top100 Next.js service in Dokploy and
   enable HTTPS for the domain. Do not point this hostname directly at Formbricks;
   the Top100 app owns the landing page and short form URLs.
2. Set `FORMS_PORTAL_DOMAIN=forms.top100afl.com` on that app. The route proxy rewrites
   `/` to the forms directory and any short path (for example `/project100`) to its
   managed form page.
3. Set `TALENT_DISCOVERY_ENABLED=true` when the public opportunities feed is ready.
   The existing opportunities API and page use this release gate.
4. Deploy Formbricks as a separate Dokploy service with its own persistent database
   and file storage. In Formbricks, publish the Project100 survey and copy its iframe
   embed URL into `FORMBRICKS_PROJECT100_EMBED_URL`. The Project100 card appears in
   the public directory only when this published URL is configured. Leave it blank
   until the survey is ready.

Formbricks' official embed flow provides an iframe URL. The embedded survey collects
responses in Formbricks; this pilot does not yet mirror submissions into Top100's
opportunities or Project100 tables. Configure a Formbricks webhook before relying on
Top100-side application review or status tracking.

## Publishing another short form URL

Add the public slug and its published embed URL to `app/forms/[[...slug]]/page.tsx`
and its application card to the directory. The proxy already routes short paths to
the forms router. Keep response handling and access rules in the forms service or
an authenticated Top100 API; never put Formbricks API tokens in a browser variable.
