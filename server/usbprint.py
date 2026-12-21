#!/usr/bin/env python3
"""
Talks to a Brother label printer for the print bridge (server/printer.mjs).

  usbprint.py list                        → JSON list of the printers on the USB bus
  usbprint.py print [id]                  → sends the print job read from stdin
  usbprint.py status <printer>            → JSON: the roll in the printer and what is wrong with it
  usbprint.py job <printer> <n> <seconds> → prints the label read from stdin n times and waits each
                                            time, at most that long, for the printer to say how it went
  usbprint.py setting get <printer>       → JSON with the printer's own settings
  usbprint.py setting set <printer> <n>   → sets the auto power-off time (n × 10 minutes, 0 = never)

A printer is either "usb:vvvv:pppp:n" (raw USB bus through libusb / pyusb, for
hosts whose kernel has no "usblp" driver) or a kernel device such as
/dev/usb/lp0 ("print" is not for those: printing to them is a plain file write).
"""
import json
import os
import sys
import time

BROTHER = 0x04F9
PRINTER_CLASS = 7
CHUNK = 16 * 1024
TIMEOUT_MS = 15000

# Auto power-off time. Brother's raster command reference does not list this
# command; it is the one Brother's own settings tool sends ("ESC i U A").
# The value counts in steps of ten minutes, 0 switches the function off.
#   read:  1B 69 55 41 01          → 32-byte reply, value in byte 30
#   write: 1B 69 55 41 00 <value>  → no reply
# Printers whose status reports the series "0" in byte 3 (QL-500, QL-550,
# QL-650TD, QL-1050) get one more byte, 00, in front of the value and at the
# end of the question. That is how brother_ql-inventree does it; it was not
# checked on such a printer here.
# Only these exact sequences are ever sent: other bytes in this family are
# unknown and may change what the printer has stored.
#
# Checked on a QL-700 on the USB bus: the reply to the question is a status
# packet whose type (byte 18) is F0 instead of 00, and the printer keeps the
# value through status requests, "initialize" and print jobs.
STATUS_REQUEST = bytes([0x1B, 0x69, 0x53])
# What a cut-off job left behind is cleared first, as before a print job
# (400 bytes cover every model), so that the question is not taken for data
CLEAR = bytes(400) + bytes([0x1B, 0x40])
# Models that know several command languages must be in raster mode
RASTER_MODE = bytes([0x1B, 0x69, 0x61, 0x01])
AUTO_OFF_MAX_STEPS = 6  # 60 minutes, the factory setting
REPLY_LENGTH = 32
REPLY_TO_STATUS = 0x00
REPLY_TO_SETTING = 0xF0
# What the printer reports on its own while it prints
PRINTING_COMPLETED = 0x01
ERROR_OCCURRED = 0x02
PHASE_CHANGE = 0x06

# Error bits of a status packet (bytes 8 and 9), as in Brother's raster
# command reference; the same ones the editor knows (src/lib/printer/webusb.ts)
ERRORS_1 = [
    (0x01, "no-roll", "There is no roll in the printer"),
    (0x02, "roll-used-up", "The roll is used up"),
    (0x04, "cutter-jam", "The cutter is blocked"),
    (0x10, "in-use", "The printer is busy"),
    (0x80, "fan", "The fan is defective"),
]
ERRORS_2 = [
    (0x01, "wrong-roll", "Wrong roll: the roll in the printer is not the one the label was made for"),
    (0x04, "transmission", "Transmission error"),
    (0x10, "cover-open", "The cover is open"),
    (0x40, "feed", "The label cannot be fed"),
    (0x80, "system", "System error"),
]
SERIES_WITH_EXTRA_BYTE = 0x30


def auto_off_read(series):
    extra = b"\x00" if series == SERIES_WITH_EXTRA_BYTE else b""
    return bytes([0x1B, 0x69, 0x55, 0x41, 0x01]) + extra


def auto_off_write(series, steps):
    extra = b"\x00" if series == SERIES_WITH_EXTRA_BYTE else b""
    return bytes([0x1B, 0x69, 0x55, 0x41, 0x00]) + extra + bytes([steps])


# ── The printer on the raw USB bus ──

def usb_modules():
    import usb.core
    import usb.util
    return usb.core, usb.util


def printer_interface(device):
    """The printer interface of a device, or None."""
    core, _util = usb_modules()
    try:
        for configuration in device:
            for interface in configuration:
                if interface.bInterfaceClass == PRINTER_CLASS:
                    return interface
    except core.USBError:
        pass
    return None


def printers():
    core, _util = usb_modules()
    found = []
    for device in core.find(find_all=True, idVendor=BROTHER) or []:
        interface = printer_interface(device)
        if interface is not None:
            found.append((device, interface))
    return found


def device_id(device, index):
    return "usb:%04x:%04x:%d" % (device.idVendor, device.idProduct, index)


