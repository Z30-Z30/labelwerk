# ── Build the app (on the build machine's own architecture — the result is the same everywhere) ──
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Run it: the built app plus the small server ──
FROM node:22-alpine
# python3 + pyusb: only for printing over the raw USB bus (server/usbprint.py)
# su-exec: lets the start script drop from root to the user "node"
RUN apk add --no-cache python3 py3-usb su-exec
ENV NODE_ENV=production PORT=8080
# The same image is the Home Assistant app (ha-app/); Docker and Unraid ignore this label
LABEL io.hass.type="addon"
WORKDIR /app
COPY --from=build /app/dist ./dist
# With server/core, which the build makes: what the label API shares with the editor
COPY --from=build /app/server ./server
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" > /dev/null || exit 1
# Starts as root, gives "node" access to the printer, then runs the server as "node"
ENTRYPOINT ["/app/server/entrypoint.sh"]
CMD ["node", "server/index.mjs"]
