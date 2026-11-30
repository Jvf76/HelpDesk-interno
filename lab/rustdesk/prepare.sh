#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
root=$(git rev-parse --show-toplevel)
git submodule update --init --recursive upstream
expected=$(git rev-parse HEAD:lab/rustdesk/upstream)
[[ $(git -C upstream rev-parse HEAD) = "$expected" ]]
destination="$root/dist/rustdesk-uai"
mkdir -p "$root/dist"
git -C upstream worktree add --detach "$destination" "$expected"
git -C "$destination" submodule update --init --recursive
git -C "$destination" apply "$root/lab/rustdesk/uai-windows.patch"
cp "$root/desktop/UaiSuporte.App/app.ico" "$destination/flutter/windows/runner/resources/app_icon.ico"
echo "Fonte Windows preparado em $destination"
