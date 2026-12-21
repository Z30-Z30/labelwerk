# Supported printers

Labelwerk prints on the label printers of Brother's **QL series**. It talks to the printer itself, in the printer's own
raster language: no driver, no CUPS and no software from Brother is needed.

The goal is an open label editor for label printers in general. This page says honestly where that stands today:
which printers get a print job made for them, which of those have really been printed on, and what is not supported
yet. [Reports from people who own one of the untested models](#help-to-test-a-model) are what moves a line of the table
from "untested" to "tested".

## Models

| Model | Rolls up to | USB | LAN | Wi-Fi | Notes | Status |
|---|---|:-:|:-:|:-:|---|---|
| Brother QL-500 | 62 mm | ✓ | – | – | no automatic cutter | untested |
| Brother QL-550 | 62 mm | ✓ | – | – |  | untested |
| Brother QL-560 | 62 mm | ✓ | – | – |  | untested |
| Brother QL-570 | 62 mm | ✓ | – | – |  | untested |
| Brother QL-580N | 62 mm | ✓ | ✓ | – |  | untested |
| Brother QL-600 | 62 mm | ✓ | – | – |  | untested |
| Brother QL-650TD | 62 mm | ✓ | – | – |  | untested |
| Brother QL-700 | 62 mm | ✓ | – | – |  | **tested** |
| Brother QL-710W | 62 mm | ✓ | – | ✓ |  | untested |
| Brother QL-720NW | 62 mm | ✓ | ✓ | ✓ |  | untested |
| Brother QL-800 | 62 mm | ✓ | – | – | prints black and red on DK-22251 | untested |
| Brother QL-810W | 62 mm | ✓ | – | ✓ | prints black and red on DK-22251 | untested |
| Brother QL-820NWB | 62 mm | ✓ | ✓ | ✓ | prints black and red on DK-22251; also has Bluetooth (not used) | untested |
| Brother QL-1050 | 102 mm | ✓ | – | – |  | untested |
| Brother QL-1060N | 102 mm | ✓ | ✓ | – |  | untested |
| Brother QL-1100 | 103 mm | ✓ | – | – |  | untested |
| Brother QL-1110NWB | 103 mm | ✓ | ✓ | ✓ | also has Bluetooth (not used) | untested |
| Brother QL-1115NWB | 103 mm | ✓ | ✓ | ✓ | also has Bluetooth (not used) | untested |

The same list is in the app under **Settings → Printer → Supported printers**.

**What "tested" and "untested" mean.** *Tested*: labels have really been printed with Labelwerk on this model.
*Untested*: Labelwerk builds the print job this model's documentation asks for (the right print head width, margins,
commands and command order), and those jobs are byte for byte what the open-source project
[brother_ql](https://github.com/matmair/brother_ql-inventree) produces for the same picture — software these printers
are known to work with. What is missing is somebody who owns the printer and has pressed **Print**.

## How a printer is connected

| Connection | How Labelwerk prints | Set up under **Settings → Printer** |
|---|---|---|
| **USB, on the server** | The printer is plugged into the machine that runs Labelwerk (Home Assistant device, Unraid, NAS, Raspberry Pi). Every phone, tablet and computer in the network prints through it. | Mode **Through the server**. The printer is found by itself and reports its model. |
| **LAN or Wi-Fi** | The printer is in the network; the server sends the job straight to the printer's address. Nothing has to be plugged into the server. | Mode **Through the server**, then **Network printer (LAN / Wi-Fi)**: enter the printer's address and choose its model. |
| **USB, on your computer** | The browser talks to the printer directly (WebUSB). Chrome, Edge and other Chromium browsers, on computers and Android. | Mode **WebUSB (direct)**. |
| **Bluetooth** | Not supported. The models that have it also have USB and a network connection. | – |

There is also the mode **System**, which hands the label to the print dialog of your operating system, for any printer
that is set up there with its driver.

## Network printers (LAN / Wi-Fi)

For the models with a ✓ under LAN or Wi-Fi.

1. Connect the printer to your network as its manual describes (Wi-Fi setup on the printer, or a network cable).
2. Find its IP address: in your router's device list, or on the settings page the printer can print (see its
   manual). Give the printer a **fixed address** in the router, so that it does not change.
3. In Labelwerk open **Settings → Printer**, choose **Through the server** and enter the address under **Network
   printer (LAN / Wi-Fi)**, for example `192.168.1.50`.
4. **Check** asks the server whether it reaches the printer. Then **Use**.
5. Choose the printer's **Model** below. A network printer does not report its model, and a job made for another model
   may not print.

Good to know:

- The job goes from the *server* to the printer, to TCP port 9100 (raw printing). The server and the printer have to
  reach each other; your phone only has to reach the server.
- Over the network Labelwerk sends and does not listen: it cannot see which roll is loaded. Choose the roll that is
  really in the printer under **Label**. If it differs, the printer refuses the job and its light blinks red.
- The auto power-off time of a printer can only be read and changed over USB (printer at the server, or at your own
  computer in the print mode **WebUSB (direct)**).
- A printer that has switched itself off does not answer. Switch it on again, or lengthen its auto power-off time in
  the printer's own settings.

**Setting printers up for everybody.** Whoever runs the server can list the network printers, so that they appear in
the app's printer list on every device:

- Docker and Unraid: the variable `NETWORK_PRINTERS`, entries separated by commas, each `address` or `Name=address`:
  `NETWORK_PRINTERS="Office=192.168.1.50, Store=192.168.1.51"`
