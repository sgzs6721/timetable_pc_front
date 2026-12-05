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
LOCAL_STAGE="$(mktemp -d)"
trap 'rm -rf -- "$LOCAL_STAGE"' EXIT
ARCHIVE="$LOCAL_STAGE/dist.tar.gz"

SSH_KEY_CONTENT="${TIMETABLE_PC_FRONT_SSH_KEY_CONTENT:-}"
SSH_CMD=(ssh)

if [ -n "$SSH_KEY_CONTENT" ]; then
  TEMP_SSH_KEY="$LOCAL_STAGE/deploy.key"
  SSH_KEY_CONTENT="${SSH_KEY_CONTENT//\\n/$'\n'}"
  printf '%s\n' "$SSH_KEY_CONTENT" > "$TEMP_SSH_KEY"
  chmod 600 "$TEMP_SSH_KEY"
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

echo "Compressing dist..."
COPYFILE_DISABLE=1 tar -czf "$ARCHIVE" -C "$DIST_DIR" assets icons favicon.ico index.html

echo "Uploading dist.tar.gz..."
# Stage beside the live directory so a failed upload leaves the current site intact.
run_ssh "set -eu; deploy_dir='$DEPLOY_DIR'"'
    mkdir -p "$deploy_dir"
    cd -P "$deploy_dir"
    test "$(pwd -P)" = "$deploy_dir"
    stage=$(mktemp -d "${deploy_dir}.stage.XXXXXXXX")
    trap "rm -rf -- $stage" EXIT
    cat > "$stage/dist.tar.gz"
    gzip -t "$stage/dist.tar.gz"
    tar -xzf "$stage/dist.tar.gz" -C "$stage"
    test -s "$stage/index.html"
    test -d "$stage/assets"
    test -d "$stage/icons"
    test -f "$stage/favicon.ico"

    # Concurrent pushes must finish publishing one release before the next cleanup.
    exec 9<.
    flock -x 9
    find . -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
    mv -- "$stage/assets" "$stage/icons" "$stage/favicon.ico" .
    mv -- "$stage/index.html" .
  ' < "$ARCHIVE"

echo "Deployment finished: $REMOTE:$DEPLOY_DIR"
