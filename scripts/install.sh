#!/usr/bin/env bash
# Install or uninstall the StudyTrackerd systemd service.
# The service runs one daemon that serves both the backend API and the built
# React frontend on http://localhost:9000.
#
# Usage:
#   make install     # build as your user, then ask sudo only for the service
#   make uninstall   # remove the service (asks for sudo)
#   ./scripts/install.sh install   # same as make install, without sudo

set -euo pipefail

SERVICE_NAME="StudyTrackerd"
SERVICE_USER="studytracker"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
BIN_PATH="/usr/local/bin/${SERVICE_NAME}"
WEB_DIR="/usr/local/share/${SERVICE_NAME}/web"
STATE_DIR="/var/lib/${SERVICE_USER}"

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

usage() {
    cat <<EOF
Usage: ./scripts/install.sh [install|uninstall]

  install    Build the frontend and backend as your user, then install and
             start the StudyTrackerd systemd service (asks for sudo).
  uninstall  Stop and disable the service and remove installed files
             (run with sudo). The database in ${STATE_DIR} is kept.
EOF
}

require_root() {
    if [[ "${EUID}" -ne 0 ]]; then
        echo "Error: this step must run as root. Use: sudo $0 ${1:-uninstall}" >&2
        exit 1
    fi
}

require_command() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "Error: '$1' is not installed." >&2
        exit 1
    fi
}

# Fix folders that may be owned by root from an earlier sudo build.
fix_build_permissions() {
    local needs_fix=()
    local p
    for p in "${REPO_ROOT}/web/node_modules" "${REPO_ROOT}/web/dist" "${REPO_ROOT}/backend/target"; do
        if [[ -e "$p" ]] && [[ -n "$(find "$p" ! -user "$(id -un)" -print -quit 2>/dev/null)" ]]; then
            needs_fix+=("$p")
        fi
    done

    if (( ${#needs_fix[@]} > 0 )); then
        echo "==> Fixing ownership of build folders"
        sudo chown -R "$(id -u):$(id -g)" "${needs_fix[@]}"
    fi
}

build_app() {
    if [[ "${EUID}" -eq 0 ]]; then
        echo "Error: do not run the build as root. Run 'make install' without sudo." >&2
        exit 1
    fi

    require_command cargo
    require_command npm
    fix_build_permissions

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

install_service_root() {
    require_root uninstall
    require_command systemctl

    if [[ ! -x "${REPO_ROOT}/backend/target/release/study-tracker" ]]; then
        echo "Error: backend binary not found. Run 'make install' without sudo first." >&2
        exit 1
    fi

    if [[ ! -f "${REPO_ROOT}/web/dist/index.html" ]]; then
        echo "Error: frontend build not found. Run 'make install' without sudo first." >&2
        exit 1
    fi

    echo "==> Installing binary and frontend files"
    install -Dm755 "${REPO_ROOT}/backend/target/release/study-tracker" "${BIN_PATH}"

    rm -rf "${WEB_DIR}"
    install -d "${WEB_DIR}"
    cp -r "${REPO_ROOT}/web/dist/." "${WEB_DIR}/"

    echo "==> Creating service user"
    if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
        NOLOGIN="$(command -v nologin || echo /usr/sbin/nologin)"
        useradd --system --home-dir "${STATE_DIR}" --create-home --shell "${NOLOGIN}" "${SERVICE_USER}"
    fi

    install -d -o "${SERVICE_USER}" -g "${SERVICE_USER}" "${STATE_DIR}"
    chown -R "${SERVICE_USER}:${SERVICE_USER}" "${STATE_DIR}"

    echo "==> Writing ${SERVICE_FILE}"
    cat > "${SERVICE_FILE}" <<EOF
[Unit]
Description=Study Tracker daemon (backend API and web frontend)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${SERVICE_USER}
Group=${SERVICE_USER}
WorkingDirectory=${STATE_DIR}
Environment=XDG_DATA_HOME=${STATE_DIR}
Environment=STUDY_TRACKER_WEB_DIR=${WEB_DIR}
Environment=RUST_LOG=info
ExecStart=${BIN_PATH}
Restart=on-failure
RestartSec=2
StateDirectory=${SERVICE_USER}
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF

    echo "==> Enabling and starting ${SERVICE_NAME}"
    systemctl daemon-reload
    systemctl enable --now "${SERVICE_NAME}"

    echo
    systemctl --no-pager --full status "${SERVICE_NAME}" || true
    echo
    echo "StudyTrackerd is installed and running."
    echo "Open: http://localhost:9000"
    echo "Data: ${STATE_DIR}/rde/study-tracker/study-tracker.db"
    echo "Logs: journalctl -u ${SERVICE_NAME} -f"
}

uninstall_service() {
    require_root uninstall
    require_command systemctl

    echo "==> Stopping and disabling ${SERVICE_NAME}"
    systemctl disable --now "${SERVICE_NAME}" 2>/dev/null || true

    rm -f "${SERVICE_FILE}"
    systemctl daemon-reload

    rm -f "${BIN_PATH}"
    rm -rf "$(dirname "${WEB_DIR}")"

    echo "Removed service and installed files."
    echo "Kept database and data in ${STATE_DIR}."
    echo "To remove them too: sudo rm -rf ${STATE_DIR} && sudo userdel ${SERVICE_USER}"
}

case "${1:-install}" in
    install)
        build_app
        echo "==> Installing systemd service (sudo)"
        sudo "${SCRIPT_PATH}" __install_service
        ;;
    __install_service)
        install_service_root
        ;;
    uninstall)
        uninstall_service
        ;;
    -h|--help|help)
        usage
        ;;
    *)
        usage >&2
        exit 1
        ;;
esac
