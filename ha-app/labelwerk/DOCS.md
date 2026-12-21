# Labelwerk

A label editor for Brother QL label printers: text, pictures, barcodes and QR codes, 35 ready-made templates, and
labels for your Home Assistant devices. It prints on 18 models from the QL-500 to the QL-1115NWB, over USB, LAN or
Wi-Fi: [list of printers and rolls](https://github.com/Z30-Z30/labelwerk/blob/main/docs/printers.md).

## Set-up

1. Install the app and turn on **Show in sidebar** on its page.
2. **Start** it and open **Labelwerk** in the sidebar.
3. Plug the printer in (see [Where the printer is](#where-the-printer-is)) and switch it on.

There is no separate sign-in: the editor is only reachable through Home Assistant, which checks who you are.

## Where the printer is

**Plugged into the Home Assistant device:** nothing to set up. Switch the printer on; in the editor the print mode
**Through the server** is already selected.

**In the network (a model with LAN or Wi-Fi):** no cable is needed. In the editor open **Settings → Printer**, enter the
printer's address under **Network printer (LAN / Wi-Fi)**, for example `192.168.1.50`, choose **Check** and **Use**,
and select the printer's **Model** – a network printer does not report it. Give the printer a fixed address in your
router. To offer printers to everybody without typing addresses, list them under **Configuration → Network printers**.

**Plugged into another machine** (for example a NAS or an Unraid server running Labelwerk as a Docker container):

1. Install Labelwerk there as well and check that it prints from its own page
   ([how to](https://github.com/Z30-Z30/labelwerk/blob/main/docs/installation.md)).
2. Here, open the **Configuration** tab and enter that installation's address under **Print server**, for example
   `http://192.168.1.20:8080`. It has to be reachable from the Home Assistant device.
3. Save and restart the app. The **Log** tab then says where print jobs are passed on to.

Keep both installations on the same version.

## The first label

1. Choose the roll that is in the printer under **Label**. The editor cannot see which roll is loaded; if the two do
   not match, the printer refuses the job and its light blinks red.
2. Start from **Templates**, or add text, a code, a picture or a shape.
3. **Print**.

![Template gallery](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/templates.png)

## Device labels

Open **Templates → Device label from Home Assistant**, search for a device or an entity (by name, entity ID, IP or MAC
address) and tick what should be on the label. The QR code holds either those details as text, a link to the device's
page in Home Assistant, or a link to the device's own web interface. The layout follows the label you have selected in
the editor; on small and round labels only the code is printed.

The editor reads devices, entities and areas from Home Assistant and never changes anything there. No access token is
needed.

![Device label dialog](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/device-labels.png)

## The printer switches itself off

A QL printer switches itself off after an hour without a job (factory setting) and then stays invisible until someone
presses its power button. In the editor open **Settings → Printer → Auto power-off**, choose another time or **Never
switch off** and then **Save in the printer**. Nothing is changed before that button is pressed; afterwards the list
shows what the printer reports back. The value is stored in the printer, so it has to be set only once. Brother does
not document the command for this; it is the one Brother's own settings tool sends. Checked on a QL-700.

This works over USB only: with the printer at the server, or at your own computer in the print mode **WebUSB
(direct)**. If the printer still switches itself off, open the setting again: it shows what the printer has stored.

![Printer settings: the server's printers, a network printer by its address, the model](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/printer-settings.png)

## On a phone

The editor works in the Home Assistant app: tools, layers, properties and label settings open as panels from the bar
at the bottom, two fingers zoom and move the view, and the settings are behind the gear at the top right.

| Editor | Properties |
|---|---|
| ![Editor on a phone](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/phone-editor.png) | ![Properties panel on a phone](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/phone-properties.png) |

## Options

| Option | Default | Meaning |
|---|---|---|
| `print_server` | empty | Address of another installation of the editor that has the printer. Empty: the printer is plugged into the Home Assistant device. |
| `network_printers` | empty | Printers with LAN or Wi-Fi, separated by commas, each `address` or `Name=address`, for example `Office=192.168.1.50`. |
| `direct_access` | off | Also answer on the port set under **Network**. That address has no sign-in: everyone in your network can open the editor, read the device list and print. |
| `api_token` | empty | For other software that prints labels through the API or the MCP server: each request has to carry this token. Empty: the API answers nobody but Home Assistant itself. |

## Printing from automations and other software

Labelwerk can print without the editor: an automation, a script or an AI assistant sends a heading, text, a QR code
or a barcode, and Labelwerk lays the label out for the roll in the printer.

1. On the **Configuration** tab, set **API token** to a long random text and restart the app.
2. Look up the app's **Hostname** on the **Info** tab (it looks like `a1b2c3d4-labelwerk`).
3. Add this to `configuration.yaml`, and the token to `secrets.yaml` as `labelwerk_token: "Bearer YOUR-TOKEN"`:

```yaml
rest_command:
  print_label:
    url: http://a1b2c3d4-labelwerk:8080/api/v1/print
    method: post
    content_type: application/json
    headers:
      Authorization: !secret labelwerk_token
    payload: >-
      {{ {"title": title | default(""), "text": text | default(""), "qr": qr | default("")} | to_json }}
```

After a restart of Home Assistant, the action `rest_command.print_label` prints a label:

```yaml
action: rest_command.print_label
data:
  title: Plum jam
  text: December 2026
```

Other machines in your network reach the API once the port has a number under **Network** on the **Configuration**
tab; the editor stays closed on that port. With a **Print server** set, API requests are passed on to it like print
jobs: use the same token there, and Labelwerk 0.4.0 or newer.

All fields, the answers and the MCP server for AI assistants:
[Printing from other software](https://github.com/Z30-Z30/labelwerk/blob/main/docs/api.md).

## Your labels

Labels you make are saved automatically, in the browser or app you use, on that device. They are not part of Home
Assistant backups and do not follow you to another device.

## When something does not work

- **The printer's light blinks red, nothing comes out:** the label selected in the editor does not match the roll, the
  roll is empty or the cover is open. Select the right roll, press the feed button once and print again.
- **"No printer was found on the server":** the printer is off (see above) or not plugged into the machine the print jobs
  go to. With a print server set, look at that machine.
- **Printing fails with a print server set:** check the address (with `http://` and the port) and restart the app
  after changing it.
- **The app looks old after an update:** close the Home Assistant app completely and open it again.

## Limits

- The camera scanner depends on what your browser or the Home Assistant app allows inside an embedded page. Where the
  camera is not available, the scanner reads a photo of the code instead.
- Printing straight from the browser over USB (WebUSB) does not work inside Home Assistant; print through the server as
  described above.
- Developed and tested with a QL-700. The other 17 QL models get the print job their documentation asks for, but
  nobody has printed on them with Labelwerk yet; reports are welcome.

## Language

The editor speaks German, English, French, Italian, Spanish, Portuguese, Dutch and Japanese. It starts in your
browser's language; change it under **Settings → General**.

Source, issues and the Docker and Unraid variants: https://github.com/Z30-Z30/labelwerk
