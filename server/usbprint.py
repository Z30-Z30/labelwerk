#!/usr/bin/env python3
"""
Talks to a Brother label printer for the print bridge (server/printer.mjs).

  usbprint.py list                        → JSON list of the printers on the USB bus
  usbprint.py print [id]                  → sends the print job read from stdin
  usbprint.py setting get <printer>       → JSON with the printer's own settings
  usbprint.py setting set <printer> <n>   → sets the auto power-off time (n × 10 minutes, 0 = never)

A printer is either "usb:vvvv:pppp:n" (raw USB bus through libusb / pyusb, for
hosts whose kernel has no "usblp" driver) or a kernel device such as
/dev/usb/lp0 (settings only; printing to it is a plain file write).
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
#   write: 1B 69 55 41 00 <value>
# Only these two exact sequences are ever sent: other bytes in this family
# are unknown and may change what the printer has stored.
AUTO_OFF_READ = bytes([0x1B, 0x69, 0x55, 0x41, 0x01])
AUTO_OFF_MAX_STEPS = 6  # 60 minutes, the factory setting
REPLY_LENGTH = 32


def auto_off_write(steps):
    return bytes([0x1B, 0x69, 0x55, 0x41, 0x00, steps])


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
        deadline = time.monotonic() + TIMEOUT_MS / 1000
        while data:
            try:
                data = data[os.write(self.fd, data):]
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


def read_auto_off(channel):
    """The auto power-off time in steps of ten minutes."""
    # Throw away anything the printer said earlier and nobody collected
    while channel.read(0.15):
        pass
    channel.write(AUTO_OFF_READ)
    reply = b""
    deadline = time.monotonic() + 3
    while len(reply) < REPLY_LENGTH and time.monotonic() < deadline:
        reply += channel.read(0.5)
    # Every reply of these printers is 32 bytes and starts 80 20 "B"
    if len(reply) != REPLY_LENGTH or reply[0] != 0x80 or reply[1] != 0x20:
        sys.exit("The printer did not answer the question for its settings")
    return reply[30]


def command_setting(action, printer, value):
    channel = open_channel(printer)
    try:
        if action == "set":
            steps = int(value)
            if not 0 <= steps <= AUTO_OFF_MAX_STEPS:
                sys.exit("Auto power-off time out of range")
            channel.write(auto_off_write(steps))
            time.sleep(0.4)
            # Believe only what the printer reports back
            if read_auto_off(channel) != steps:
                sys.exit("The printer did not take the setting")
        elif action != "get":
            sys.exit(__doc__)
        else:
            steps = read_auto_off(channel)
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
