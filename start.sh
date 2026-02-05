#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${ROOT_DIR}/backend"
FRONTEND_DIR="${ROOT_DIR}/frontend"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "[ERROR] Missing required command: $1"
    exit 1
  fi
}

echo "[1/5] Checking Node.js and npm..."
require_cmd node
require_cmd npm

echo "[2/5] Installing backend dependencies..."
if [ ! -d "${BACKEND_DIR}/node_modules" ]; then
  (cd "${BACKEND_DIR}" && npm ci)
else
  echo "        Backend dependencies already installed."
fi

echo "[3/5] Installing frontend dependencies..."
if [ ! -d "${FRONTEND_DIR}/node_modules" ]; then
  (cd "${FRONTEND_DIR}" && npm ci)
else
  echo "        Frontend dependencies already installed."
fi

echo "[4/5] Building frontend (only if dist is missing)..."
if [ ! -d "${FRONTEND_DIR}/dist" ]; then
  (cd "${FRONTEND_DIR}" && npm run build)
else
  echo "        Frontend build already exists."
fi

echo "[5/5] Ensuring storage directory..."
mkdir -p "${BACKEND_DIR}/storage"

export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-26209}"

echo "Starting backend on ${HOST}:${PORT}..."
cd "${BACKEND_DIR}"
exec node src/index.js
