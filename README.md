# Labelwerk

A label editor for Brother QL label printers that runs in the browser: text, pictures, shapes, barcodes and QR codes,
35 ready-made templates, saved labels in tabs, and labels for Home Assistant devices.

- **Print** from a computer over USB (WebUSB, Chromium browsers), or from any device in the network through a printer
  plugged into the server.
- **Device labels**: pick a device or an entity from Home Assistant and get a label with its name, IP and MAC address
  and a QR code.
- **Scanner**: reads existing codes (QR, Data Matrix, Aztec, PDF417, EAN/UPC, Code 128 and more) at any angle, from the
  camera or a photo. Runs in the browser; no picture leaves the device.
- **Works without a connection** once loaded; labels are saved in the browser.
- **Eight languages**: German, English, French, Italian, Spanish, Portuguese, Dutch, Japanese.

Not affiliated with Brother Industries. "Brother", "P-touch" and "QL" are trademarks of their owners.

![The editor with a Wi-Fi label: layers on the left, the label in the middle, properties on the right](docs/screenshots/editor.png)

| Templates | Device labels from Home Assistant |
|---|---|
| ![Template gallery](docs/screenshots/templates.png) | ![Pick a device, tick the details, get a label with a QR code](docs/screenshots/device-labels.png) |
| **Barcodes and QR codes** | **Printer settings** |
| ![Code dialog with the list of code types](docs/screenshots/codes.png) | ![Printer settings with the auto power-off time](docs/screenshots/printer-settings.png) |

On a phone, also inside the Home Assistant app:

| Editor | Properties | Tools |
|---|---|---|
| ![Editor on a phone](docs/screenshots/phone-editor.png) | ![Properties panel on a phone](docs/screenshots/phone-properties.png) | ![Tools panel on a phone](docs/screenshots/phone-tools.png) |

The screenshots show sample data.

## Install

| Where | Short version |
|---|---|
| **Home Assistant** OS / Supervised | Add the repository `https://github.com/Z30-Z30/labelwerk-ha-app` under **Settings → Apps → App store → ⋮ → Repositories**, install **Labelwerk**, turn on **Show in sidebar**. |
| **Unraid** | Install **Labelwerk** from the **Apps** tab, or fetch the template from [Z30-Z30/unraid-templates](https://github.com/Z30-Z30/unraid-templates). |
| **Docker** | `docker run -d -p 8080:8080 -v /dev/usb:/dev/usb --device-cgroup-rule="c 180:* rmw" ghcr.io/z30-z30/labelwerk` |

**[Full installation guide](docs/installation.md)**: every step for the three variants, the first label, printing,
device labels, phones, updating and troubleshooting.

One image serves all three; inside Home Assistant it notices the Supervisor and takes its settings from there.
The packaging lives in [ha-app/](ha-app/README.md) and [unraid/](unraid/README.md).

## The server

`server/index.mjs` is a small Node server without dependencies. It serves the built app, lists Home Assistant's devices
for device labels (read-only) and takes print jobs for a printer on its machine, or passes them on to another
installation that has the printer.

| Variable | Meaning |
|---|---|
| `PORT` | Port to listen on (default 8080) |
| `HA_URL`, `HA_TOKEN` | Address and long-lived access token of Home Assistant; not needed as a Home Assistant app |
| `HA_PUBLIC_URL` | Optional: address of Home Assistant as phones reach it, for links in QR codes |
| `PRINTER_DEVICE` | Optional: printer device; default is the first `/dev/usb/lp*`, else the USB bus |
| `PRINT_SERVER` | Optional: address of another installation that has the printer |

The server has no sign-in of its own. Inside Home Assistant it only answers the Supervisor, which checks the sign-in;
anywhere else, keep it in your own network or put a sign-in in front of it.

## Printer access in a container

The printer appears as `/dev/usb/lp0` once it is switched on. Passing the folder and the device class lets it be
switched on after the container has started:

```sh
docker run -d -p 8080:8080 -v /dev/usb:/dev/usb --device-cgroup-rule="c 180:* rmw" ghcr.io/z30-z30/labelwerk
```

The label selected in the editor has to match the roll in the printer; otherwise the printer refuses the job.

A QL printer switches itself off after an hour without a job and then disappears from USB until its power button is
pressed. **Settings → Printer → Auto power-off** changes that time or switches it off; the value is stored in the
printer. Brother does not document the command for it (`ESC i U A`); it is the one Brother's own settings tool sends,
and the server only ever sends that exact read and write sequence.

## Development

```sh
npm install
npm run dev      # the app on http://localhost:5173
npm run server   # the server on http://localhost:8080 (the dev app passes /api on to it)
npm run build    # type check and production build into dist/
npm run lint
```

Texts live in `src/lib/i18n.ts` (German, the fallback) and `src/lib/locales/` (one file per language, loaded when used).
A new language is a new file there plus an entry in `Locale`, `LOCALE_NAMES` and `LOADERS`.

## Licence

[MIT](LICENSE)
