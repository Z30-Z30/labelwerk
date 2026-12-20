# Labelwerk auf Unraid

Der Drucker hängt per USB am Unraid-Server; gedruckt wird von jedem Gerät im Netz über den Container.

## 1. Image auf dem Server bauen

Den Projektordner auf den Server kopieren (ohne `node_modules` und `dist`), zum Beispiel nach
`/mnt/user/appdata/labelwerk/src`, und dort im Unraid-Terminal:

```bash
cd /mnt/user/appdata/labelwerk/src && docker build -t labelwerk:latest .
```

Nach jeder Änderung an der App denselben Befehl erneut ausführen und den Container neu starten.

## 2. Container anlegen

`local-labelwerk.xml` aus diesem Ordner als `my-labelwerk.xml` nach `/boot/config/plugins/dockerMan/templates-user/` kopieren:

```bash
cp /mnt/user/appdata/labelwerk/src/unraid/local-labelwerk.xml /boot/config/plugins/dockerMan/templates-user/my-labelwerk.xml
```

Dann in Unraid: **Docker → Container hinzufügen → Vorlage «labelwerk»**, die Adresse von
Home Assistant und das Token eintragen, **Anwenden**.

Wer lieber Compose benutzt (Plugin «Compose Manager»): `docker-compose.yml` und `.env` im Projektordner.

## 3. Drucker prüfen

Drucker einschalten, dann im Unraid-Terminal:

```bash
ls -l /dev/usb/
```

Erscheint `lp0`, ist alles bereit. Erscheint nichts, lädt Unraid den Druckertreiber nicht; der
Container greift dann von selbst über den USB-Bus (`/dev/bus/usb`) auf den Drucker zu.

Ob der Container den Drucker sieht:

```bash
curl http://localhost:8080/devices
```

## 4. In der App

**Einstellungen → Drucker → «Netzwerk»** wählen. Die Adresse des Servers ist schon eingetragen.

Im Unterschied zum Druck per USB direkt am Computer erkennt die App hier die eingelegte Rolle
nicht selbst: Das Etikett im Editor muss zur Rolle im Drucker passen, sonst blinkt der Drucker rot.

## Home Assistant

- **Token:** in Home Assistant unter *Profil → Sicherheit → Langlebige Zugriffstoken* erstellen.
- **Fenster in Home Assistant:** *Einstellungen → Dashboards → Dashboard hinzufügen → Webseite*,
  Adresse `http://<unraid-ip>:8080`. Läuft Home Assistant über `https://`, muss auch die App über
  `https://` erreichbar sein – sonst blockiert der Browser die Anzeige.

## Android

Im Browser öffnen und über das Menü **«App installieren»** bzw. **«Zum Startbildschirm hinzufügen»**.
Eine echte Installation mit Offline-Betrieb gibt es nur über `https://` (z. B. über einen
Reverse-Proxy wie Nginx Proxy Manager oder über Tailscale mit HTTPS). Über `http://` entsteht nur
eine Verknüpfung, die den Server braucht.
