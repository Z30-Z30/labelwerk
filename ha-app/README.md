# Labelwerk as a Home Assistant app

This folder packages the editor as an app (formerly "add-on") for Home Assistant OS / Supervised.

| Path | Purpose |
|---|---|
| `repository.yaml` | Describes the app repository (name, maintainer). |
| `LICENSE` | MIT; goes into the public app repository as well. |
| `labelwerk/` | The app as the Supervisor sees it: `config.yaml`, docs, changelog, icons, option texts in eight languages. |
| `make-local.sh` | Puts together a folder for a local test install without a registry. |

The image is the same one as for Docker and Unraid (`Dockerfile` in the repository root). Its start script
`server/entrypoint.sh` notices the Supervisor's options file `/data/options.json` and then switches to "inside Home
Assistant": requests are accepted from the Supervisor only (ingress), Home Assistant is reached through the Supervisor
without a token, and the options `print_server` and `direct_access` are applied.

## How it runs

- Web interface through Home Assistant ingress (sidebar). The port 8080 is off by default, because there is no sign-in
  on it; it needs both the port under **Network** and the option **Direct access**.
- Devices and entities come from Home Assistant's WebSocket API through the Supervisor (`homeassistant_api: true`).
- Printer: a Brother QL on the Home Assistant device (`usb: true`), a network printer the device reaches
  (`network_printers`, or an address entered in the app), or print jobs are passed on to another installation
  (`print_server`).
- Nothing is stored on the server. Labels live in the browser of whoever makes them.

## Local test install

```sh
sh ha-app/make-local.sh
```

Copy `ha-app/local/labelwerk` to `/addons/` on the Home Assistant host (Samba share `addons`, or `scp`). Then
**Settings → Apps → App store → ⋮ → Check for updates**, open **Labelwerk** under "Local apps" and install it. The
Supervisor builds the image on the device; that takes a few minutes.

## Publishing

The app is meant to be offered through a public repository (`https://github.com/Z30-Z30/labelwerk-ha-app`) that
holds a copy of `repository.yaml`, `LICENSE` and the `labelwerk/` folder. The image comes from `ghcr.io/z30-z30/labelwerk`
(amd64 and aarch64).

Release a new version:

1. Raise `version` in `labelwerk/config.yaml` and `package.json`, and add an entry to `labelwerk/CHANGELOG.md`.
2. Commit, then push a tag `v<version>`. The workflow `.github/workflows/image.yml` builds and pushes the image.
3. Copy `repository.yaml`, `LICENSE` and `labelwerk/` to the public repository and push it. Home Assistant offers the update
   once both exist.

The container package must be public (GitHub → Packages → labelwerk → Package settings → Change visibility),
otherwise other installations cannot pull the image.

People add the repository in Home Assistant under **Settings → Apps → App store → ⋮ → Repositories**, or with a link:
`https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FZ30-Z30%2Flabelwerk-ha-app`