- Home Assistant: the option **Network printers** on the app's **Configuration** tab, in the same form.

The first printer of the list is used when the app is set to **Automatic** and no USB printer is plugged in.

**Which addresses the server prints to.** An address that is only typed into the app is used if it lies in a private
network (10.x.x.x, 172.16–31.x.x, 192.168.x.x, link-local, or the IPv6 equivalents) and means port 9100. Everything else
– another port, a public address – has to be listed in `NETWORK_PRINTERS`. With `NETWORK_PRINTERS_ONLY=true` the server
prints to the listed printers and nowhere else. This keeps the server from being used to send data to arbitrary
machines.

## Rolls

| Roll | Size | Kind | Printers |
|---|---|---|---|
| DK-22205, DK-22212, DK-44205, DK-44605 | 62 mm | continuous | all |
| DK-22223 | 50 mm | continuous | all |
| DK-22225 | 38 mm | continuous | all |
| DK-22210, DK-22211 | 29 mm | continuous | all |
| DK-22214 | 12 mm | continuous | all |
| DK-22251 | 62 mm | continuous, black and red | QL-800, QL-810W, QL-820NWB |
| DK-22243 | 102 mm | continuous | QL-1050, QL-1060N, QL-1100, QL-1110NWB, QL-1115NWB |
| DK-22246 | 103 mm | continuous | QL-1100, QL-1110NWB, QL-1115NWB |
| DK-11201 | 29 × 90 mm | die-cut | all |
| DK-11202 | 62 × 100 mm | die-cut | all |
| DK-11203 | 17 × 87 mm | die-cut | all |
| DK-11204 | 17 × 54 mm | die-cut | all |
| DK-11207 | 58 mm, round | die-cut | all |
| DK-11208 | 38 × 90 mm | die-cut | all |
| DK-11209 | 62 × 29 mm | die-cut | all |
| DK-11218 | 24 mm, round | die-cut | all |
| DK-11219 | 12 mm, round | die-cut | all |
| DK-11220 | 39 × 48 mm | die-cut | all |
| DK-11221 | 23 × 23 mm | die-cut | all |
| DK-11234 | 60 × 86 mm | die-cut | all |
| DK-3235 | 54 × 29 mm | die-cut | all |
| – | 52 × 29 mm, 29 × 42 mm | die-cut | all |
| DK-11240 | 102 × 51 mm | die-cut | QL-1050, QL-1060N, QL-1100, QL-1110NWB, QL-1115NWB |
| DK-11241 | 102 × 152 mm | die-cut | QL-1050, QL-1060N, QL-1100, QL-1110NWB, QL-1115NWB |
| DK-11247 | 103 × 164 mm | die-cut | QL-1100, QL-1110NWB, QL-1115NWB |

Other lengths can be cut from a continuous roll: **Custom size** under **Label**. The editor offers only the rolls the
selected printer model takes.

The measurements of the rolls (print area, margins) come from Brother's command references.

**Black and red.** With the roll DK-22251 in a QL-800, QL-810W or QL-820NWB, everything that is clearly red on the
label is printed in red and everything else that is dark in black. Choose **DK-22251** under **Label** for that roll,
also for a label without red: the printer expects a two-colour job for it.

## Good to know about single models

- **Models with an *Editor Lite* button (QL-700, QL-800, QL-810W, QL-1100 and others), over USB:** the Editor Lite light on the
  printer has to be off. With it on, the printer shows up as a USB drive and takes no print jobs. Hold the Editor Lite
  button until the light goes out.
- **QL-500:** has no automatic cutter; cut the label with the lever after printing.
- **QL-1100 series:** the 103 mm rolls report themselves as 104 mm wide, which is why the app's custom sizes go up
  to 104 mm on these models.

## Not supported yet

- **P-touch tape printers** (PT series: PT-P700, PT-P750W, PT-P900W and others, with TZe tapes). They speak a close
  relative of the same language but use other tapes and margins.
- **Label printers of other makers** (Dymo, Zebra, Niimbot and others).
- **Bluetooth** as a connection.

If you would like one of these, [open an issue](https://github.com/Z30-Z30/labelwerk/issues) and say which printer you
have – it helps to know what people actually own.

## Help to test a model

If you own one of the untested printers, a short report is very welcome:
[open an issue](https://github.com/Z30-Z30/labelwerk/issues) with

- the model, and how it is connected (USB on the server, network, WebUSB),
- the roll (the DK number is on the roll's core),
- what happened: printed correctly, printed shifted or cut off, or nothing printed and what the printer's light did.

A photo of the label next to a screenshot of the editor is the most useful thing there is.

## Sources

- Brother, *Raster Command Reference* for the
  [QL-500 … QL-1060N](https://download.brother.com/welcome/docp000678/cv_qlseries_eng_raster_600.pdf), for the
  [QL-800/810W/820NWB](https://download.brother.com/welcome/docp100278/cv_ql800_eng_raster_101.pdf) and for the
  QL-1100/1110NWB/1115NWB
- [brother_ql](https://github.com/pklaus/brother_ql) by Philipp Klaus and its maintained fork
  [brother_ql-inventree](https://github.com/matmair/brother_ql-inventree) – the model and roll tables Labelwerk's own
  were checked against

Not affiliated with Brother Industries. "Brother", "P-touch" and "QL" are trademarks of their owners.
