#!/usr/bin/env bash
# Owner-run after a successful FULL website image upgrade, while Actions deploys are paused.
set -euo pipefail
test "$EUID" -eq 0 || { echo 'Run: sudo bash deploy/home/refresh-web-base.sh'; exit 1; }
test -f /etc/my-daily-hub-deploy/base-image
exec 9>/var/lib/my-daily-hub-deploy/lock
flock -n 9 || { echo 'Another website deploy is running. Retry after it completes.'; exit 1; }
test "$(docker inspect --format '{{.State.Health.Status}}' my-daily-hub-web-1)" = healthy
base=$(docker inspect --format '{{.Image}}' my-daily-hub-web-1)
[[ "$base" =~ ^sha256:[0-9a-f]{64}$ ]]
docker tag "$base" my-daily-hub-web:deploy-base
tmp=$(mktemp /etc/my-daily-hub-deploy/base-image.XXXXXX)
trap 'rm -f "$tmp"' EXIT
printf '%s\n' "$base" > "$tmp"
chmod 0600 "$tmp"
chown root:root "$tmp"
mv -f "$tmp" /etc/my-daily-hub-deploy/base-image
echo 'Approved website baseline refreshed. Runner permissions unchanged.'
