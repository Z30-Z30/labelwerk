# Printing from other software: the API and the MCP server

Labelwerk's server can make and print labels without the editor. Other software sends a short description of the
label (a heading, some text, a QR code, a barcode or a picture) and Labelwerk lays it out, fits it to the roll in the
printer and prints it.

- **The API** (`/api/v1`) is plain HTTP with JSON: for scripts, Home Assistant automations, shop and inventory
  systems, anything that can send a web request.
- **The MCP server** (`/mcp`) offers the same as tools for AI assistants (Model Context Protocol).

Both are part of the server, so they are there in every installation: Docker, Unraid and the Home Assistant app. The
editor is not needed for them and does not have to be open.

![A label made by the API: QR code, heading, two lines of text, barcode](screenshots/api-label.png)

For labels with a free layout (several pictures, shapes, rotated text, your own fonts) use the editor. The API makes
the common kinds of label well, not every kind.

- [A first label](#a-first-label)
- [What a label can consist of](#what-a-label-can-consist-of)
- [The addresses](#the-addresses)
- [When something is wrong](#when-something-is-wrong)
- [Who may use it](#who-may-use-it)
- [From Home Assistant](#from-home-assistant)
- [For AI assistants (MCP)](#for-ai-assistants-mcp)
- [Good to know](#good-to-know)

## A first label

Replace `192.168.1.20:8080` with the address you open the editor at.

```sh
curl -X POST http://192.168.1.20:8080/api/v1/print \
  -H "Content-Type: application/json" \
  -d '{"title": "Flour", "text": "Type 550\nopened 21 Dec"}'
```

```json
{
  "ok": true,
  "outcome": "printed",
  "copies": 1,
  "printer": { "id": "/dev/usb/lp0", "name": "QL-700" },
  "label": {
    "roll": { "id": "dk-22205", "name": "DK-22205", "kind": "continuous", "widthMm": 62, "lengthMm": null, "blackAndRed": false },
    "model": "ql-700", "widthMm": 62, "lengthMm": 55.2, "direction": "along", "fontSizeMm": 12
  }
}
```

Nothing but the content was given: Labelwerk took the first printer, asked it which roll it holds, and chose a font
size and a length that fit.

To see a label without printing it, send the same to `/api/v1/preview` and get a picture:

```sh
curl -X POST http://192.168.1.20:8080/api/v1/preview \
  -H "Content-Type: application/json" \
  -d '{"title": "Router", "text": "192.168.1.1", "qr": "http://192.168.1.1"}' \
  -o label.png
```

The picture is made from the print data itself: every dot in it is a dot the printer would set. Light grey marks the
edges of the label the printer cannot reach.

## What a label can consist of

Every field is optional, but a label needs at least one of `title`, `text`, `qr`, `barcode` and `image`.

| Field | What it is |
|---|---|
| `title` | Heading, printed bold. |
| `text` | Text under the heading, or the only text. |
| `qr` | Content of a QR code: a link, Wi-Fi access (`WIFI:T:WPA;S:name;P:password;;`), any text. It stands left of the text. |
| `barcode` | Content of a barcode, printed below everything else, with its text underneath. |
| `barcodeType` | `code128` (default), `ean13`, `ean8`, `upca`, `code39`, `interleaved2of5` or `itf14`. |
| `image` | A picture as base64 or as a `data:` URI: PNG, JPEG, GIF, WebP or SVG. It takes the place of the QR code. |
| `dither` | `true` prints the picture with a dot pattern for shades of grey, for photos. Default `false`: right for logos and line art. |
| `copies` | How many labels to print, 1 to 50. Default 1. Not for the preview. |
| `roll` | The roll the label is for, for example `dk-22205` ([list](#get-apiv1rolls)). Default `auto`: the roll in the printer. |
| `lengthMm` | Length of the label in mm, on continuous rolls only. Default: as long as the content needs. |
| `direction` | `along`: the text runs along the tape. `across`: the text runs across the tape, which makes short labels on a wide roll. Default `auto`: along, except on die-cut labels that are wider than long. |
| `align` | `left`, `center` or `right`. Default: centred, or left next to a QR code or picture. |
| `bold` | `true` prints the text bold as well. |
| `fontSizeMm` | Font size of the heading in mm; text under a heading is a little smaller. Default: as large as fits, on a label of free length at most 12 mm. |
| `codeSizeMm` | Edge length of the QR code, or height of the picture, in mm. Default: as large as fits. |
| `marginMm` | Free border inside the printable area. Default 1.5. |
| `printer` | Which printer: an `id` or a name from [the list of printers](#get-apiv1printers). Default `auto`: the first one. |
| `model` | The printer model, for example `ql-820nwb`. Only needed for network printers; a USB printer says which model it is. |

**Lines.** Text is not wrapped by itself. Put a line break (`\n` in JSON) where a new line should start.

**Nothing runs over the edge.** If text is too wide or too high for the label, it is made smaller, also when
`fontSizeMm` asks for more. If it would get smaller than 1 mm, the request is refused.

**Which characters.** The label font is Inter: Latin (with all European accents and Vietnamese), Greek and Cyrillic
script, and many signs and arrows (`→ ✓ ★ € ° ± × ½ …`). A request with other characters, such as Chinese or Japanese
ones or emoji, is refused with the code `unsupported-characters`: they would come out as empty boxes. Send such text
as a picture.

**Black and red.** On a black/red printer with the roll DK-22251, name the roll (`"roll": "dk-22251"`): the printer
does not report the colour of its roll. Clearly red parts of a picture are then printed red; text is black.

## The addresses

### `GET /api/v1`

What this is: name, version, whether a token is needed, the addresses, and the fields of a label as JSON Schema.

### `GET /api/v1/printers`

```json
{
  "printers": [
    { "id": "/dev/usb/lp0", "name": "QL-700", "connection": "usb", "model": "ql-700", "ready": true, "problems": [],
      "roll": { "id": "dk-22205", "name": "DK-22205", "kind": "continuous", "widthMm": 62, "lengthMm": null, "blackAndRed": false } },
    { "id": "tcp://192.168.1.50", "name": "Office", "connection": "network", "model": null,
      "note": "This printer cannot be asked which roll it holds: name \"roll\" and \"model\" when printing on it." }
  ]
}
```

A USB printer is asked each time, so `roll`, `ready` and `problems` (cover open, no roll, …) are current. A printer
that is switched off is not in the list.

### `GET /api/v1/rolls`

The rolls Labelwerk knows, each with its `id`, its kind (`continuous` or `die-cut`) and its size.
`?model=ql-700` gives only those a model takes.

### `GET /api/v1/models`

The 18 printer models, with the widest roll each takes and whether Labelwerk has really printed on it.

### `POST /api/v1/preview`

Takes a label, returns a PNG. What was decided (roll, length, font size) is in the header `X-Labelwerk-Label` as
JSON. With `?format=json` the answer is JSON instead, with the picture as base64 in `image`.

Named with `roll` and `model`, a preview needs no printer at all.

### `POST /api/v1/print`

Takes a label, prints it and answers when the printer is done.

- `"outcome": "printed"`: the printer reported that every label came out.
- `"outcome": "sent"`: the printer got the label and does not say more. That is always so for network printers.

Before it prints on a USB printer, Labelwerk asks the printer whether it is ready and which roll it holds. A label
for another roll, an open cover or an empty roll is refused with a message, instead of a red light on the printer.

## When something is wrong

Errors come as JSON with a sentence for people and a code for programs:

```json
{ "error": "The printer holds a continuous roll of 62 mm, not DK-11201. Leave \"roll\" out to print on the roll that is in the printer.", "code": "wrong-roll" }
```

| Status | Codes | Meaning |
|---|---|---|
| 400 | `bad-request`, `bad-json`, `bad-image`, `bad-code`, `unknown-roll`, `unknown-model`, `unknown-printer`, `unsupported-characters`, `too-small`, `too-long`, `roll-not-for-model`, `model-needed`, `roll-needed`, `wrong-model` | Something in the request has to change. The sentence says what. |
| 401 | `token` | The API token is missing or wrong. |
| 403 | `token-needed`, `cross-origin` | The API is not open from here, see [Who may use it](#who-may-use-it). |
| 409 | `printer-not-ready`, `no-roll`, `wrong-roll`, `unknown-roll` | The printer cannot print this right now. `problems` lists what it reports. |
| 415 | `not-json` | The header `Content-Type: application/json` is missing. |
| 502 | `print-failed`, `print-server` | The printer stopped while printing (`printed` says how many labels came out), or the installation that has the printer cannot be reached. |
| 503 | `no-printer`, `no-answer` | No printer found, or it does not answer. Is it switched on? |

## Who may use it

**Without a token** the API is as open as the editor: whoever reaches the server can print. That is fine in a home
network and for trying it out.

**With a token** the API only answers requests that carry it. Set the environment variable `API_TOKEN` (Docker), the
field **API token** (Unraid template) or the option **API token** (Home Assistant app) to a long random text, and
send it with every request:

```sh
curl http://192.168.1.20:8080/api/v1/printers -H "Authorization: Bearer YOUR-TOKEN"
```

`X-API-Key: YOUR-TOKEN` works as well. The token protects the API and the MCP server, not the editor.

**Inside Home Assistant** the app answers nobody but Home Assistant itself, and so does the API, until you set an
API token (or switch on **Direct access**, which opens the editor without a sign-in too). With a token:

- Home Assistant's own automations reach the API at `http://<hostname>:8080`. The hostname is on the app's **Info**
  tab; it looks like `a1b2c3d4-labelwerk`.
- Other machines reach it once you give the port a number on the app's **Configuration** tab under **Network**, for
  example 8480: `http://<address of Home Assistant>:8480`. The editor stays closed on that port.

**If print jobs are passed on to another installation** (`PRINT_SERVER`, the option **Print server**), API requests
are passed on as well, token included. Use the same token on both, or send your requests straight to the installation
that has the printer. That one needs Labelwerk 0.4.0 or newer.

The API does not take requests that a web page on another site makes through somebody's browser.

Requests are sent unencrypted unless you put a reverse proxy with HTTPS in front of Labelwerk. Do not open the port
to the internet.

## From Home Assistant

A [`rest_command`](https://www.home-assistant.io/integrations/rest_command/) in `configuration.yaml` turns the API
into an action that automations, scripts and buttons can call:

```yaml
rest_command:
  print_label:
    url: http://192.168.1.20:8080/api/v1/print
    method: post
    content_type: application/json
    headers:
      Authorization: !secret labelwerk_token   # in secrets.yaml:  labelwerk_token: "Bearer YOUR-TOKEN"
    payload: >-
      {{ {
        "title": title | default(""),
        "text": text | default(""),
        "qr": qr | default(""),
        "copies": copies | default(1)
      } | to_json }}
```

Leave the `headers` out if no token is set. Then, for example, a label for the freezer whenever a button on the
dashboard is pressed:

```yaml
action:
  - action: rest_command.print_label
    data:
      title: "{{ states('input_text.freezer_label') }}"
      text: "frozen {{ now().strftime('%-d %b %Y') }}"
    response_variable: result
  - if: "{{ result.status != 200 }}"
    then:
      - action: persistent_notification.create
        data:
          title: Label not printed
          message: "{{ result.content.error }}"
```

The message is the printer's own: "The cover is open", "There is no roll in the printer".

## For AI assistants (MCP)

The MCP server is at `/mcp` of the same address and speaks the "Streamable HTTP" transport. It has four tools:

| Tool | What it does |
|---|---|
| `list_printers` | The printers, whether each is ready and which roll it holds |
| `list_label_rolls` | The rolls Labelwerk knows |
| `preview_label` | Draws a label and returns it as a picture; prints nothing |
| `print_label` | Draws a label and prints it |

The label tools take the same fields as the API.

In Claude Code:

```sh
claude mcp add --transport http labelwerk http://192.168.1.20:8080/mcp --header "Authorization: Bearer YOUR-TOKEN"
```

In clients that are set up with a JSON file, the entry looks like this (the exact form differs a little between
clients):

```json
{
  "mcpServers": {
    "labelwerk": {
      "type": "http",
      "url": "http://192.168.1.20:8080/mcp",
      "headers": { "Authorization": "Bearer YOUR-TOKEN" }
    }
  }
}
```

Then ask for what you want: "Print a label for the jar: plum jam, December 2026" or "Make a label with a QR code for
the guest Wi-Fi and show it to me first".

The client has to reach Labelwerk in your network, so this is for assistants that run on your own computer.
Assistants that run on the provider's servers can only reach an address on the internet; think twice before giving a
printer one.

An assistant with this tool can use up your labels. Most clients ask before each call of a tool; keep that on for
`print_label` if you would like to see what is printed first.

## Good to know

- One request is one kind of label. For a batch (twenty different jars), send twenty requests, one after the other.
- Labels on continuous rolls are cut after each label, as in the editor.
- The longest label of free length is 300 mm. Name `lengthMm` for more, up to 1000 mm.
- A QR code is drawn with whole printer dots per module so that it stays sharp. If its content is too much for the
  label, the request is refused; if it only just fits, the answer carries a `warnings` entry.
- A network printer cannot be asked for its roll or its model. Name `roll` and `model` in every request to it.
- Checked on a QL-700 over USB: asking for the roll, printing, and the printer's report that the label came out. The
  other models get the same print job the editor makes for them; see [the list of printers](printers.md).
