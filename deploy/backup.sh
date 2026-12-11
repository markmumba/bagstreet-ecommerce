#!/usr/bin/env sh
# Nightly database backup to the private R2 backups bucket. See docs/deployment.md#backups.
#
#   deploy/backup.sh               dump, check the dump, upload it, prune local dumps older than 14 days
#   deploy/backup.sh restore-test  download the newest uploaded dump, restore it into a scratch
#                                  database, print row counts, then drop the scratch database
#
# Reads BACKUP_BUCKET, BACKUP_ACCESS_KEY, BACKUP_SECRET_KEY and STORAGE_ENDPOINT from
# .env.production. Optional: BACKUP_HEALTHCHECK_URL (e.g. a healthchecks.io check), pinged on
# success and on failure, so a backup that stops running gets noticed.
# Needs s3cmd on the host (sudo apt install s3cmd).
set -eu

cd "$(dirname "$0")/.."

ENV_FILE=.env.production
LOCAL_DIR_IN_CONTAINER=/backups
KEEP_LOCAL_DAYS=14

# .env.production can't be sourced (EMAIL_FROM contains <…>), so read single values.
env_value() {
    # Strip CR, surrounding spaces and one pair of quotes: a stray space after a value would
    # otherwise end up inside the bucket name.
    grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' \
        | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^["'\'']//' -e 's/["'\'']$//'
}

BUCKET=$(env_value BACKUP_BUCKET)
ACCESS_KEY=$(env_value BACKUP_ACCESS_KEY)
SECRET_KEY=$(env_value BACKUP_SECRET_KEY)
ENDPOINT=$(env_value STORAGE_ENDPOINT | sed -e 's#^https\?://##' -e 's#/.*$##')
DATA_DIR=$(env_value DATA_DIR)
DATA_DIR=${DATA_DIR:-/mnt/bagstreet}
HEALTHCHECK_URL=$(env_value BACKUP_HEALTHCHECK_URL || true)

for name in BUCKET ACCESS_KEY SECRET_KEY ENDPOINT; do
    eval "value=\${$name}"
    if [ -z "$value" ]; then
        echo "backup: $name is empty; set BACKUP_BUCKET, BACKUP_ACCESS_KEY, BACKUP_SECRET_KEY and STORAGE_ENDPOINT in $ENV_FILE" >&2
        exit 1
    fi
done

compose() {
    docker compose -f deploy/docker-compose.prod.yml --env-file "$ENV_FILE" "$@"
}

ping_healthcheck() {
    [ -n "$HEALTHCHECK_URL" ] || return 0
    curl -fsS -m 10 --retry 3 -o /dev/null "$HEALTHCHECK_URL$1" || true
}

# s3cmd config with the backups token, readable only by this user, removed on exit.
S3CFG=$(umask 077 && mktemp)
trap 'rm -f "$S3CFG"' EXIT
cat > "$S3CFG" <<EOF
[default]
access_key = $ACCESS_KEY
secret_key = $SECRET_KEY
host_base = $ENDPOINT
host_bucket = $ENDPOINT
bucket_location = auto
use_https = True
EOF

s3() {
    s3cmd -c "$S3CFG" --no-progress "$@"
}

backup() {
    name="nightly-$(date -u +%Y-%m-%dT%H%MZ).dump"

    # Write to a temporary name, check the archive is readable, then rename, so a half-written
    # dump is never uploaded or mistaken for a good one.
    compose exec -T postgres sh -ec "
        pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Fc -f $LOCAL_DIR_IN_CONTAINER/$name.partial
        pg_restore --list $LOCAL_DIR_IN_CONTAINER/$name.partial > /dev/null
        mv $LOCAL_DIR_IN_CONTAINER/$name.partial $LOCAL_DIR_IN_CONTAINER/$name
    "

    # Upload only this file. Old copies in the bucket are removed by the bucket's lifecycle rule,
    # never by this script, so a wiped or tampered server can't delete the offsite history.
    s3 put "$DATA_DIR/backups/$name" "s3://$BUCKET/postgres/$name"

    # Local dumps (nightly and pre-deploy) are owned by the container's root user, so prune them
    # from inside the container.
    compose exec -T postgres find "$LOCAL_DIR_IN_CONTAINER" \
        \( -name '*.dump' -o -name '*.partial' \) -mtime +"$KEEP_LOCAL_DAYS" -delete

    size=$(du -h "$DATA_DIR/backups/$name" | cut -f1)
    echo "backup: uploaded $name ($size) to s3://$BUCKET/postgres/"
}

restore_test() {
    latest=$(s3 ls "s3://$BUCKET/postgres/" | awk '{print $4}' | grep '/nightly-.*\.dump$' | sort | tail -n 1)
    if [ -z "$latest" ]; then
        echo "restore-test: no nightly dumps in s3://$BUCKET/postgres/" >&2
        exit 1
    fi
    file=$(basename "$latest")
    echo "restore-test: downloading $file"

    # Download into the shared backups directory so the postgres container can read it.
    tmp_name="restore-test-$file"
    s3 get --force "$latest" "/tmp/$tmp_name"
    compose exec -T postgres sh -c "cat > $LOCAL_DIR_IN_CONTAINER/$tmp_name" < "/tmp/$tmp_name"
    rm -f "/tmp/$tmp_name"

    compose exec -T postgres sh -ec "
        dropdb -U \"\$POSTGRES_USER\" --if-exists restore_test
        createdb -U \"\$POSTGRES_USER\" restore_test
        pg_restore -U \"\$POSTGRES_USER\" -d restore_test --no-owner --exit-on-error $LOCAL_DIR_IN_CONTAINER/$tmp_name
        echo 'restore-test: restored. Row counts (live / restored):'
        for t in users products product_variants orders order_items payment_ledger_entries; do
            live=\$(psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"select count(*) from \$t\")
            restored=\$(psql -U \"\$POSTGRES_USER\" -d restore_test -Atc \"select count(*) from \$t\")
            printf '  %-24s %8s / %s\n' \"\$t\" \"\$live\" \"\$restored\"
        done
        dropdb -U \"\$POSTGRES_USER\" restore_test
        rm -f $LOCAL_DIR_IN_CONTAINER/$tmp_name
    "
    echo "restore-test: OK ($file). Live counts can be higher: orders placed since the dump."
}

case "${1:-backup}" in
    backup)
        ping_healthcheck /start
        # Run in a subshell outside an `if`, so set -e can stop at the first failed step.
        # The subshell would inherit set +e, so turn -e back on inside it.
        set +e
        (set -e; backup)
        status=$?
        set -e
        if [ "$status" -eq 0 ]; then
            ping_healthcheck ""
        else
            echo "backup: FAILED (exit $status)" >&2
            ping_healthcheck /fail
            exit "$status"
        fi
        ;;
    restore-test)
        restore_test
        ;;
    *)
        echo "usage: $0 [backup|restore-test]" >&2
        exit 2
        ;;
esac
