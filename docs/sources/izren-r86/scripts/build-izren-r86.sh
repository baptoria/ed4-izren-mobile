#!/usr/bin/env bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
sdk=${IZREN_SDK:-"$project/../ed4-mobile/artifacts/phase9-1"}
out="$project/artifacts/izren-r86/engine"

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
archive="$project/public/sources/emulators-0.73.8-phase9-8k-source.zip"
echo "c7352ef0dfbabab269feda2af3e06d2c558f1b205eda1b36d5d1a293f4b26b63  $archive" | sha256sum -c -
python3 -m zipfile -e "$archive" .
python3 "$project/scripts/patch-izren-r7.py" "$project"
python3 "$project/scripts/patch-izren-r82.py" "$project"
python3 "$project/scripts/patch-izren-r83.py" "$project"
python3 "$project/scripts/patch-izren-r84.py" "$project"
python3 "$project/scripts/patch-izren-r85.py" "$project"
python3 "$project/scripts/patch-izren-r86.py"
python3 - <<'PY'
from pathlib import Path
p=Path('emulators/native/dosbox/src/hardware/iohandler.cpp')
s=p.read_text()
for old,new in [('class IO :public Module_base {','#include "host.inc"\nclass IO :public Module_base {'),('IO_FreeWriteHandler(0,IO_MA,IO_MAX);','IO_FreeWriteHandler(0,IO_MA,IO_MAX);\n izren::install();')]:
 assert s.count(old)==1
 s=s.replace(old,new)
p.write_text(s)
PY
export PYTHONDONTWRITEBYTECODE=1
cp -r "$sdk/tools/install/emscripten/cache" "$work/cache"
sed "s|^CACHE = .*|CACHE = '$work/cache'|" "$sdk/emscripten-config.py" > em-config.py
export EM_CONFIG="$work/em-config.py"
export PATH="$sdk/tools/install/emscripten:$sdk/tools/node-v14.18.2-linux-x64/bin:$sdk/tools/cmake-3.24.2-linux-x86_64/bin:$sdk/tools/ninja:$PATH"
emcmake cmake -S emulators -B build -G Ninja -DED4_CPU_TRACE_ENABLED=OFF
cmake --build build --target wdosbox --parallel 6
mkdir -p "$out"
cp build/wdosbox.{js,wasm} build/wdosbox.js.symbols "$out/"
(cd "$out" && sha256sum wdosbox.* > SHA256SUMS)

