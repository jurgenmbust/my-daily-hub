#!/usr/bin/env bash
# Run by jurgen, not by hub-runner. No sudo rule or deployment workflow changes.
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(id -un)" = jurgen || { echo 'Run as jurgen from your server checkout.'; exit 1; }
test -f .env
docker compose config --quiet
stamp=$(date -u +%Y%m%dT%H%M%SZ)
previous_api=$(docker inspect --format '{{.Image}}' my-daily-hub-api-1)
previous_web=$(docker inspect --format '{{.Image}}' my-daily-hub-web-1)
docker tag "$previous_api" "my-daily-hub-api:before-jobs-$stamp"
docker tag "$previous_web" "my-daily-hub-web:before-jobs-$stamp"
# Build completely before interrupting the current application.
docker compose build api web
echo 'Pausing app writes to make the pre-migration backup.'
docker compose stop web api
on_error() {
  echo 'Deployment stopped. Database volume and backups are preserved.' >&2
  echo "Previous images: my-daily-hub-api:before-jobs-$stamp and my-daily-hub-web:before-jobs-$stamp" >&2
  echo 'Inspect: docker compose logs --tail=100 api web. Do not restore a database or run migration Down automatically.' >&2
}
trap on_error ERR
bash scripts/backup.sh
backup=$(find backups -maxdepth 1 -type f -name 'dailyhub-*.dump' -printf '%T@ %p\n' | sort -nr | head -n 1 | cut -d' ' -f2-)
test -n "$backup"
sha256sum --check "$backup.sha256"
docker compose exec -T db pg_restore --list < "$backup" > /dev/null
docker compose up -d --no-deps api
healthy=false
for attempt in $(seq 1 60); do
  if docker run --rm --network my-daily-hub_frontend --entrypoint wget my-daily-hub-web:local -q -O /dev/null http://api:8080/api/health; then healthy=true; break; fi
  sleep 2
done
test "$healthy" = true
docker compose up -d --no-deps --force-recreate --wait --wait-timeout 120 web
docker compose ps
docker compose exec -T web wget -q -O - http://127.0.0.1:8080/api/health
echo
echo "Deployment healthy. Backup: $backup"
echo 'Sign in and verify Job applications before resuming the website deployment workflow.'
