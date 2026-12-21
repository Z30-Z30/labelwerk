# Labelwerk

A label editor for Brother QL label printers, inside Home Assistant: design labels with text, pictures, barcodes and
QR codes, print them, and label your Home Assistant devices.

![The editor with a Wi-Fi label](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/editor.png)

- **Device labels:** pick a device or an entity and get a label with its name, IP and MAC address and a QR code. Reads
  from Home Assistant only, never changes anything, needs no token.
- **Prints** on a Brother QL plugged into the Home Assistant device, on a network printer (LAN / Wi-Fi), or passes
  print jobs on to another installation that has the printer (option **Print server**).
- **18 printer models** from the QL-500 to the QL-1115NWB; tested with a QL-700
  ([list](https://github.com/Z30-Z30/labelwerk/blob/main/docs/printers.md)).
- **Prints from automations:** an API (and an MCP server for AI assistants) takes a heading, text, a QR code or a
  barcode and prints the label ([how](https://github.com/Z30-Z30/labelwerk/blob/main/docs/api.md)).
- **35 templates**, saved labels in tabs, a scanner for existing codes, more than 80 code types.
- **Works on a phone**, also in the Home Assistant app.
- German, English, French, Italian, Spanish, Portuguese, Dutch and Japanese.

![Pick a device, tick the details, get a label with a QR code](https://raw.githubusercontent.com/Z30-Z30/labelwerk/main/docs/screenshots/device-labels.png)

Set-up, options and troubleshooting are on the **Documentation** tab.

Not affiliated with Brother Industries.
