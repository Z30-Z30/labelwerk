#!/bin/sh
# Puts together a folder that Home Assistant can install as a local app, without
# a registry: the Supervisor then builds the image itself on the Home Assistant
# device (takes a few minutes).
#
#   sh ha-app/make-local.sh
#
# Copy the resulting folder ha-app/local/labelwerk to /addons/ on the Home
# Assistant host (Samba share "addons", or scp), then: Settings → Apps → App
# store → ⋮ → Check for updates → "Local apps" → Labelwerk → Install.
set -eu

cd "$(dirname "$0")/.."
OUT=ha-app/local/labelwerk
rm -rf ha-app/local
mkdir -p "$OUT"

# The app as the Supervisor sees it; without "image:" it builds the Dockerfile next to it
cp -R ha-app/labelwerk/. "$OUT/"
grep -v '^image:' ha-app/labelwerk/config.yaml | grep -v '^# Prebuilt multi-architecture image' > "$OUT/config.yaml"

# Everything the Dockerfile needs
# Built on the Home Assistant device itself, so there is no other build machine to name
sed 's/^FROM --platform=\$BUILDPLATFORM /FROM /' Dockerfile > "$OUT/Dockerfile"
cp .dockerignore package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json "$OUT/"
cp -R src public server "$OUT/"
find "$OUT" -name '.DS_Store' -delete

tar -czf ha-app/local/labelwerk.tar.gz -C ha-app/local labelwerk
echo "Ready: $OUT (and ha-app/local/labelwerk.tar.gz)"
