#!/usr/bin/env python3
"""
Talks to a Brother label printer directly over USB (libusb / pyusb).

Used by the print bridge when the host offers no /dev/usb/lp* device (the
kernel's "usblp" driver is not loaded) but the USB bus is passed into the
container (/dev/bus/usb).

  usbprint.py list           → JSON list of the printers found
  usbprint.py print [id]     → sends the print job read from stdin
"""
import json
import sys

import usb.core
import usb.util

BROTHER = 0x04F9
PRINTER_CLASS = 7
CHUNK = 16 * 1024
TIMEOUT_MS = 15000


def printer_interface(device):
    """The printer interface of a device, or None."""
    try:
        for configuration in device:
            for interface in configuration:
                if interface.bInterfaceClass == PRINTER_CLASS:
                    return interface
    except usb.core.USBError:
        pass
    return None


def printers():
    found = []
    for device in usb.core.find(find_all=True, idVendor=BROTHER) or []:
        interface = printer_interface(device)
        if interface is not None:
            found.append((device, interface))
    return found


def device_id(device, index):
    return "usb:%04x:%04x:%d" % (device.idVendor, device.idProduct, index)


def product_name(device):
    try:
        return usb.util.get_string(device, device.iProduct) or "Brother"
    except (usb.core.USBError, ValueError, NotImplementedError):
        return "Brother %04x" % device.idProduct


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
    device, interface = chosen
    number = interface.bInterfaceNumber

    # If the kernel's printer driver holds the device, take it over for the job
    detached = False
    try:
        if device.is_kernel_driver_active(number):
            device.detach_kernel_driver(number)
            detached = True
    except (usb.core.USBError, NotImplementedError):
        pass

    try:
        try:
            device.get_active_configuration()
        except usb.core.USBError:
            device.set_configuration()
        usb.util.claim_interface(device, number)
        endpoint = usb.util.find_descriptor(
            interface,
            custom_match=lambda e: (
                usb.util.endpoint_direction(e.bEndpointAddress) == usb.util.ENDPOINT_OUT
                and usb.util.endpoint_type(e.bmAttributes) == usb.util.ENDPOINT_TYPE_BULK
            ),
        )
        if endpoint is None:
            sys.exit("The printer has no suitable USB endpoint")
        for offset in range(0, len(data), CHUNK):
            endpoint.write(data[offset:offset + CHUNK], timeout=TIMEOUT_MS)
    finally:
        try:
            usb.util.release_interface(device, number)
        except usb.core.USBError:
            pass
        if detached:
            try:
                device.attach_kernel_driver(number)
            except (usb.core.USBError, NotImplementedError):
                pass
        usb.util.dispose_resources(device)
    print(product_name(device))


def main():
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        if command == "list":
            command_list()
        elif command == "print":
            command_print(sys.argv[2] if len(sys.argv) > 2 else None)
        else:
            sys.exit(__doc__)
    except usb.core.USBError as error:
        sys.exit("USB error: %s" % error)


if __name__ == "__main__":
    main()
