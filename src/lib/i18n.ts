/**
 * Lightweight i18n system
 *
 * - Detects browser language on first load
 * - German is built in and the fallback for missing texts; every other
 *   language is a file of its own (./locales), loaded when it is used
 * - User can override in settings
 */

import { logger } from './logger'

export type Locale = 'de' | 'en' | 'fr' | 'it' | 'es' | 'pt' | 'nl' | 'ja'

export const LOCALE_NAMES: Record<Locale, string> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  it: 'Italiano',
  es: 'Español',
  pt: 'Português',
  nl: 'Nederlands',
  ja: '日本語',
}

const STORAGE_KEY = 'ptouch-locale'

// Flat key-value translations
type Translations = Record<string, string>

// ── German (base/fallback) ──
const de: Translations = {
  // App
  'app.title': 'Labelwerk',
  'scanner.hint': 'Code vor die Kamera halten – Lage und Winkel spielen keine Rolle',
  'scanner.unavailable': 'Hier ist keine Kamera verfügbar. Wähle stattdessen ein Foto mit dem Code.',
  'scanner.photo': 'Foto wählen',
  'scanner.backToCamera': 'Zur Kamera',
  'scanner.reading': 'Foto wird gelesen …',
  'scanner.noneInPhoto': 'Im Foto wurde kein Code erkannt.',
  'scanner.torch': 'Licht',
  'scanner.pickOne': '{count} Codes erkannt – wähle den gewünschten aus',
  'scanner.privacy': 'Die Bilder werden auf diesem Gerät ausgewertet und nirgends hochgeladen.',
  'ha.title': 'Geräte-Etikett aus Home Assistant',
  'ha.subtitle': 'Gerät oder Entität auswählen – die Angaben kommen als Text und QR-Code aufs Etikett.',
  'ha.connectedTo': '{name} · {count} Geräte',
  'ha.cardText': 'Gerät oder Entität auswählen: Name, IP- und MAC-Adresse als Text und QR-Code',
  'ha.loading': 'Geräte werden aus Home Assistant geladen …',
  'ha.retry': 'Erneut versuchen',
  'ha.search': 'Gerät, Entität, IP oder MAC suchen …',
  'ha.noResults': 'Nichts gefunden.',
  'ha.moreResults': '… und {count} weitere. Suche eingrenzen.',
  'ha.device': 'Gerät',
  'ha.entity': 'Entität',
  'ha.pickHint': 'Wähle links ein Gerät oder eine Entität aus.',
  'ha.back': 'Zur Liste',
  'ha.entityOptional': 'Entität (optional)',
  'ha.noEntity': '— keine, nur das Gerät —',
  'ha.fields': 'Angaben auf dem Etikett',
  'ha.qrContent': 'Inhalt des QR-Codes',
  'ha.qr.info': 'Die gewählten Angaben als Text',
  'ha.qr.infoHint': 'Lesbar mit jeder Kamera, auch ohne Netz',
  'ha.qr.link': 'Link zum Gerät in Home Assistant',
  'ha.qr.linkHint': 'Scannen öffnet die Geräteseite',
  'ha.qr.web': 'Link zur Weboberfläche des Geräts',
  'ha.create': 'Etikett erstellen',
  'ha.qrTooFine': 'Der QR-Code wird auf diesem Etikett sehr fein und lässt sich vielleicht nicht scannen. Weniger Angaben wählen oder ein breiteres Etikett nehmen.',
  'ha.field.name': 'Name',
  'ha.field.entity': 'Entität',
  'ha.field.area': 'Bereich',
  'ha.field.model': 'Modell',
  'ha.field.ip': 'IP',
  'ha.field.mac': 'MAC',
  'ha.field.hostname': 'Hostname',
  'ha.field.serial': 'Seriennummer',
  'ha.field.firmware': 'Firmware',
  'ha.field.web': 'Weboberfläche',
  'ha.field.link': 'Home Assistant',
  'ha.problem.no-server.title': 'Home Assistant ist hier nicht verfügbar',
  'ha.problem.no-server.text': 'Diese Funktion braucht den Server der App (Docker-Container). Er ist gerade nicht erreichbar – zum Beispiel ohne Netz, oder weil die App nicht aus dem Container geladen wurde.',
  'ha.problem.not-configured.title': 'Home Assistant ist noch nicht eingerichtet',
  'ha.problem.not-configured.text': 'Im Container fehlen HA_URL und HA_TOKEN. Trage beides in die Datei .env ein (Vorlage: .env.example) und starte den Container neu.',
  'ha.problem.failed.title': 'Home Assistant antwortet nicht',
  'projects.title': 'Meine Etiketten',
  'projects.subtitle': 'Alles, was du gestaltest, wird automatisch gespeichert und bleibt hier auffindbar.',
  'projects.browseHint': 'Alle gespeicherten Etiketten anzeigen',
  'projects.untitled': 'Neues Etikett',
  'projects.new': 'Neues Etikett',
  'projects.close': 'Tab schliessen',
  'projects.renameHint': 'Doppelklick zum Umbenennen',
  'projects.rename': 'Umbenennen',
  'projects.autoName': 'Name (leer = automatisch)',
  'projects.duplicate': 'Duplizieren',
  'projects.delete': 'Löschen',
  'projects.copyName': '{name} (Kopie)',
  'projects.saved': 'Gespeichert',
  'projects.saving': 'Speichert …',
  'projects.autoSaveHint': 'Jede Änderung wird automatisch gespeichert',
  'projects.search': 'Etikett suchen (Name, Text oder Code-Inhalt) …',
  'projects.filterAll': 'Alle',
  'projects.filterPrinted': 'Gedruckt',
  'projects.empty': 'Noch keine Etiketten gespeichert. Sobald du etwas auf ein Etikett setzt, erscheint es hier.',
  'projects.noResults': 'Kein passendes Etikett gefunden.',
  'projects.isOpen': 'Geöffnet',
  'projects.openHint': 'In einem Tab öffnen',
  'projects.today': 'heute, {time}',
  'projects.yesterday': 'gestern, {time}',
  'projects.printed': '{count}× gedruckt · {when}',
  'toast.projectClosed': '«{name}» geschlossen und gespeichert',
  'toast.reopen': 'Wieder öffnen',
  'toast.projectDeleted': '«{name}» gelöscht',
  'toast.templateOpenedInTab': 'Vorlage «{name}» in neuem Tab geöffnet',
  'app.saveTemplateShort': 'Als Vorlage',
  'toast.templateFailed': 'Die Vorlage konnte nicht geladen werden.',
  'templates.search': 'Vorlage suchen …',
  'templates.onlyMatching': 'Nur für die eingelegte Rolle ({media})',
  'templates.widthFilter': 'Rollenbreite',
  'templates.widthAll': 'Alle Breiten',
  'templates.widthCurrent': 'Die im Editor gewählte Rolle',
  'templates.sort': 'Sortieren',
  'templates.sortTopic': 'Nach Thema',
  'templates.sortWidth': 'Nach Breite',
  'templates.fit': 'Auf meine Rolle umrechnen ({label})',
  'templates.fitHint': 'Jede Vorlage wird verkleinert oder vergrössert, bis sie auf die im Editor gewählte Rolle passt.',
  'templates.fittedFrom': 'Original: {size}',
  'templates.noResults': 'Keine passende Vorlage gefunden.',
  'templates.unknownLabel': 'Unbekanntes Etikett',
  'templates.cat.shipping': 'Adresse & Versand',
  'templates.cat.office': 'Büro & Organisation',
  'templates.cat.storage': 'Lager, Inventar & Verkauf',
  'templates.cat.household': 'Haushalt & Küche',
  'templates.cat.signs': 'Hinweise & Schilder',
  'templates.cat.codes': 'QR-Codes & Kontakt',
  'app.saveAsTemplate': 'Als Vorlage speichern',
  'app.tools': 'Werkzeuge',
  'printer.connectHint': 'Drucker per USB verbinden',
  'printer.connectedHint': 'Drucker-Einstellungen öffnen',
  'printer.genericName': 'Drucker',
  'printer.connectFailed': 'Verbinden fehlgeschlagen – erneut versuchen',
  'printDialog.notConnectedHint': 'Der Drucker ist noch nicht verbunden.',
  'label.loadedRoll': 'Im Drucker: {media}',
  'label.useLoadedRoll': 'Übernehmen',
  'label.rollMatches': 'Passt zur eingelegten Rolle',
  'label.noRoll': 'Keine Rolle im Drucker erkannt',
  'label.groupLoaded': 'Im Drucker eingelegt',
  'label.groupContinuous': 'Endlos-Rollen',
  'label.groupDieCut': 'Gestanzte Etiketten',
  'label.groupCustom': 'Eigenes Format',
  'label.autoLengthHint': 'Die Länge passt sich automatisch dem Inhalt an',
  'label.printerHint': 'Druckermodell (wird beim Verbinden automatisch erkannt)',
  'toast.rollAdopted': 'Etikett auf die eingelegte Rolle umgestellt: {label}',
  'toast.rollDiffers': 'Im Drucker liegt eine andere Rolle: {media}',
  'toast.printedOne': 'Etikett gedruckt',
  'toast.printedMany': '{count} Etiketten gedruckt',
  'toast.templateSaved': 'Vorlage «{name}» gespeichert',
  'toast.templateLoaded': 'Vorlage «{name}» geladen',
  'toast.undo': 'Rückgängig',
  'templates.saveTitle': 'Als Vorlage speichern',
  'templates.namePlaceholder': 'z.B. Adress-Etikett',
  'templates.saveHint': 'Gespeichert wird das Etikett mit allen Elementen. Du findest es später unter «Vorlagen».',
  'templates.emptyCanvas': 'Das Etikett ist noch leer – es gibt nichts zu speichern.',
  'empty.title': 'Das Etikett ist noch leer',
  'empty.hint': 'Füge ein erstes Element hinzu oder starte mit einer Vorlage.',
  'empty.code': 'QR- / Barcode',
  'empty.template': 'Vorlage öffnen',
  'tool.done': 'Fertig',
  'tool.drawingFree': 'Zeichnen aktiv: mit gedrückter Maustaste auf dem Etikett zeichnen',
  'tool.drawingCurve': 'Kurve: drei Punkte auf dem Etikett anklicken',
  'tool.undoShort': 'Rückgängig',
  'tool.redoShort': 'Wiederherstellen',
  'canvas.auto': 'automatisch',
  'canvas.removeGuides': 'Alle Hilfslinien entfernen',
  'app.connectPrinter': 'Drucker verbinden',
  'app.templates': 'Vorlagen',
  'app.save': 'Speichern',
  'app.print': 'Drucken',
  'app.settings': 'Einstellungen',
  'app.darkMode': 'Dark Mode',
  'app.lightMode': 'Light Mode',

  // Printer
  'printer.connecting': 'Verbinde...',
  'printer.printing': 'Druckt...',
  'printer.connected': '{model} verbunden',
  'printer.connect': '{model} verbinden',
  'printer.connectGeneric': 'Drucker verbinden',
  'printer.webusb.unsupported': 'WebUSB nicht verfügbar',
  'printer.webusb.hint': 'Bitte Chrome oder Edge verwenden.',
  'printer.notConnected': 'Drucker nicht verbunden',
  'printer.disconnected': 'Nicht verbunden',
  'printer.error': 'Druckfehler',
  'printer.mode': 'Druckmodus',
  'printer.modeWebusb': 'WebUSB (direkt)',
  'printer.modeSystem': 'System (CUPS/OS)',
  'printer.modeWebusbHint': 'Direkte USB-Verbindung — nur Chrome/Edge',
  'printer.modeSystemHint': 'Über den System-Druckdialog — alle Browser',
  'printer.driverRequired': 'Brother-Druckertreiber muss installiert sein',
  'printer.configureInSettings': 'In Einstellungen konfigurieren',
  'printer.usbStatus': 'USB-Status:',
  'printer.modeNetwork': 'Über den Server',
  'printer.modeNetworkHint': 'Der Drucker hängt per USB am Server oder steht im Netzwerk (LAN/WLAN) – gedruckt wird über den Server der App, von jedem Gerät aus',
  'printer.networkUrl': 'Server-Adresse',
  'printer.networkUrlHint': 'Normalerweise die Adresse, unter der diese App läuft, z. B. http://192.168.1.20:8080',
  'printer.networkTest': 'Verbindung testen',
  'printer.networkOk': 'Verbindung OK',
  'printer.networkFailed': 'Verbindung fehlgeschlagen',
  'printer.dockerHint': 'Der Container braucht Zugriff auf den Drucker am Server:',
  'printer.searchDevices': 'Drucker suchen',
  'printer.searching': 'Suche...',
  'printer.noDevicesFound': 'Keine Drucker gefunden',
  'printer.selectDevice': 'Auswählen',
  'printer.bridgeRequired': 'Die Suche fragt den Server, welche Drucker bei ihm angeschlossen sind',
  'printer.error.no-printer': 'Am Server wurde kein Drucker gefunden. Ist er eingeschaltet und per USB verbunden?',
  'printer.error.no-access': 'Der Server darf nicht auf den Drucker zugreifen. Prüfe, ob der Container Zugriff auf das USB-Gerät hat.',
  'printer.error.no-answer': 'Der Drucker antwortet nicht. Ist er eingeschaltet?',
  'printer.error.unknown-printer': 'Der gewählte Drucker ist am Server nicht mehr vorhanden. Wähle ihn in den Einstellungen neu aus.',
  'printer.error.print-server': 'Der Druck-Server ist nicht erreichbar. Läuft er, und stimmt seine Adresse in der Konfiguration?',
  'printer.serverPrinter': 'Drucker',
  'printer.auto': 'Automatisch',
  'printer.autoHint': 'Der erste Drucker, den der Server findet',
  'printer.selected': 'Gewählt',
  'printer.networkPrinter': 'Netzwerkdrucker (LAN / WLAN)',
  'printer.networkAddress': 'IP-Adresse oder Name des Druckers',
  'printer.networkPrinterHint': 'Für Modelle mit LAN oder WLAN, zum Beispiel QL-720NW oder QL-820NWB. Der Server sendet direkt an den Drucker (Port 9100), ein USB-Kabel braucht es nicht. Gib dem Drucker im Router eine feste Adresse.',
  'printer.networkCheck': 'Prüfen',
  'printer.networkUse': 'Verwenden',
  'printer.networkReachable': 'Der Server erreicht den Drucker',
  'printer.networkBadAddress': 'Das ist keine Adresse. Beispiel: 192.168.1.50',
  'printer.model': 'Modell',
  'printer.modelHintUsb': 'Ein USB-Drucker meldet sein Modell selbst.',
  'printer.modelHintNetwork': 'Ein Netzwerkdrucker meldet sein Modell nicht. Wähle es hier, sonst passt der Druckauftrag nicht zum Drucker.',
  'printer.autoOffUsbOnly': 'Die Abschaltzeit des Druckers lässt sich nur über USB lesen und einstellen.',
  'printer.error.bad-address': 'Das ist keine Drucker-Adresse. Beispiel: 192.168.1.50',
  'printer.error.not-local': 'Der Server druckt nur auf Adressen im eigenen Netz (Port 9100). Andere Drucker muss der Betreiber des Servers in NETWORK_PRINTERS eintragen.',
  'printer.error.network-unreachable': 'Der Netzwerkdrucker antwortet nicht. Ist er eingeschaltet, im selben Netz, und stimmt die Adresse?',
  'printer.error.settings-usb-only': 'Die im Drucker gespeicherten Einstellungen lassen sich nur über USB lesen und ändern.',
  'printer.error.server-too-old': 'Dieser Server kann noch keine Netzwerkdrucker ansprechen. Aktualisiere Labelwerk auf dem Server.',
  'printers.title': 'Unterstützte Drucker',
  'printers.count': '{count} Modelle',
  'printers.intro': 'Labelwerk druckt auf Brother-QL-Etikettendruckern, ohne Treiber. «Getestet» heisst: darauf wurde wirklich gedruckt. Die übrigen Modelle erhalten den Auftrag, den ihre Dokumentation verlangt – bestätigt hat das noch niemand.',
  'printers.tested': 'getestet',
  'printers.upTo': 'Rollen bis {width} mm',
  'printers.twoColor': 'Druck schwarz/rot',
  'printers.noCutter': 'ohne automatischen Schneider',
  'printers.usb': 'USB',
  'printers.lan': 'LAN',
  'printers.wifi': 'WLAN',
  'printers.bluetooth': 'Bluetooth',
  'printers.howConnected': 'USB: direkt am Computer (WebUSB) oder am Server. LAN und WLAN: über den Server, mit der Adresse des Druckers. Über Bluetooth druckt Labelwerk nicht.',
  'printers.notSupported': 'Noch nicht unterstützt: P-touch-Bandgeräte (PT-Serie mit TZe-Bändern) und Drucker anderer Hersteller.',
  'printers.report': 'Du hast eines der ungetesteten Modelle? Eine Rückmeldung hilft, die Liste zu vervollständigen:',
  'printer.autoOff': 'Automatisches Ausschalten',
  'printer.autoOffHint': 'Nach dieser Zeit ohne Auftrag schaltet sich der Drucker selbst aus und ist für den Server unsichtbar, bis jemand die Einschalttaste drückt. Die Einstellung wird im Drucker gespeichert. Brother dokumentiert den Befehl dafür nicht; es ist derselbe, den Brothers eigenes Einstellprogramm sendet.',
  'printer.autoOffNever': 'Nie ausschalten',
  'printer.autoOffMinutes': 'Nach {count} Minuten',
  'printer.autoOffReading': 'Wird vom Drucker gelesen …',
  'printer.autoOffSave': 'Im Drucker speichern',
  'printer.autoOffSaved': 'Gespeichert',
  'printer.autoOffRetry': 'Erneut lesen',
  'printer.error.settings': 'Der Drucker hat seine Einstellungen nicht herausgegeben oder die Änderung nicht angenommen.',
  'printer.scanUsb': 'USB-Geräte scannen',
  'printer.scanUsbHint': 'Zeigt bereits verbundene Brother-Drucker',
  'printer.scanUsbNew': 'Neuen Drucker koppeln',
  'printer.scanUsbNewHint': 'Öffnet den USB-Gerätedialog des Browsers',
  'printer.foundDevices': 'Gefundene Geräte',
  'printer.noUsbDevices': 'Keine gekoppelten Brother-Drucker gefunden',
  'printer.useThis': 'Verwenden',

  // Label selector
  'label.printer': 'Drucker:',
  'label.label': 'Etikett:',
  'label.customSize': 'Eigene Masse',
  'label.autoLength': 'Auto-Länge',
  'label.width': 'Breite (mm)',
  'label.length': 'Länge (mm)',
  'label.max': 'max {value}mm',
  'label.continuous': 'Endlos (Auto-Länge)',
  'label.apply': 'Anwenden',
  'label.background': 'Hintergrund:',
  'label.white': 'Weiss',

  // Toolbar
  'tool.text': 'Text',
  'tool.code': 'Code...',
  'tool.image': 'Bild',
  'tool.rect': 'Rechteck',
  'tool.circle': 'Kreis',
  'tool.line': 'Linie',
  'tool.freehand': 'Freihand',
  'tool.curve': 'Kurve (3 Punkte)',
  'tool.undo': 'Rückgängig (Ctrl+Z)',
  'tool.redo': 'Wiederherstellen (Ctrl+Y)',
  'tool.duplicate': 'Duplizieren',
  'tool.delete': 'Löschen',
  'tool.moreTools': 'Weitere Werkzeuge',
  'tool.addText': 'Text hinzufügen',
  'tool.addBarcode': 'Barcode hinzufügen',
  'tool.addQR': 'QR-Code hinzufügen',
  'tool.addImage': 'Bild hinzufügen',
  'tool.addRect': 'Rechteck hinzufügen',
  'tool.addLine': 'Linie hinzufügen',
  'tool.barcodeQuick': 'Barcode (schnell)',
  'tool.qrQuick': 'QR-Code (schnell)',

  // Canvas
  'canvas.grid': 'Raster',
  'canvas.snap': 'Fang',
  'canvas.guides': '{count} Hilfslinien',
  'canvas.guidesHint': 'Aus Lineal ziehen = Hilfslinie',
  'canvas.zoomIn': 'Vergrössern',
  'canvas.zoomOut': 'Verkleinern',
  'canvas.zoomReset': 'Zoom zurücksetzen',
  'canvas.zoomFit': 'Einpassen',
  'canvas.gridSize': 'Raster:',

  // Layers
  'layers.title': 'Ebenen',
  'layers.noElements': 'Keine Elemente',
  'layers.moveUp': 'Nach vorne',
  'layers.moveDown': 'Nach hinten',
  'layers.lock': 'Sperren',
  'layers.unlock': 'Entsperren',
  'layers.show': 'Einblenden',
  'layers.hide': 'Ausblenden',

  // Properties
  'props.title': 'Eigenschaften',
  'props.selectHint': 'Wähle ein Element aus, um seine Eigenschaften zu bearbeiten.',
  'props.locked': 'Element ist gesperrt — entsperren im Ebenen-Panel.',
  'props.position': 'Position',
  'props.rotation': 'Rotation',
  'props.layer': 'Ebene',
  'props.layerFront': 'Ganz vorne',
  'props.layerBack': 'Ganz hinten',
  'props.layerUp': 'Eins vor',
  'props.layerDown': 'Eins zurück',
  'props.opacity': 'Transparenz ({value}%)',
  'props.font': 'Schriftart',
  'props.fontSize': 'Grösse',
  'props.textAlign': 'Textausrichtung',
  'props.alignLeft': 'Links',
  'props.alignCenter': 'Mitte',
  'props.alignRight': 'Rechts',
  'props.stroke': 'Rahmenfarbe',
  'props.strokeWidth': 'Rahmenstärke',
  'props.background': 'Hintergrund',
  'props.transparent': 'Transparent',
  'props.cornerRadius': 'Eckenradius',
  'props.offset': 'Offset',
  'props.offsetAll': 'Alle gleich',
  'props.offsetTop': 'Oben',
  'props.offsetRight': 'Rechts',
  'props.offsetBottom': 'Unten',
  'props.offsetLeft': 'Links',
  'props.searchFont': 'Schriftart suchen...',
  'props.rotateCCW': '90° gegen Uhrzeigersinn',
  'props.rotateCW': '90° im Uhrzeigersinn',
  'props.rotateReset': 'Rotation zurücksetzen',

  // Templates
  'templates.title': 'Vorlagen',
  'templates.default': 'Standard-Vorlagen',
  'templates.my': 'Meine Vorlagen',
  'templates.noOwn': 'Eigene Vorlagen legst du mit «Speichern» in der Kopfzeile an.',
  'templates.load': 'Laden',
  'templates.delete': 'Löschen',
  'templates.saveName': 'Vorlagenname:',
  'templates.saved': 'Vorlage gespeichert!',

  // Print dialog
  'printDialog.title': 'Drucken',
  'printDialog.preview': 'Druckvorschau',
  'printDialog.label': 'Etikett:',
  'printDialog.size': 'Druckgrösse:',
  'printDialog.auto': '(auto)',
  'printDialog.copies': 'Anzahl:',
  'printDialog.notConnected': 'Drucker nicht verbunden. Bitte zuerst verbinden.',
  'printDialog.cancel': 'Abbrechen',
  'printDialog.print': '{count}x Drucken',
  'printDialog.printing': 'Druckt...',
  'printDialog.systemPrint': 'Über System',
  'printDialog.media': 'Eingelegtes Medium: {width}mm {type}',
  'printDialog.dieCut': 'gestanzt',
  'printDialog.continuous': 'endlos',
  'printDialog.loadedMedia': 'Im Drucker eingelegt: {media}',
  'printDialog.noMedia': 'Der Drucker erkennt keine Rolle. Bitte Rolle einlegen und Abdeckung schliessen.',
  'printDialog.mismatchTitle': 'Rolle und Etikett passen nicht zusammen',
  'printDialog.mismatchLoaded': 'Im Drucker eingelegt: {media}',
  'printDialog.mismatchSelected': 'Im Editor gewählt: {label}',
  'printDialog.mismatchHint': 'Der Drucker würde diesen Auftrag ablehnen (rote LED blinkt, nichts wird gedruckt).',
  'printDialog.switchLabel': 'Auf {label} umstellen',
  'printDialog.wrongPrinter': 'Der {printer} kann diese Rolle nicht bedrucken: {label}. Wähle ein anderes Etikett oder in den Einstellungen das richtige Druckermodell.',

  // Code dialog
  'code.title': 'Code einfügen',
  'code.paneType': 'Code-Art',
  'code.paneContent': 'Inhalt',
  'code.scan': 'Scannen',
  'code.search': 'Code suchen...',
  'code.selected': 'Ausgewählt:',
  'code.data': 'Inhalt / Daten',
  'code.fields': 'Felder',
  'code.scale': 'Grösse (Skalierung: {value}x)',
  'code.scaleSmall': 'Klein',
  'code.scaleLarge': 'Gross',
  'code.errorCorrection': 'Fehlerkorrektur',
  'code.colors': 'Farben',
  'code.barColor': 'Code-Farbe',
  'code.bgColor': 'Hintergrund',
  'code.name': 'Code-Name',
  'code.save': 'Speichern',
  'code.cancel': 'Abbrechen',
  'code.insert': 'Einfügen',
  'code.insertNew': 'Neu einfügen',
  'code.replace': 'Ersetzen',
  'code.library': 'Bibliothek',
  'code.recentlyCreated': 'Zuletzt erstellt',
  'code.saved': 'Gespeichert',
  'code.noSaved': 'Noch keine Codes gespeichert',
  'code.imported': '{count} Code(s) importiert',
  'code.importFailed': 'Import fehlgeschlagen — ungültige Datei',
  'code.invalidData': 'Ungültige Daten',
  'code.enterData': 'Daten eingeben für Vorschau',
  'code.generateError': 'Fehler beim Erstellen des Codes. Bitte Daten prüfen.',

  // Scanner
  'scanner.title': 'Code scannen',
  'scanner.starting': 'Kamera wird gestartet …',
  'scanner.noCamera': 'Keine Kamera gefunden',
  'scanner.retry': 'Erneut versuchen',
  'scanner.switchCamera': 'Kamera wechseln',
  'scanner.detected': 'Code erkannt',
  'scanner.type': 'Typ:',
  'scanner.data': 'Daten:',
  'scanner.accept': 'Übernehmen',
  'scanner.cancel': 'Abbrechen',
  'scanner.cameraFailed': 'Kamera-Zugriff fehlgeschlagen',

  // Settings
  'settings.title': 'Einstellungen',
  'settings.general': 'Allgemein',
  'settings.editor': 'Editor',
  'settings.print': 'Drucken',
  'settings.log': 'Log',
  'settings.about': 'Info',
  'settings.appearance': 'Erscheinungsbild',
  'settings.light': 'Hell',
  'settings.dark': 'Dunkel',
  'settings.system': 'Vom Browser',
  'settings.language': 'Sprache',
  'settings.languageHint': 'Änderung wird sofort wirksam',
  'settings.autoSave': 'Automatisch speichern',
  'settings.autoSaveDesc': 'Vorlagen automatisch sichern',
  'settings.autoSaveInterval': 'Intervall:',
  'settings.seconds': 'Sekunden',
  'settings.undoSteps': 'Max. Rückgängig-Schritte:',
  'settings.history': 'Verlauf',
  'settings.defaultFont': 'Standard-Schriftart',
  'settings.defaultFontSize': 'Standard-Schriftgrösse',
  'settings.showRulers': 'Lineale anzeigen',
  'settings.showRulersDesc': 'Lineale am Rand des Canvas',
  'settings.snapToObjects': 'An Objekten ausrichten',
  'settings.snapToObjectsDesc': 'Elemente snappen an andere Elemente',
  'settings.defaultGridSize': 'Standard-Rastergrösse',
  'settings.pixels': 'Pixel',
  'settings.defaultBarColor': 'Standard Code-Farbe',
  'settings.defaultBgColor': 'Standard Hintergrundfarbe',
  'settings.defaultCopies': 'Standard-Kopien',
  'settings.printMargin': 'Druckrand',
  'settings.printMarginHint': 'Zusätzlicher Rand um das gedruckte Etikett',
  'settings.highQuality': 'Hohe Qualität (600 DPI)',
  'settings.highQualityDesc': 'Druckt in höherer Auflösung (langsamer)',
  'settings.highQualityHint': 'Nur verfügbar bei QL-580N, QL-600, QL-800/810W/820NWB',
  'settings.printTip': 'Für beste Ergebnisse bei Barcodes verwende die Standard-Auflösung (300 DPI). Hohe Auflösung ist hauptsächlich für Texte und Grafiken nützlich.',
  'settings.reset': 'Zurücksetzen',
  'settings.export': 'Exportieren',
  'settings.import': 'Importieren',
  'settings.cancel': 'Abbrechen',
  'settings.save': 'Speichern',
  'settings.settingsImported': 'Einstellungen importiert',
  'settings.importFailed': 'Import fehlgeschlagen — ungültige Datei',
  'settings.clearAll': 'Alle Daten löschen',
  'settings.clearConfirm': 'Alle gespeicherten Daten (Vorlagen, Codes, Einstellungen) löschen?',
  'settings.clearDone': 'Alle Daten gelöscht. Seite wird neu geladen.',
  'settings.detectedAuto': 'Wird automatisch erkannt wenn per USB verbunden',
  'settings.followsBrowser': 'Folgt der Browser-Einstellung (aktuell: {mode})',
  'settings.alwaysDark': 'Immer dunkles Design',
  'settings.alwaysLight': 'Immer helles Design',
  'settings.aboutVersion': 'Version {version}',
  'settings.aboutDesc': 'Etiketten-Editor im Browser für Brother-QL-Drucker. Druckt ohne Treiber: direkt über USB (WebUSB) oder über den Server auf USB- und Netzwerkdrucker.',
  'settings.aboutAllModels': '18 Brother-QL-Modelle von QL-500 bis QL-1115NWB – die Liste steht unter «Drucker»',
  'settings.aboutChrome': 'WebUSB erfordert Chrome oder Edge (nicht Firefox/Safari)',
  'settings.aboutMobile': 'Funktioniert auf Android-Smartphones über Chrome',
  'settings.aboutLocal': 'Alle Daten werden lokal im Browser gespeichert',
  'settings.shortcuts': 'Tastaturkürzel',
  'settings.storage': 'Speicher',

  // Log
  'log.entries': 'Einträge',
  'log.search': 'Suchen...',
  'log.level': 'Level',
  'log.categories': 'Kategorien',
  'log.autoScroll': 'Auto-Scroll',
  'log.export': 'Export',
  'log.clear': 'Leeren',
  'log.noEntries': 'Keine Log-Einträge',
  'log.noEntriesFilter': 'Keine Log-Einträge für diesen Filter',
  'log.showAll': 'Alle anzeigen',
  'log.errors': 'Fehler',
  'log.warnings': 'Warnungen',
  'log.info': 'Info',
  'log.debug': 'Debug',
  'log.exportVisibleTxt': 'Sichtbares als .txt',
  'log.exportVisibleTxtDesc': 'Gefilterte Einträge als Textdatei ({count} Zeilen)',
  'log.exportFilteredJson': 'Gefiltertes als .json',
  'log.exportFilteredJsonDesc': 'Aktuelle Ansicht mit allen Details ({count} Einträge)',
  'log.exportAllJson': 'Komplettes Log als .json',
  'log.exportAllJsonDesc': 'Alle Einträge + Systeminfo ({count} Einträge)',

  // Color picker
  'color.transparent': 'Transparent',
  'color.recent': 'Zuletzt',

  // Fonts
  'fonts.bundled': 'Gebündelt',
  'fonts.webSafe': 'Web-Standard',
  'fonts.system': 'System ({count})',
  'fonts.loading': 'System-Schriften werden geladen...',

  // General
  'general.cancel': 'Abbrechen',
  'general.close': 'Schliessen',
  'general.mm': 'mm',
}

