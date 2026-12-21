## 0.4.0

- **An API for other software:** scripts, automations and other programs can print labels without the editor. Send a
  heading, text, a QR code, a barcode or a picture to `/api/v1/print`; Labelwerk lays the label out, fits it to the roll
  in the printer and prints it. `/api/v1/preview` returns the label as a picture instead.
- **An MCP server for AI assistants** at `/mcp`, with tools to list the printers, preview a label and print it.
- **Before printing, the printer is asked** (USB) whether it is ready and which roll it holds. A label for another roll,
  an open cover or an empty roll is answered with a message instead of a red light, and the answer says whether the
  label really came out. Checked on a QL-700.
- New option **API token**: the API and the MCP server then only answer requests that carry it. Inside Home Assistant
  the API is closed to other machines until a token is set.
- How to use it, with a ready-made `rest_command` for automations:
  [Printing from other software](https://github.com/Z30-Z30/labelwerk/blob/main/docs/api.md).
- Update the installation that has the printer as well, if print jobs are passed on to another one.

## 0.3.1

- **Auto power-off, checked on a real QL-700:** the printer takes the value, reports it back and keeps it through
  status requests and print jobs. Choose **Never switch off** under **Settings → Printer → Auto power-off** and press
  **Save in the printer**; nothing is changed before that.
- The setting is now also offered in the print mode **WebUSB (direct)**, for a printer plugged into your own computer
  or Android phone.
- More careful conversation with the printer: it is asked for its status first, and only its answer to the settings
  question counts. Before, a leftover message from a finished print job could have been read as "never switch off".
- The oldest models (QL-500, QL-550, QL-650TD, QL-1050) get the form of the command that brother_ql-inventree uses for
  them (untested).

## 0.3.0

- **Network printers:** printers with LAN or Wi-Fi (QL-580N, QL-710W, QL-720NW, QL-810W, QL-820NWB, QL-1060N,
  QL-1110NWB, QL-1115NWB) can be printed on without a USB cable. Enter the printer's address under **Settings → Printer →
  Network printer**, or list printers for everybody in the new option **Network printers**.
- **All 18 QL models get their own print job:** the wide models (QL-1050 to QL-1115NWB, rolls up to 103 mm), the
  black/red models (QL-800 series with the roll DK-22251) and the QL-500 without a cutter are now handled as their
  documentation asks. Only the QL-700 has really been printed on; the list under **Settings → Printer → Supported
  printers** says so for each model.
- The print mode "Network / USB Path" is now called **Through the server**; the printer is picked from a list.
- Corrected roll numbers: DK-11234 (60 × 86 mm), DK-11240 (102 × 51 mm) and DK-11241 (102 × 152 mm) were mixed up. Saved
  labels keep their size.
- Sharper prints from screens with a high pixel density: a rounding error could repeat a single row of dots.
- Update the installation that has the printer as well, if print jobs are passed on to another one.

## 0.2.2

- **Templates by roll width:** filter the gallery by roll width or sort it by width instead of by topic. The width of
  the roll selected in the editor is marked.
- **Fit to my roll:** with this option on, every template is shown and opened scaled to the roll selected in the
  editor, so a 62 mm template can be used on a 29 mm roll. Very long layouts get small on short die-cut labels.

## 0.2.1

- The Labelwerk mark now shows at the top left and under **Settings → Info**, in place of the old "PT" badge; the browser tab icon matches it.
- **Settings → Info** shows the real version.
- Documentation rewritten step by step, with screenshots and a troubleshooting section.

## 0.2.0

- New setting **Settings → Printer → Auto power-off**: choose after how many minutes without a job the printer switches itself off, or never. The setting is stored in the printer. Brother does not document the command; it is the one Brother's own settings tool sends. Tested on a QL-700.
- Update the installation that has the printer as well, if print jobs are passed on to another one.
- Phones: the zoom buttons no longer hide behind the bottom bar, two fingers zoom and move the view, and a zoomed-in label can be scrolled.
- Phones: an open panel no longer covers the label, the tools are labelled, and the code and settings dialogs fit a narrow screen. The settings moved to the gear at the top right.

## 0.1.0

- First version as a Home Assistant app: the label editor opens inside Home Assistant and can be shown in the sidebar.
- Device labels: pick a device or an entity and get a label with its name, IP and MAC address and a QR code.
- Prints on a Brother QL plugged into the Home Assistant device, or passes print jobs on to another installation that has the printer.
- Scanner for existing codes (QR, Data Matrix, Aztec, PDF417, EAN/UPC, Code 128 and more), at any angle, from the camera or a photo.
- Eight languages: German, English, French, Italian, Spanish, Portuguese, Dutch and Japanese.
