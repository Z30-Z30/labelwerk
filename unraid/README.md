# Labelwerk on Unraid

| Path | Purpose |
|---|---|
| `community/` | Ready-made contents of the public template repository for Community Applications (layout as in Unraid's starter repository). |
| `local-labelwerk.xml`, `ANLEITUNG.md` | Install on one's own server from an image built there, without a registry. |

## Offering it in Community Applications

Unraid lists apps from a public GitHub repository that is handed in at https://ca.unraid.net/submit/new
(help: https://ca.unraid.net/submit/help, starter repository: https://github.com/unraid/unraid-community-apps-starter).

1. Publish the image: push the source to `https://github.com/Z30-Z30/labelwerk`, push a tag `v<version>` (the
   workflow `.github/workflows/image.yml` builds it for amd64 and arm64) and make the container package public.
2. Create the public repository `https://github.com/Z30-Z30/unraid-templates` with the contents of `community/`:
   `ca_profile.xml`, `icon.png` and `LICENSE` (MIT; Unraid requires an OSI-approved licence) in the root, one XML file
   per app under `templates/`. The addresses in the files
   already point there.
3. Sign in at https://ca.unraid.net/submit/new, enter the repository's address and run **Validate** and **Scan**. Fix
   what the scan reports, then submit. Approved apps appear after the next catalogue build.

To check: the scan runs security checks on `<ExtraParams>`. Should it refuse the two `--device-cgroup-rule` entries,
remove the line and the "USB bus" path, and add a device instead
(`<Config Name="Printer" Target="/dev/usb/lp0" Type="Device" …>/dev/usb/lp0</Config>`); the printer then has to be
switched on before the container starts.

Before handing it in, try the template on your own server: copy `community/templates/labelwerk.xml` to
`/boot/config/plugins/dockerMan/templates-user/my-labelwerk.xml` and add the container from it.
