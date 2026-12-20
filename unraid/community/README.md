# Unraid templates

Templates for Unraid's Community Applications.

## Labelwerk

A label editor for Brother QL label printers, in the browser: text, pictures, barcodes and QR codes, 35 ready-made
templates, saved labels in tabs and a scanner for existing codes.

- Plug the printer into the server over USB and print from any device in the network. The printer may be switched on
  after the container has started.
- With Home Assistant (address and a long-lived access token) the editor makes device labels: pick a device or an
  entity and get a label with its name, IP and MAC address and a QR code.
- There is no sign-in. Do not expose the port to the internet without one in front of it.
- Phones only offer "Install app" and the camera on an `https://` address; put the editor behind a reverse proxy for that.

The two `--device-cgroup-rule` entries under "Extra Parameters" let the container open USB printers (character device
classes 180 and 189) and nothing else; the container is not privileged.

Project and support: https://github.com/Z30-Z30/labelwerk
