#!/bin/sh
# Started as root only to sort out access to the printer, then the server runs
# as the unprivileged user "node".
set -e

# As a Home Assistant app: the Supervisor writes the options to this file
OPTIONS=/data/options.json
if [ -f "$OPTIONS" ]; then
  opt() {
    node -e 'const fs=require("fs");let o={};try{o=JSON.parse(fs.readFileSync(process.argv[1],"utf8"))}catch{};const v=o[process.argv[2]];process.stdout.write(v===undefined||v===null?process.argv[3]:String(v))' "$OPTIONS" "$1" "$2"
  }
  # Shown inside Home Assistant (ingress); see server/index.mjs
  export INGRESS=true
  export DIRECT_ACCESS="$(opt direct_access false)"
  export PRINT_SERVER="$(opt print_server "")"
  export NETWORK_PRINTERS="$(opt network_printers "")"
  export API_TOKEN="$(opt api_token "")"
fi

if [ "$(id -u)" = "0" ]; then
  # Linux printer devices belong to the group "lp" (GID 7 on Unraid, Debian, Alpine …)
  addgroup node lp 2>/dev/null || true

  # Whatever else was passed in (USB bus, a custom device): join the group that owns it
  for device in ${PRINTER_DEVICE:-} /dev/usb/lp* /dev/bus/usb/*/*; do
    [ -e "$device" ] || continue
    gid=$(stat -c %g "$device")
    group=$(getent group "$gid" | cut -d: -f1)
    if [ -z "$group" ]; then
      group="device$gid"
      addgroup -g "$gid" "$group"
    fi
    addgroup node "$group" 2>/dev/null || true
  done

  exec su-exec node "$@"
fi

exec "$@"
