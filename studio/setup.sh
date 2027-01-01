#!/usr/bin/env bash
# يجهّز الاستوديو.
set -euo pipefail
cd "$(dirname "$0")"
command -v ffmpeg >/dev/null || { echo "ffmpeg غير مثبت"; exit 1; }
npm ci --no-fund --no-audit
echo "الاستوديو جاهز"
