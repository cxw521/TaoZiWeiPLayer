#!/usr/bin/env bash
# TaoZiWeiPLayer + musicdl 启动脚本
set -e

cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
    python3 -m venv .venv
    .venv/bin/pip install --upgrade pip
    .venv/bin/pip install -r requirements.txt
fi

exec .venv/bin/python -m uvicorn server.app:app --host 0.0.0.0 --port "${PORT:-8000}"
