#!/usr/bin/env sh
# Server self-check, run every 10 minutes from cron. See docs/deployment.md#monitoring.
#
# Checks what outside uptime monitors can't see:
#   - disk use of / and the data volume (DATA_DIR, default /mnt/bagstreet) is under DISK_LIMIT %
#   - the web, api and postgres containers are running
# and reports to MONITOR_HEALTHCHECK_URL (a healthchecks.io check) in .env.production:
# a plain ping when all is well, <url>/fail with the problems when not. If the server stops
# pinging at all (down, cron broken), healthchecks.io alerts on the missed ping too.
#
#   deploy/server-check.sh          check and ping
#   deploy/server-check.sh --dry    check and print, don't ping
set -eu

cd "$(dirname "$0")/.."

ENV_FILE=.env.production
DISK_LIMIT=80
SERVICES="web api postgres"

env_value() {
    grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' \
        | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^["'\'']//' -e 's/["'\'']$//'
}

DATA_DIR=$(env_value DATA_DIR || true)
DATA_DIR=${DATA_DIR:-/mnt/bagstreet}
PING_URL=$(env_value MONITOR_HEALTHCHECK_URL || true)

problems=""
add_problem() { problems="${problems}$1
"; }

# Disk: percentage used of each filesystem.
for mount in / "$DATA_DIR"; do
    used=$(df -P "$mount" 2>/dev/null | awk 'NR == 2 { sub("%", "", $5); print $5 }')
    if [ -z "$used" ]; then
        add_problem "disk: can't read $mount"
    elif [ "$used" -ge "$DISK_LIMIT" ]; then
        add_problem "disk: $mount is ${used}% full (limit ${DISK_LIMIT}%)"
    fi
done

# Containers: each long-running service must be up.
running=$(docker compose -f deploy/docker-compose.prod.yml --env-file "$ENV_FILE" ps --status running --services 2>/dev/null || true)
for service in $SERVICES; do
    if ! printf '%s\n' "$running" | grep -qx "$service"; then
        add_problem "container: $service is not running"
    fi
done

summary=$(df -hP / "$DATA_DIR" | awk 'NR > 1 { printf "%s %s used; ", $6, $5 }')
if [ -n "$problems" ]; then
    body="PROBLEM
${problems}${summary}"
    suffix=/fail
else
    body="OK ${summary}"
    suffix=""
fi

if [ "${1:-}" = "--dry" ] || [ -z "$PING_URL" ]; then
    [ -z "$PING_URL" ] && [ "${1:-}" != "--dry" ] && echo "server-check: MONITOR_HEALTHCHECK_URL is not set; not pinging" >&2
    printf '%s\n' "$body"
else
    curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$body" "$PING_URL$suffix" || true
fi

[ -z "$problems" ]
