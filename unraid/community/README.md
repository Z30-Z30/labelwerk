# Unraid templates

Templates for Unraid's Community Applications.

## Labelwerk

A label editor for Brother QL label printers, in the browser: text, pictures, barcodes and QR codes, 35 ready-made
templates, saved labels in tabs and a scanner for existing codes. Plug the printer into the server and print from
every device in the network.

![The editor with a Wi-Fi label](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/editor.png)

| Templates | Device labels from Home Assistant |
|---|---|
| ![Template gallery](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/templates.png) | ![Device label dialog](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/device-labels.png) |

The screenshots show sample data.

### Install

**From Community Applications** (once the template is listed there): open the **Apps** tab, search for **Labelwerk** and
choose **Install**.

**By hand:** open a terminal on the server and fetch the template, then **Docker → Add Container**, pick **labelwerk**
under **Template** and choose **Apply**.

```sh
wget -O /boot/config/plugins/dockerMan/templates-user/my-labelwerk.xml \
  https://raw.githubusercontent.com/Z30-Z30/unraid-templates/main/templates/labelwerk.xml
```

### Settings in the template

| Field | What to enter |
|---|---|
| Web interface | The port of the editor. 8080 is often taken on Unraid; any free port works, for example 8480. |
| Printer (USB) | Leave `/dev/usb`. The printer appears there as `lp0` once it is switched on, so it may be off when the container starts. |
| Home Assistant: address | Optional, for device labels: the address as the server reaches Home Assistant, for example `http://192.168.1.10:8123`. |
| Home Assistant: token | Optional: a long-lived access token (Home Assistant: your profile → Security). It stays on the server. |
| Extra Parameters | Leave the two `--device-cgroup-rule` entries. They let the container open USB printers (character device classes 180 and 189) and nothing else; the container is not privileged. |

### First steps

1. Plug the Brother QL into the server over USB and switch it on.
2. Open the container's **WebUI**.
3. Choose the roll that is in the printer under **Label**, make a label or open a template, and **Print**. The print
   mode **Network / USB Path** is selected by itself when the server sees the printer.

![Printer settings with the auto power-off time](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/printer-settings.png)

A QL printer switches itself off after an hour without a job and then disappears from USB. **Settings → Printer → Auto
power-off** changes that time or switches it off; the value is stored in the printer.

### With Home Assistant

- With address and token set, **Templates → Device label from Home Assistant** makes labels with a device's name, IP
  and MAC address and a QR code. Labelwerk only reads from Home Assistant.
- Home Assistant OS users can also install Labelwerk as an app with its own sidebar entry and let it print on this
  container's printer: https://github.com/Z30-Z30/labelwerk-ha-app

### Good to know

- There is no sign-in. Do not expose the port to the internet without one in front of it.
- Phones only offer "Install app" and the camera on an `https://` address; put the editor behind a reverse proxy for
  that. Without it the scanner reads codes from a photo.
- Developed and tested with a QL-700. Other QL models can be selected but have not been tested.

### When something does not work

- **The printer's light blinks red, nothing comes out:** the label selected in the editor does not match the roll.
- **"No printer was found on the server":** is the printer on? `ls /dev/usb` in the server's terminal should show `lp0`.
- **"The server is not allowed to use the printer":** the `--device-cgroup-rule` entries under Extra Parameters are missing.

Full guide, source and support: https://github.com/Z30-Z30/labelwerk ·
[installation guide](https://github.com/Z30-Z30/labelwerk/blob/main/docs/installation.md)
