# Installing Labelwerk

Labelwerk is one container image, `ghcr.io/z30-z30/labelwerk` (amd64 and arm64). It runs in three places, and the
steps differ only in how the container is started:

- [Home Assistant](#home-assistant) (OS or Supervised), as an app with its own sidebar entry
- [Unraid](#unraid), from a template
- [Docker](#docker) on any Linux machine, NAS or Raspberry Pi

After that: [first label](#first-label), [printing](#printing), [device labels](#device-labels-from-home-assistant),
[phones](#on-a-phone), [updating](#updating) and [when something does not work](#when-something-does-not-work).

## What you need

- A Brother QL label printer, connected by USB or, for the models that have it, by LAN or Wi-Fi. Labelwerk is
  developed and tested with a **QL-700**. The other QL models from the QL-500 to the QL-1115NWB get the print job
  their documentation asks for, but have not been printed on yet: see the [list of printers](printers.md).
- A roll that the editor knows: the common DK die-cut labels and DK continuous rolls are in the list, and custom
  sizes can be entered.
- For printing from every device in the network: a machine that is always on and runs Labelwerk (the Home Assistant
  device, an Unraid server, a NAS, a Raspberry Pi). A USB printer is plugged into it; a network printer only has to
  be reachable from it.

No printer server software, driver or CUPS is needed: Labelwerk talks to the printer itself.

## Home Assistant

Needs Home Assistant OS or Supervised on amd64 or aarch64.

1. Open **Settings → Apps → App store → ⋮ → Repositories**, add `https://github.com/Z30-Z30/labelwerk-ha-app` and close
   the dialog. Or use this link:
   [add the repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FZ30-Z30%2Flabelwerk-ha-app).
2. Find **Labelwerk** in the store (if it is missing: **⋮ → Check for updates**) and choose **Install**.
3. On the app's page turn on **Show in sidebar**, then **Start**.
4. Open **Labelwerk** in the sidebar.

There is nothing else to set up when the printer is plugged into the Home Assistant device: switch it on and print.
Device labels work without a token; the app reads devices through the Supervisor and never changes anything.

**The printer is plugged into another machine** (for example an Unraid server that runs Labelwerk as a container, see
below): open the app's **Configuration** tab, enter that installation's address under **Print server**, for example
`http://192.168.1.20:8080`, save and restart the app. Print jobs and printer settings are then passed on to it.

| Option | Default | Meaning |
|---|---|---|
| Print server | empty | Address of another Labelwerk installation that has the printer. Empty: the printer is on the Home Assistant device. |
| Network printers | empty | Printers with LAN or Wi-Fi, separated by commas, each `address` or `Name=address`, for example `Office=192.168.1.50`. They appear in the app's printer list. A single printer can also be entered in the app itself. |
| Direct access | off | Also answer on the port set under **Network**, without a sign-in. Leave it off unless you need the editor outside Home Assistant. |
| API token | empty | For other software that prints through [the API or the MCP server](api.md): each request has to carry this token. Empty: the API answers nobody but Home Assistant itself. |

## Unraid

**From Community Applications** (once the template is listed there): open the **Apps** tab, search for **Labelwerk** and
choose **Install**.

**By hand**, any time: open a terminal on the server (the `>_` icon) and fetch the template:

```sh
wget -O /boot/config/plugins/dockerMan/templates-user/my-labelwerk.xml \
  https://raw.githubusercontent.com/Z30-Z30/unraid-templates/main/templates/labelwerk.xml
```

Then **Docker → Add Container**, pick **labelwerk** under **Template** and choose **Apply**.

In the template:

| Field | What to enter |
|---|---|
| Web interface | The port of the editor. 8080 is often taken on Unraid; any free port works, for example 8480. |
| Printer (USB) | Leave `/dev/usb`. The printer appears there as `lp0` once it is switched on. |
| Home Assistant: address / token | Optional, for device labels. See [device labels](#device-labels-from-home-assistant). |
| Extra Parameters | Leave the two `--device-cgroup-rule` entries: they let the container open USB printers and nothing else. The container is not privileged. |

Open the editor with the container's **WebUI** entry, or at `http://<server>:<port>`.

## Docker

```sh
docker run -d --name labelwerk --restart unless-stopped \
  -p 8080:8080 \
  -v /dev/usb:/dev/usb --device-cgroup-rule="c 180:* rmw" \
  ghcr.io/z30-z30/labelwerk:latest
```

Or with Compose:

```yaml
services:
  labelwerk:
    image: ghcr.io/z30-z30/labelwerk:latest
    container_name: labelwerk
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      HA_URL: ""        # optional, for device labels: http://homeassistant.local:8123
      HA_TOKEN: ""      # optional: a long-lived access token
    volumes:
      - /dev/usb:/dev/usb
    device_cgroup_rules:
      - "c 180:* rmw"   # USB printers (/dev/usb/lp*)
```

Then open `http://<address-of-the-machine>:8080`.

`/dev/usb` is passed in as a folder on purpose: the printer may be off when the container starts and can be switched
on and off later. If the machine does not create `/dev/usb/lp0` (see
[below](#the-server-finds-no-printer)), pass the USB bus instead: `-v /dev/bus/usb:/dev/bus/usb
--device-cgroup-rule="c 189:* rmw"`.

| Variable | Meaning |
|---|---|
| `PORT` | Port to listen on inside the container (default 8080) |
| `HA_URL`, `HA_TOKEN` | Address and long-lived access token of Home Assistant, for device labels |
| `HA_PUBLIC_URL` | Optional: address of Home Assistant as phones reach it, for links in QR codes |
| `PRINTER_DEVICE` | Optional: a fixed printer device; default is the first `/dev/usb/lp*`, else the USB bus |
| `NETWORK_PRINTERS` | Optional: printers with LAN or Wi-Fi, separated by commas, each `address` or `Name=address`, for example `Office=192.168.1.50` |
| `NETWORK_PRINTERS_ONLY` | Optional: `true` prints on no other network address than those |
| `PRINT_SERVER` | Optional: address of another Labelwerk installation that has the printer |
| `API_TOKEN` | Optional: [the API and the MCP server](api.md) then only answer requests that carry this token |

**There is no sign-in.** Everyone who reaches the port can open the editor, read the Home Assistant device list (if a
token is set) and print. Keep it in your own network, or put a reverse proxy with a sign-in in front of it.

## First label

1. Choose the roll that is in the printer under **Label**. This matters: the printer refuses a job for another roll.
2. Start from **Templates**, or add text, a code, a picture or a shape from the toolbar. The gallery can be filtered
   and sorted by roll width; **Fit to my roll** scales every template to the roll you selected.
3. Select an element to change it under **Properties**; drag it on the label to move it.
4. **Print**.

Everything you make is saved automatically, in the browser, and stays under **My labels**. Each label opens in its own
tab. Labels are stored on the device you made them on; they are not synchronised between devices.

## Printing

Under **Settings → Printer** there are three ways to print:

| Mode | When |
|---|---|
| **Through the server** | The printer is plugged into the machine that runs Labelwerk (USB), or it is a network printer (LAN / Wi-Fi) that this machine reaches. Works from every device and browser. Selected automatically when the server finds a printer, and always inside Home Assistant. |
| **WebUSB (direct)** | The printer is plugged into the computer or Android phone you are sitting at. Needs Chrome, Edge or another Chromium browser and an `https://` or `localhost` address. Not available in Firefox, Safari or on iPhones. |
| **System** | Sends the label to the printer dialog of your operating system, for a printer set up there. |

**Search for printers** lists what the server sees; **Test Connection** checks that the server answers. A USB printer
reports its model by itself.

**Network printer.** For a printer with LAN or Wi-Fi, enter its address under **Network printer (LAN / Wi-Fi)**, for
example `192.168.1.50`, choose **Check**, then **Use**, and select the printer's **Model** below – a network printer
does not report it. No USB cable and no extra container setting is needed; the server sends to the printer's port 9100.
More, also about listing printers for everybody: [Network printers](printers.md#network-printers-lan--wi-fi).

**Auto power-off.** A QL printer switches itself off after an hour without a job and then disappears from USB until
someone presses its power button. Under **Settings → Printer → Auto power-off** choose another time or **Never switch
off**, then **Save in the printer**. Nothing is changed before that button is pressed; afterwards the list shows what
the printer itself reports back. The value is stored in the printer, so it has to be set only once.

- The setting is offered in the print mode **Through the server** (USB printer at the server) and in the print mode
  **WebUSB (direct)** (printer at your own computer or Android phone, once it is connected). It is not available for
  network printers.
- If the printer still switches itself off, open the setting again: it always shows what the printer has stored.
- Brother does not document the command for this; it is the one Brother's own settings tool sends, and Labelwerk only
  ever sends that exact read and write sequence.
- Checked on a QL-700: the printer takes the value, reports it back and keeps it through status requests and print
  jobs. Other models are untested; the oldest ones (QL-500, QL-550, QL-650TD, QL-1050) get the slightly different
  form of the command that the open-source project brother_ql-inventree uses for them.

## Device labels from Home Assistant

**Templates → Device label from Home Assistant** lists devices and entities. Search by name, entity ID, IP or MAC
address, tick what should be on the label and choose what the QR code holds: the details as text, a link to the
device's page in Home Assistant, or a link to the device's own web interface.

- **As a Home Assistant app** this works at once.
- **As a container** it needs `HA_URL` and `HA_TOKEN`. Create the token in Home Assistant: your profile (bottom left)
  **→ Security → Long-lived access tokens → Create token**. The token stays on the server; the browser never gets it.

Labelwerk only reads from Home Assistant.

## Printing from other software

Scripts, Home Assistant automations and AI assistants can print without the editor: they send a heading, text, a QR
code or a barcode to the server's API, and Labelwerk lays the label out for the roll in the printer.

```sh
curl -X POST http://192.168.1.20:8080/api/v1/print \
  -H "Content-Type: application/json" \
  -d '{"title": "Flour", "text": "Type 550"}'
```

All fields, a ready-made `rest_command` for Home Assistant, the MCP server for AI assistants and the API token are
described in [Printing from other software](api.md).

## On a phone

The editor adapts to small screens: tools, layers, properties and label settings open as panels from the bar at the
bottom, two fingers zoom and move the view.

- **Inside the Home Assistant app** it simply opens from the sidebar.
- **As its own app** ("Install app" / "Add to Home screen") and for the **camera scanner**, browsers require an
  `https://` address. Put the editor behind a reverse proxy with a certificate for that. Without it the scanner still
  reads codes from a photo.
- Once loaded, the editor also works without a connection; printing needs the connection again.

## Updating

- **Home Assistant:** updates show up under **Settings**; or open the app's page and choose **Update**. Home Assistant
  can keep a backup of the previous version.
- **Unraid:** **Docker → Check for Updates**, then **apply update** next to the container.
- **Docker:** `docker pull ghcr.io/z30-z30/labelwerk:latest`, then recreate the container (`docker compose up -d`).

If Home Assistant passes print jobs on to another installation, update both.

## When something does not work

### The printer's light blinks red and nothing comes out

The label selected in the editor does not match the roll in the printer, or the roll is empty or the cover is open.
Select the roll that is really in the printer (the DK number is printed on the roll's core), press the printer's feed
button once and print again.

### The server finds no printer

- Is the printer switched on? After an hour without a job it switches itself off (see **Auto power-off** above).
- On the machine itself, `ls /dev/usb` should show `lp0` while the printer is on. If it shows nothing, the kernel
  module `usblp` is missing or not loaded (`modprobe usblp`); or pass the USB bus to the container instead, as
  described under [Docker](#docker).
- Is `/dev/usb` passed into the container, together with the `--device-cgroup-rule` entry?

### The network printer does not answer

- **Check** under **Settings → Printer → Network printer** tells whether the *server* reaches the printer; your phone
  reaching it is not enough.
- Is the address still right? Give the printer a fixed address in the router.
- Is the printer switched on, and in the same network as the server (not in a guest network)?
- Nothing prints although the job was sent: the **Model** or the roll under **Label** does not match the printer.

### "The server is not allowed to use the printer"

The container has the device but not the right to use it: the `--device-cgroup-rule="c 180:* rmw"` entry is missing
(or `c 189:* rmw` when the USB bus is passed in).

### Home Assistant: printing fails although the printer is on another machine

Check the address under **Configuration → Print server**: it has to be reachable from the Home Assistant device, with
`http://` and the port, and the app needs a restart after a change. The app's **Log** tab shows where jobs are passed
on to.

### Device labels: "Home Assistant is not set up" or no devices

As a container: `HA_URL` has to be the address as the *server* reaches Home Assistant, and `HA_TOKEN` a valid
long-lived access token. As a Home Assistant app there is nothing to set.

### WebUSB shows no printer

Use a Chromium browser on a computer or Android phone, on an `https://` or `localhost` address. On Windows the
printer's Brother driver can hold the device; print through the server instead.

Still stuck? Open an issue: https://github.com/Z30-Z30/labelwerk/issues
