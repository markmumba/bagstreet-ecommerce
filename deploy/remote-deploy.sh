#!/usr/bin/env sh
# The only thing GitHub Actions' deploy key can run on the droplet. In ~/.ssh/authorized_keys:
#
#   restrict,command="/home/deploy/bagstreet/deploy/remote-deploy.sh" ssh-ed25519 AAAA... github-actions-deploy
#
# `restrict` turns off shells, port forwarding and the rest; `command=` runs this script whatever the
# client asked for. The client's request arrives in SSH_ORIGINAL_COMMAND and must be just an image
# tag (sha-abc1234 or v1.2.0). The script then:
#   1. fast-forwards the checkout to origin/main (compose file, Caddyfile, scripts),
#   2. sets IMAGE_TAG in .env.production,
#   3. runs deploy/deploy.sh (pull, back up, migrate, start).
# If any step fails, IMAGE_TAG goes back to its old value, so a later manual `up` can't start a
# half-deployed release.
#
# The GitHub Actions log is public (the repo is public), so the full output goes to
# ~/deploy-logs/ and only a summary, or the last lines of a failure, is sent back.
#
# Rolling back is a deploy of an older tag (Actions → Deploy → Run workflow). That moves the images
# back; the checkout stays at main, which is fine as long as migrations follow the add-only rule in
# docs/deployment.md#migrations.
set -eu

main() {
    tag="${SSH_ORIGINAL_COMMAND:-}"
    # The case rejects newlines and every other character a tag can't have (grep checks per line).
    case "$tag" in
        '' | *[!0-9a-z.-]*) tag=invalid ;;
    esac
    if ! printf '%s' "$tag" | grep -Eqx 'sha-[0-9a-f]{7}|v[0-9]+\.[0-9]+\.[0-9]+'; then
        echo "refused: expected an image tag like sha-abc1234 or v1.2.0" >&2
        exit 64
    fi

    cd "$(dirname "$0")/.."
    env_file=.env.production

    # One deploy at a time, even if two workflow runs race.
    exec 9>"${TMPDIR:-/tmp}/bagstreet-deploy.lock"
    if ! flock -n 9; then
        echo "refused: another deploy is running" >&2
        exit 75
    fi

    log_dir="$HOME/deploy-logs"
    mkdir -p "$log_dir"
    find "$log_dir" -name '*.log' -mtime +60 -delete 2>/dev/null || true
    log="$log_dir/$(date -u +%Y%m%dT%H%M%SZ)-$tag.log"

    previous=$(grep -E '^IMAGE_TAG=' "$env_file" | tail -n 1 | cut -d= -f2- || true)
    echo "deploying $tag (was ${previous:-unset}), full log on the server: $log"

    # Not `if (...)`: inside an if, the shell ignores set -e, so a failed step wouldn't stop it.
    set +e
    (set -e; run_deploy) >"$log" 2>&1
    status=$?
    set -e
    if [ "$status" -eq 0 ]; then
        echo "deployed $tag at commit $(git rev-parse --short HEAD)"
        return 0
    fi

    set_image_tag "${previous:-latest}"
    echo "DEPLOY FAILED. IMAGE_TAG is back to ${previous:-latest}. Last lines of the log:" >&2
    tail -n 40 "$log" >&2
    exit 1
}

run_deploy() {
    echo "==> git pull"
    git pull --ff-only origin main
    echo "==> IMAGE_TAG=$tag"
    set_image_tag "$tag"
    echo "==> deploy.sh"
    deploy/deploy.sh
}

# $1 has passed the tag check (or is the previous value from the same file), so it is safe in sed.
set_image_tag() {
    if grep -qE '^IMAGE_TAG=' "$env_file"; then
        sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" "$env_file"
    else
        printf 'IMAGE_TAG=%s\n' "$1" >>"$env_file"
    fi
}

# Everything above is only definitions, so the shell has read the whole file before `git pull`
# can replace it.
main "$@"