def product_name(device):
    core, util = usb_modules()
    try:
        return util.get_string(device, device.iProduct) or "Brother"
    except (core.USBError, ValueError, NotImplementedError):
        return "Brother %04x" % device.idProduct


class UsbChannel:
    """Both directions of a printer on the USB bus."""

    def __init__(self, wanted):
        core, util = usb_modules()
        found = printers()
        if not found:
            sys.exit("No Brother printer found on the USB bus")
        chosen = None
        for index, (device, interface) in enumerate(found):
            if wanted in (None, "auto", device_id(device, index)):
                chosen = (device, interface)
                break
        if chosen is None:
            sys.exit("Unknown printer: %s" % wanted)
        self.device, interface = chosen
        self.number = interface.bInterfaceNumber

        # If the kernel's printer driver holds the device, take it over for now
        self.detached = False
        try:
            if self.device.is_kernel_driver_active(self.number):
                self.device.detach_kernel_driver(self.number)
                self.detached = True
        except (core.USBError, NotImplementedError):
            pass
        try:
            self.device.get_active_configuration()
        except core.USBError:
            self.device.set_configuration()
        util.claim_interface(self.device, self.number)

        def endpoint(direction):
            return util.find_descriptor(
                interface,
                custom_match=lambda e: (
                    util.endpoint_direction(e.bEndpointAddress) == direction
                    and util.endpoint_type(e.bmAttributes) == util.ENDPOINT_TYPE_BULK
                ),
            )
        self.out = endpoint(util.ENDPOINT_OUT)
        self.inward = endpoint(util.ENDPOINT_IN)
        if self.out is None:
            self.close()
            sys.exit("The printer has no suitable USB endpoint")

    def write(self, data):
        for offset in range(0, len(data), CHUNK):
            self.out.write(data[offset:offset + CHUNK], timeout=TIMEOUT_MS)

    def read(self, seconds):
        """Whatever the printer sends within the time, possibly nothing."""
        core, _util = usb_modules()
        if self.inward is None:
            return b""
        try:
            return bytes(self.inward.read(64, timeout=max(1, int(seconds * 1000))))
        except core.USBError:  # nothing came in time
            return b""

    def close(self):
        core, util = usb_modules()
        try:
            util.release_interface(self.device, self.number)
        except core.USBError:
            pass
        if self.detached:
            try:
                self.device.attach_kernel_driver(self.number)
            except (core.USBError, NotImplementedError):
                pass
        util.dispose_resources(self.device)


# ── The printer as a kernel device (/dev/usb/lpN) ──

class KernelChannel:
    """Both directions of a printer the kernel's usblp driver holds."""

    def __init__(self, path):
        try:
            self.fd = os.open(path, os.O_RDWR | os.O_NONBLOCK)
        except PermissionError:
            sys.exit("No access to %s" % path)
        except OSError:
            sys.exit("The printer does not answer. Is it switched on?")

    def write(self, data):
        # The printer takes a long job at the pace it prints it: the time
        # limit is for a standstill, not for the whole job
        deadline = time.monotonic() + TIMEOUT_MS / 1000
        while data:
            try:
                data = data[os.write(self.fd, data):]
                deadline = time.monotonic() + TIMEOUT_MS / 1000
            except BlockingIOError:
                if time.monotonic() > deadline:
                    sys.exit("The printer does not take data")
                time.sleep(0.05)

    def read(self, seconds):
        deadline = time.monotonic() + seconds
        while True:
            try:
                data = os.read(self.fd, 64)
                if data:
                    return data
            except BlockingIOError:
                pass
            if time.monotonic() > deadline:
                return b""
            time.sleep(0.05)

    def close(self):
        os.close(self.fd)


def open_channel(printer):
    return UsbChannel(printer) if printer.startswith("usb:") or printer == "auto" else KernelChannel(printer)


# ── Commands ──

def command_list():
    result = []
    for index, (device, _interface) in enumerate(printers()):
        name = product_name(device)
        result.append({
            "path": device_id(device, index),
            "name": name,
            "model": name,
            "vendorId": device.idVendor,
            "productId": device.idProduct,
        })
    json.dump(result, sys.stdout)


def command_print(wanted):
    data = sys.stdin.buffer.read()
    channel = UsbChannel(wanted)
    try:
        channel.write(data)
        name = product_name(channel.device)
    finally:
        channel.close()
    print(name)


def reply(channel, kind, seconds=3):
    """
    The printer's next message of this kind (byte 18; or one of several kinds), or None. The printer
    also reports on its own, when a label starts and when it is finished, and
    nobody collects that after a print job. Such messages are skipped: byte 30
    of an ordinary status is 0, which would read as "never switch off".
    """
    kinds = kind if isinstance(kind, tuple) else (kind,)
    buffer = b""
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        buffer += channel.read(0.3)
        while len(buffer) >= REPLY_LENGTH:
            packet, buffer = buffer[:REPLY_LENGTH], buffer[REPLY_LENGTH:]
            if packet[0] == 0x80 and packet[1] == REPLY_LENGTH and packet[18] in kinds:
                return packet
    return None


