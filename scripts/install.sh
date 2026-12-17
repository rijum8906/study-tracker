#!/usr/bin/env bash
# Install or uninstall the StudyTrackerd **user** systemd service.
# Runs entirely as your user — no sudo anywhere.
#
# Usage:
#   ./scripts/install.sh install
#   ./scripts/install.sh uninstall
#   ./scripts/install.sh status
#   ./scripts/install.sh logs

set -euo pipefail

SERVICE_NAME="StudyTrackerd"
BIN_DIR="${HOME}/.local/bin"
BIN_PATH="${BIN_DIR}/${SERVICE_NAME}"
WEB_DIR="${HOME}/.local/share/${SERVICE_NAME}/web"
STATE_DIR="${XDG_STATE_HOME:-${HOME}/.local/state}/${SERVICE_NAME}"
UNIT_DIR="${XDG_CONFIG_HOME:-${HOME}/.config}/systemd/user"
UNIT_FILE="${UNIT_DIR}/${SERVICE_NAME}.service"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

usage() {
  cat <<EOF
Usage: ./scripts/install.sh [install|uninstall|status|logs]

  install    Build frontend + backend, install the user systemd unit,
             enable and start it (systemctl --user). No sudo.
  uninstall  Stop/disable the unit and remove installed files.
             The database in ${STATE_DIR} is kept.
  status     systemctl --user status ${SERVICE_NAME}
  logs       journalctl --user -u ${SERVICE_NAME} -f
EOF
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: '$1' is not installed." >&2
    exit 1
  fi
}

# Build runs as you; nothing to chown.
build_app() {
  require_command cargo
  require_command npm

  echo "==> Building frontend"
  (
    cd "${REPO_ROOT}/web"
    if [[ -f package-lock.json ]]; then
      npm ci --no-audit --no-fund
    else
      npm install --no-audit --no-fund
    fi
    npm run build
  )

  echo "==> Building backend (release)"
  (
    cd "${REPO_ROOT}/backend"
    cargo build --release --offline || cargo build --release
  )
}

install_service_user() {
  require_command systemctl

  if [[ ! -x "${REPO_ROOT}/backend/target/release/study-tracker" ]]; then
    echo "Error: backend binary not found. Run './scripts/install.sh install' first." >&2
    exit 1
  fi
  if [[ ! -f "${REPO_ROOT}/web/dist/index.html" ]]; then
    echo "Error: frontend build not found. Run './scripts/install.sh install' first." >&2
    exit 1
  fi

  echo "==> Installing binary to ${BIN_PATH}"
  install -Dm755 "${REPO_ROOT}/backend/target/release/study-tracker" "${BIN_PATH}"

  echo "==> Installing frontend to ${WEB_DIR}"
  rm -rf "${WEB_DIR}"
  install -d "${WEB_DIR}"
  cp -r "${REPO_ROOT}/web/dist/." "${WEB_DIR}/"

  echo "==> Creating state dir ${STATE_DIR}"
  install -d "${STATE_DIR}"

  echo "==> Writing user unit ${UNIT_FILE}"
  mkdir -p "${UNIT_DIR}"
  cat >"${UNIT_FILE}" <<EOF
[Unit]
Description=Study Tracker daemon (backend API and web frontend)
After=graphical-session.target

[Service]
Type=simple
WorkingDirectory=${STATE_DIR}
Environment=XDG_STATE_HOME=${XDG_STATE_HOME:-${HOME}/.local/state}
Environment=STUDY_TRACKER_WEB_DIR=${WEB_DIR}
Environment=RUST_LOG=info
ExecStart=${BIN_PATH}
Restart=on-failure
RestartSec=2
# KillSignal=SIGTERM is the default; the app checkpoints WAL on SIGTERM.
TimeoutStopSec=10
PrivateTmp=true
NoNewPrivileges=true

[Install]
WantedBy=default.target
EOF

  echo "==> Enabling and starting ${SERVICE_NAME} (user)"
  systemctl --user daemon-reload
  systemctl --user enable --now "${SERVICE_NAME}"

  echo
  systemctl --user --no-pager --full status "${SERVICE_NAME}" || true
  echo
  echo "StudyTrackerd is installed and running (user service)."
  echo "Open:  http://localhost:9000"
  echo "Data:  ${STATE_DIR}/rde/study-tracker/study-tracker.db"
  echo "Logs:  journalctl --user -u ${SERVICE_NAME} -f"
  echo
  echo "To start at boot / survive logout, run once:"
  echo "  loginctl enable-linger \"$USER\""
}

uninstall_service() {
  require_command systemctl

  echo "==> Stopping and disabling ${SERVICE_NAME} (user)"
  systemctl --user disable --now "${SERVICE_NAME}" 2>/dev/null || true

  rm -f "${UNIT_FILE}"
  systemctl --user daemon-reload

  rm -f "${BIN_PATH}"
  rm -rf "${HOME}/.local/share/${SERVICE_NAME}"

  echo "Removed user unit and installed files."
  echo "Kept database and data in ${STATE_DIR}."
  echo "To remove them too: rm -rf '${STATE_DIR}'"
}

case "${1:-install}" in
install)
  build_app
  install_service_user
  ;;
uninstall)
  uninstall_service
  ;;
status)
  systemctl --user --no-pager --full status "${SERVICE_NAME}"
  ;;
logs)
  journalctl --user -u "${SERVICE_NAME}" -f
  ;;
-h | --help | help)
  usage
  ;;
*)
  usage >&2
  exit 1
  ;;
esac
