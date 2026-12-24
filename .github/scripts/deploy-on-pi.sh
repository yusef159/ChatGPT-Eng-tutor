#!/usr/bin/env bash
set -euo pipefail
umask 077

revision=$1
root=$(printf '%s' "$2" | base64 -d)
root=${root:-"$HOME/english-coach"}
project=$3
if [[ $root != /* || ! $revision =~ ^[a-f0-9]{40}$ || ! $project =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
  echo 'Set PI_DEPLOY_PATH to an absolute Pi path and use a valid Compose project name.' >&2
  exit 1
fi

environment="$root/.env"
if [[ ! -f $environment || ! -r $environment ]]; then
  printf 'Set up the application .env on the Pi at %s before deploying.\n' "$environment" >&2
  exit 1
fi
if ! docker compose version >/dev/null || ! docker info --format '{{.ServerVersion}}' >/dev/null; then
  echo 'Install Docker Compose and give the SSH account access to the Pi Docker engine.' >&2
  exit 1
fi

mkdir -p -- "$root/releases"
root=$(cd -- "$root" && pwd -P)
environment="$root/.env"
exec 9>"$root/deploy.lock"
if ! flock -w 300 9; then
  echo 'Another Pi deployment still holds the deployment lock.' >&2
  exit 1
fi
if [[ -e $root/current && ! -L $root/current ]]; then
  echo 'The deployment path already contains a non-symlink named current.' >&2
  exit 1
fi

previous=$(readlink -- "$root/current" || true)
release=$(mktemp -d "$root/releases/$revision.XXXXXXXX")
compose_release() {
  local directory=$1
  shift
  COACH_ENV_FILE="$environment" COACH_IMAGE="english-coach:${directory##*/}" \
    docker compose --project-name "$project" --env-file "$environment" \
    --file "$directory/compose.yaml" "$@"
}

tar -xzf - -C "$release"
ln -s -- "$release" "$release/.next-current"
compose_release "$release" config --quiet
compose_release "$release" build coach
if ! compose_release "$release" up -d --no-build --pull never --wait --wait-timeout 150 coach; then
  echo 'The new container did not become healthy.' >&2
  if [[ $previous == "$root/releases/"* && -f $previous/compose.yaml ]]; then
    if compose_release "$previous" up -d --no-build --pull never --wait --wait-timeout 150 coach; then
      echo 'Restored the previous healthy release.' >&2
    else
      echo 'Rollback did not become healthy. Inspect Docker Compose on the Pi.' >&2
    fi
  fi
  exit 1
fi

mv -Tf -- "$release/.next-current" "$root/current"
printf 'Deployed %s to the healthy %s Compose project.\n' "$revision" "$project"
