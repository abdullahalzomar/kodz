#!/usr/bin/env bash
# يجهّز الاستوديو. أضف --3d لتثبيت Blender (حوالي 430MB تحميل).
set -euo pipefail
cd "$(dirname "$0")"
command -v ffmpeg >/dev/null || { echo "ffmpeg غير مثبت"; exit 1; }
npm ci --no-fund --no-audit
if [ "${1:-}" = "--3d" ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements-3d.txt
fi
echo "الاستوديو جاهز"