def drain(channel):
    """Throw away anything the printer said earlier and nobody collected."""
    while channel.read(0.15):
        pass


def errors_of(packet):
    found = [{"code": code, "message": message} for mask, code, message in ERRORS_1 if packet[8] & mask]
    found += [{"code": code, "message": message} for mask, code, message in ERRORS_2 if packet[9] & mask]
    if not found and (packet[8] or packet[9] or packet[18] == ERROR_OCCURRED):
        found.append({"code": "unknown", "message": "Unknown printer error (code %x/%x)" % (packet[8], packet[9])})
    return found


def command_status(printer):
    channel = open_channel(printer)
    try:
        drain(channel)
        channel.write(CLEAR + STATUS_REQUEST)
        packet = reply(channel, (REPLY_TO_STATUS, ERROR_OCCURRED))
    finally:
        channel.close()
    if packet is None:
        sys.exit("The printer does not answer. Is it switched on?")
    # 0A/0B: continuous tape / die-cut labels; the QL-800 series says 4A/4B
    kind = {0x0A: "continuous", 0x4A: "continuous", 0x0B: "die-cut", 0x4B: "die-cut"}.get(packet[11])
    json.dump({
        "media": None if kind is None or packet[10] == 0 else {"widthMm": packet[10], "lengthMm": packet[17], "type": kind},
        "errors": errors_of(packet),
    }, sys.stdout)


def command_job(printer, copies, seconds):
    """
    Print one label several times. The printer reports when a label is done,
    or what stopped it; the next copy is only sent after that.
    """
    data = sys.stdin.buffer.read()
    if not 1 <= copies <= 500 or not 1 <= seconds <= 600 or not data:
        sys.exit(__doc__)
    channel = open_channel(printer)
    printed = 0
    errors = []
    heard = False
    try:
        drain(channel)
        while printed < copies and not errors:
            channel.write(data)
            packet = reply(channel, (PRINTING_COMPLETED, ERROR_OCCURRED), seconds)
            if packet is None:
                break
            heard = True
            if packet[18] == ERROR_OCCURRED:
                errors = errors_of(packet)
                break
            printed += 1
            # After a label the printer says that it is ready for the next
            reply(channel, (PHASE_CHANGE,), 1.5)
    finally:
        channel.close()
    json.dump({"printed": printed, "confirmed": printed == copies, "heard": heard, "errors": errors}, sys.stdout)


def printer_series(channel):
    """Ask for the status: shows that the printer listens, and which series it is."""
    drain(channel)
    channel.write(CLEAR + STATUS_REQUEST)
    status = reply(channel, REPLY_TO_STATUS)
    if status is None:
        sys.exit("The printer does not answer. Is it switched on?")
    return status[3]


def read_auto_off(channel, series):
    """The auto power-off time in steps of ten minutes."""
    channel.write(RASTER_MODE + auto_off_read(series))
    answer = reply(channel, REPLY_TO_SETTING)
    if answer is None:
        sys.exit("The printer did not answer the question for its settings")
    return answer[30]


def command_setting(action, printer, value):
    channel = open_channel(printer)
    try:
        if action == "set":
            steps = int(value)
            if not 0 <= steps <= AUTO_OFF_MAX_STEPS:
                sys.exit("Auto power-off time out of range")
            series = printer_series(channel)
            channel.write(RASTER_MODE + auto_off_write(series, steps))
            time.sleep(0.4)
            # Believe only what the printer reports back, and only after it
            # has answered an ordinary question again
            if read_auto_off(channel, printer_series(channel)) != steps:
                sys.exit("The printer did not take the setting")
        elif action != "get":
            sys.exit(__doc__)
        else:
            steps = read_auto_off(channel, printer_series(channel))
    finally:
        channel.close()
    json.dump({"autoPowerOff": steps * 10}, sys.stdout)


def main():
    arguments = sys.argv[1:]
    command = arguments[0] if arguments else ""
    try:
        if command == "list":
            command_list()
        elif command == "print":
            command_print(arguments[1] if len(arguments) > 1 else None)
        elif command == "status" and len(arguments) == 2:
            command_status(arguments[1])
        elif command == "job" and len(arguments) == 4:
            command_job(arguments[1], int(arguments[2]), float(arguments[3]))
        elif command == "setting" and len(arguments) >= 3:
            command_setting(arguments[1], arguments[2], arguments[3] if len(arguments) > 3 else None)
        else:
            sys.exit(__doc__)
    except ValueError:
        sys.exit(__doc__)
    except OSError as error:  # includes USB errors
        sys.exit("USB error: %s" % error)


if __name__ == "__main__":
    main()
