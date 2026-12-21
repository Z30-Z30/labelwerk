# Labelwerk

A label editor for Brother QL label printers that runs in the browser: text, pictures, shapes, barcodes and QR codes,
35 ready-made templates, saved labels in tabs, and labels for Home Assistant devices.

- **Print** without a driver: from any device in the network through the server, on a printer plugged into it (USB)
  or on a network printer (LAN / Wi-Fi), or from a computer straight over USB (WebUSB, Chromium browsers).
- **18 printer models** of the Brother QL series, from the QL-500 to the QL-1115NWB, including the wide and the
  black/red models: [which printers, which rolls, and what has been tested](docs/printers.md).
- **Device labels**: pick a device or an entity from Home Assistant and get a label with its name, IP and MAC address
  and a QR code.
- **Scanner**: reads existing codes (QR, Data Matrix, Aztec, PDF417, EAN/UPC, Code 128 and more) at any angle, from the
  camera or a photo. Runs in the browser; no picture leaves the device.
- **For other software**: an [API and an MCP server](docs/api.md) print labels from scripts, Home Assistant
  automations and AI assistants: send a heading, text, a QR code or a barcode, and it comes out of the printer.
- **Works without a connection** once loaded; labels are saved in the browser.
- **Eight languages**: German, English, French, Italian, Spanish, Portuguese, Dutch, Japanese.

Not affiliated with Brother Industries. "Brother", "P-touch" and "QL" are trademarks of their owners.

![The editor with a Wi-Fi label: layers on the left, the label in the middle, properties on the right](docs/screenshots/editor.png)

| Templates | Device labels from Home Assistant |
|---|---|
| ![Template gallery](docs/screenshots/templates.png) | ![Pick a device, tick the details, get a label with a QR code](docs/screenshots/device-labels.png) |
| **Barcodes and QR codes** | **Printer settings** |
| ![Code dialog with the list of code types](docs/screenshots/codes.png) | ![Printer settings: the server's printers, a network printer by its address, the model](docs/screenshots/printer-settings.png) |

On a phone, also inside the Home Assistant app:

| Editor | Properties | Tools |
|---|---|---|
| ![Editor on a phone](docs/screenshots/phone-editor.png) | ![Properties panel on a phone](docs/screenshots/phone-properties.png) | ![Tools panel on a phone](docs/screenshots/phone-tools.png) |

The screenshots show sample data.

## Printers

Brother QL-500, QL-550, QL-560, QL-570, QL-580N, QL-600, QL-650TD, **QL-700**, QL-710W, QL-720NW, QL-800, QL-810W,
QL-820NWB, QL-1050, QL-1060N, QL-1100, QL-1110NWB and QL-1115NWB – over USB, LAN or Wi-Fi.

Labelwerk is developed and tested with a QL-700. The other models get the print job their documentation asks for,
checked byte for byte against the open-source project brother_ql, but have not been printed on yet.
**[The full list](docs/printers.md)** shows each model's connections and rolls, how to set up a network printer, what
is not supported yet (P-touch tape printers, other makers) and how to report a test.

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
for device labels (read-only) and takes print jobs for a printer on its machine or in the network, or passes them on
to another installation that has the printer. It also draws and prints labels on its own for other software:
[the API and the MCP server](docs/api.md).

| Variable | Meaning |
|---|---|
| `PORT` | Port to listen on (default 8080) |
| `HA_URL`, `HA_TOKEN` | Address and long-lived access token of Home Assistant; not needed as a Home Assistant app |
| `HA_PUBLIC_URL` | Optional: address of Home Assistant as phones reach it, for links in QR codes |
| `PRINTER_DEVICE` | Optional: printer device; default is the first `/dev/usb/lp*`, else the USB bus |
| `NETWORK_PRINTERS` | Optional: printers with LAN or Wi-Fi, separated by commas, each `address` or `Name=address` |
| `NETWORK_PRINTERS_ONLY` | Optional: `true` prints on no other network address than those ([details](docs/printers.md#network-printers-lan--wi-fi)) |
| `PRINT_SERVER` | Optional: address of another installation that has the printer |
| `API_TOKEN` | Optional: the label API (`/api/v1`, `/mcp`) then only answers requests that carry this token ([details](docs/api.md#who-may-use-it)) |

The server has no sign-in of its own. Inside Home Assistant it only answers the Supervisor, which checks the sign-in;
anywhere else, keep it in your own network or put a sign-in in front of it.

## Printing from other software

```sh
curl -X POST http://192.168.1.20:8080/api/v1/print \
  -H "Content-Type: application/json" \
  -d '{"title": "Router", "text": "192.168.1.1", "qr": "http://192.168.1.1"}'
```

Labelwerk lays the label out, fits it to the roll in the printer and prints it. The same is there as tools for AI
assistants (MCP) at `/mcp`. Fields, examples for Home Assistant and the rules for access:
[docs/api.md](docs/api.md).

![A label made by the API](docs/screenshots/api-label.png)

## Printer access in a container

The printer appears as `/dev/usb/lp0` once it is switched on. Passing the folder and the device class lets it be
switched on after the container has started:

```sh
docker run -d -p 8080:8080 -v /dev/usb:/dev/usb --device-cgroup-rule="c 180:* rmw" ghcr.io/z30-z30/labelwerk
```

A network printer needs none of this: enter its address under **Settings → Printer → Network printer**, or list it in
`NETWORK_PRINTERS`.

The label selected in the editor has to match the roll in the printer; otherwise the printer refuses the job.

A QL printer switches itself off after an hour without a job and then disappears from USB until its power button is
pressed. Under **Settings → Printer → Auto power-off** choose another time or **Never switch off** and press **Save in
the printer**; the value is stored in the printer, and nothing changes before that button is pressed. It works with the
printer at the server and with the printer at your own computer (WebUSB), not over the network. Brother does not
document the command for it (`ESC i U A`); it is the one Brother's own settings tool sends, and Labelwerk only ever
sends that exact read and write sequence. Checked on a QL-700.

## Development

```sh
npm install
npm run dev      # the app on http://localhost:5173
npm run server   # the server on http://localhost:8080 (the dev app passes /api on to it)
npm run build    # type check and production build into dist/, and server/core/ for the label API
npm run lint
```

The label API draws with the editor's own print code: `npm run build` bundles it, with the renderer and the font, into
`server/core/` (`vite.server.config.ts`). Without that folder the server runs, and the API answers that it is not built.

Texts live in `src/lib/i18n.ts` (German, the fallback) and `src/lib/locales/` (one file per language, loaded when used).
A new language is a new file there plus an entry in `Locale`, `LOCALE_NAMES` and `LOADERS`.

## Licence

[MIT](LICENSE)
