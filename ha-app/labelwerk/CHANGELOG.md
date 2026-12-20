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
