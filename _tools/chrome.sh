#!/bin/bash
# Wrapper so the _tools scripts can launch this VM's Chromium: the Hatch
# build refuses to start without its WebGL domain policy switches. The
# policy file lives beside this script; its SHA-256 is computed on launch.
DIR="$(cd "$(dirname "$0")" && pwd)"
SHA="$(sha256sum "$DIR/webgl-policy.txt" | cut -d' ' -f1)"
exec /opt/meta-chromium/chrome \
  --hatch-webgl-allowed-domains-file="$DIR/webgl-policy.txt" \
  --hatch-webgl-allowed-domains-sha256="$SHA" \
  --no-sandbox --disable-dev-shm-usage --no-proxy-server \
  --disable-web-security --allow-file-access-from-files \
  --disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults \
  "$@"