// ── Runtime ──
const LOADERS: Record<Exclude<Locale, 'de'>, () => Promise<{ default: Translations }>> = {
  en: () => import('./locales/en'),
  fr: () => import('./locales/fr'),
  it: () => import('./locales/it'),
  es: () => import('./locales/es'),
  pt: () => import('./locales/pt'),
  nl: () => import('./locales/nl'),
  ja: () => import('./locales/ja'),
}
const loaded: Partial<Record<Locale, Translations>> = { de }

let currentLocale: Locale = 'de'
const listeners: Set<() => void> = new Set()

const isLocale = (value: string | null | undefined): value is Locale => !!value && value in LOCALE_NAMES

async function load(locale: Locale): Promise<boolean> {
  if (loaded[locale]) return true
  try {
    loaded[locale] = (await LOADERS[locale as Exclude<Locale, 'de'>]()).default
    return true
  } catch (err) {
    logger.warn('app', `Sprache ${locale} konnte nicht geladen werden`, err)
    return false
  }
}

/** The browser's language if the app speaks it, English otherwise */
function detectBrowserLocale(): Locale {
  for (const language of navigator.languages ?? [navigator.language]) {
    const short = language?.slice(0, 2).toLowerCase()
    if (isLocale(short)) return short
  }
  return 'en'
}

/** Call before the first render, so the app does not start in the wrong language */
export async function initLocale(): Promise<void> {
  const stored = localStorage.getItem(STORAGE_KEY)
  const wanted = isLocale(stored) ? stored : detectBrowserLocale()
  if (await load(wanted)) currentLocale = wanted
  document.documentElement.lang = currentLocale
  logger.info('app', `Sprache: ${LOCALE_NAMES[currentLocale]} (${currentLocale})`)
}

export function getLocale(): Locale {
  return currentLocale
}

export function setLocale(locale: Locale) {
  localStorage.setItem(STORAGE_KEY, locale)
  void load(locale).then((ok) => {
    if (!ok) return
    currentLocale = locale
    document.documentElement.lang = locale
    logger.info('app', `Sprache geändert: ${LOCALE_NAMES[locale]}`)
    listeners.forEach(fn => fn())
  })
}

export function t(key: string, params?: Record<string, string | number>): string {
  let text = loaded[currentLocale]?.[key] ?? de[key] ?? key
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v))
    }
  }
  return text
}

export function subscribeLocale(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
