#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$PROJECT_DIR/.env.deploy"
DIST_DIR="$PROJECT_DIR/dist"
EXPECTED_DEPLOY_DIR="/root/service/timetable_pc_front"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing deploy config: $ENV_FILE" >&2
  echo "Create it from .env.deploy.example first." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

require_env() {
  local name="$1"
  if [ -z "${!name:-}" ]; then
    echo "Missing required deploy config: $name" >&2
    exit 1
  fi
}

require_env TIMETABLE_PC_FRONT_DEPLOY_HOST
require_env TIMETABLE_PC_FRONT_DEPLOY_USER
require_env TIMETABLE_PC_FRONT_SSH_PORT
require_env TIMETABLE_PC_FRONT_DEPLOY_DIR

DEPLOY_USER="$TIMETABLE_PC_FRONT_DEPLOY_USER"
SSH_PORT="$TIMETABLE_PC_FRONT_SSH_PORT"
DEPLOY_DIR="$TIMETABLE_PC_FRONT_DEPLOY_DIR"
REMOTE="${DEPLOY_USER}@${TIMETABLE_PC_FRONT_DEPLOY_HOST}"

if [ "$DEPLOY_DIR" != "$EXPECTED_DEPLOY_DIR" ]; then
  echo "Unexpected frontend deployment directory: $DEPLOY_DIR" >&2
  echo "Expected: $EXPECTED_DEPLOY_DIR" >&2
  exit 1
fi

SSH_OPTS=(-p "$SSH_PORT")

SSH_KEY_CONTENT="${TIMETABLE_PC_FRONT_SSH_KEY_CONTENT:-}"
TEMP_SSH_KEY=""
SSH_CMD=(ssh)

if [ -n "$SSH_KEY_CONTENT" ]; then
  TEMP_SSH_KEY="$(mktemp)"
  SSH_KEY_CONTENT="${SSH_KEY_CONTENT//\\n/$'\n'}"
  printf '%s\n' "$SSH_KEY_CONTENT" > "$TEMP_SSH_KEY"
  chmod 600 "$TEMP_SSH_KEY"
  trap 'rm -f "$TEMP_SSH_KEY"' EXIT
  SSH_OPTS+=(-i "$TEMP_SSH_KEY")
elif [ -n "${TIMETABLE_PC_FRONT_SSH_PASSWORD:-}" ]; then
  if ! command -v sshpass >/dev/null 2>&1; then
    echo "Password deployment requires sshpass." >&2
    exit 1
  fi
  export -n TIMETABLE_PC_FRONT_SSH_PASSWORD
  SSH_CMD=(sshpass -e ssh)
  SSH_OPTS+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
else
  echo "Configure TIMETABLE_PC_FRONT_SSH_KEY_CONTENT or TIMETABLE_PC_FRONT_SSH_PASSWORD." >&2
  exit 1
fi

run_ssh() {
  SSHPASS="${TIMETABLE_PC_FRONT_SSH_PASSWORD:-}" "${SSH_CMD[@]}" "${SSH_OPTS[@]}" "$REMOTE" "$@"
}

echo "Building frontend dist..."
(
  cd "$PROJECT_DIR"
  npm run build
)

test -f "$DIST_DIR/index.html"

echo "Uploading dist..."
# Publish the entry page after its static assets are in place.
COPYFILE_DISABLE=1 tar -C "$DIST_DIR" -cf - assets icons favicon.ico index.html |
  run_ssh "set -eu; mkdir -p '$DEPLOY_DIR'; cd '$DEPLOY_DIR'"'
    stage=$(mktemp -d .pc-front.XXXXXXXX)
    trap "rm -rf -- $stage" EXIT
    tar -C "$stage" -xf -
    cp -R "$stage/assets" "$stage/icons" .
    mv -f "$stage/favicon.ico" .
    mv -f "$stage/index.html" .
  '

echo "Deployment finished: $REMOTE:$DEPLOY_DIR"
