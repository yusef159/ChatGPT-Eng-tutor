#!/usr/bin/env bash
set -euo pipefail

for setting in PI_HOST PI_USER PI_SSH_KEY PI_KNOWN_HOSTS; do
  if [[ -z ${!setting:-} ]]; then
    printf 'Missing deployment setting %s. See the Raspberry Pi setup in README.md.\n' "$setting" >&2
    exit 1
  fi
done

port=${PI_PORT:-22}
project=${PI_COMPOSE_PROJECT:-english-coach}
if [[ ! $port =~ ^[0-9]{1,5}$ ]] || (( 10#$port < 1 || 10#$port > 65535 )); then
  echo 'PI_PORT must be a valid SSH port.' >&2
  exit 1
fi
if [[ ! $GITHUB_SHA =~ ^[a-f0-9]{40}$ || ! $project =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
  echo 'Invalid deployment revision or Compose project name.' >&2
  exit 1
fi

umask 077
ssh_dir=$(mktemp -d "${RUNNER_TEMP:-/tmp}/coach-ssh.XXXXXXXX")
trap 'rm -f -- "$ssh_dir/key" "$ssh_dir/known_hosts"; rmdir -- "$ssh_dir"' EXIT
printf '%s\n' "$PI_SSH_KEY" | tr -d '\r' > "$ssh_dir/key"
printf '%s\n' "$PI_KNOWN_HOSTS" | tr -d '\r' > "$ssh_dir/known_hosts"
unset PI_SSH_KEY
if ! ssh-keygen -F english-coach-pi -f "$ssh_dir/known_hosts" >/dev/null; then
  echo 'PI_KNOWN_HOSTS must contain the Raspberry Pi host key under the english-coach-pi alias.' >&2
  exit 1
fi

encoded_script=$(base64 -w0 .github/scripts/deploy-on-pi.sh)
encoded_path=$(printf '%s' "${PI_DEPLOY_PATH:-}" | base64 -w0)
remote_command="bash -c \"\$(printf '%s' '$encoded_script' | base64 -d)\" -- '$GITHUB_SHA' '$encoded_path' '$project'"

git archive --format=tar.gz "$GITHUB_SHA" |
  ssh -T -i "$ssh_dir/key" -p "$((10#$port))" -l "$PI_USER" \
    -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
    -o HostKeyAlias=english-coach-pi -o "UserKnownHostsFile=$ssh_dir/known_hosts" \
    -o GlobalKnownHostsFile=/dev/null -o ConnectTimeout=15 \
    -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -- "$PI_HOST" "$remote_command"
