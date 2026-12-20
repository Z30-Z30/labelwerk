# Labelwerk

A label editor for Brother QL label printers: text, pictures, barcodes and QR codes, 35 ready-made templates, and
labels for your Home Assistant devices.

## First start

1. Start the app and choose **Open Web UI**. Turn on **Show in sidebar** to keep the editor in the menu on the left.
2. There is no separate sign-in: the editor is only reachable through Home Assistant, which checks who you are.

## Device labels

Open **Templates → Device label from Home Assistant**, search for a device or an entity (by name, entity ID, IP or MAC
address) and tick what should be on the label. The QR code holds either those details as text, a link to the device's
page in Home Assistant, or a link to the device's own web interface. The layout follows the label you have selected in
the editor; on small and round labels only the code is printed.

The editor reads devices, entities and areas from Home Assistant and never changes anything there. No access token is
needed.

## Where the printer is

**Plugged into the Home Assistant device:** nothing to set up. Switch the printer on; in the editor the print mode
**Network** is already selected.

**Plugged into another machine** (for example a NAS running the editor's Docker container): enter that installation's
address under **Configuration → Print server**, for example `http://192.168.1.20:8080`, and restart the app. Print jobs
are then passed on to it.

The printer switches itself off after an hour without a job (factory setting) and then stays invisible until someone
presses its power button. Change that under **Settings → Printer → Auto power-off** in the editor; the setting is
stored in the printer.

In both cases the editor cannot see which roll is in the printer: the label selected in the editor has to match the
roll, otherwise the printer refuses the job (red light).

## Options

| Option | Default | Meaning |
|---|---|---|
| `print_server` | empty | Address of another installation of the editor that has the printer. Empty: the printer is plugged into the Home Assistant device. |
| `direct_access` | off | Also answer on the port set under **Network**. That address has no sign-in: everyone in your network can open the editor, read the device list and print. |

## Your labels

Labels you make are saved automatically, in the browser or app you use, on that device. They are not part of Home
Assistant backups and do not follow you to another device.

## Limits

- The camera scanner depends on what your browser or the Home Assistant app allows inside an embedded page. Where the
  camera is not available, the scanner reads a photo of the code instead.
- Printing straight from the browser over USB (WebUSB) does not work inside Home Assistant; print through the server as
  described above.

## Language

The editor speaks German, English, French, Italian, Spanish, Portuguese, Dutch and Japanese. It starts in your
browser's language; change it under **Settings → General**.
