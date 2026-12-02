#!/bin/sh
# Installed on the active Dokploy host. Reads credentials only inside the app.
# Resolve the current Swarm task on every run so a Dokploy rebuild never leaves
# the timer calling an old container.
set -eu
exec 9>/run/lock/top100-award-delivery-tracking.lock
flock -n 9 || exit 0
container=$(docker ps --filter label=com.docker.swarm.service.name=top100-frontend-hymlzt --filter status=running --format '{{.ID}}' | head -n 1)
if [ -z "$container" ]; then
  echo 'Top100 frontend container unavailable.' >&2
  exit 1
fi
docker exec -i "$container" node <<'JS'
(async () => {
  if (!process.env.CRON_SECRET) throw new Error('Tracking worker secret is not configured')
  const r = await fetch('http://127.0.0.1:3000/api/internal/award-delivery-tracking', {
    method: 'POST', headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET },
    signal: AbortSignal.timeout(50_000),
  })
  console.log('Award delivery tracking', r.status, await r.text())
  if (!r.ok) process.exitCode = 1
})().catch(e => { console.error(e.message); process.exitCode = 1 })
JS
