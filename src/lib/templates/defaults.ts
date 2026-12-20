import type { Template, TemplateCode } from '../../types'
import { text, block, frame, rule, ring, triangle, code, templateJSON, type Obj } from './dsl'

/** Built-in templates. For the layout helpers and the units used, see dsl.ts. */

export const TEMPLATE_CATEGORIES = ['shipping', 'office', 'storage', 'household', 'signs', 'codes'] as const
export type TemplateCategory = typeof TEMPLATE_CATEGORIES[number]

function template(
  id: string, name: string, category: TemplateCategory, labelSizeId: string,
  objects: Obj[], codes?: TemplateCode[],
): Template {
  return { id: `default-${id}`, name, category, labelSizeId, canvasJSON: templateJSON(objects), codes, createdAt: 0, updatedAt: 2 }
}

// Label ids used below
const ADDRESS_29x90 = 'dk-11201'
const SHIPPING_62x100 = 'dk-11202'
const FOLDER_17x87 = 'dk-11203'
const SMALL_17x54 = 'dk-11204'
const ROUND_58 = 'dk-11207'
const ADDRESS_38x90 = 'dk-11208'
const ROUND_24 = 'dk-11218'
const MULTI_39x48 = 'dk-11220'
const SQUARE_23 = 'dk-11221'
const ENDLESS_62 = 'dk-22205'
const ENDLESS_29 = 'dk-22210'
const ENDLESS_12 = 'dk-22214'

const WIFI_DATA = 'WIFI:T:WPA;S:Gast-WLAN;P:Passwort123;;'
const VCARD_DATA = [
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Mustermann;Max', 'FN:Max Mustermann', 'ORG:Muster AG',
  'TEL:+41311234567', 'EMAIL:max@example.com', 'END:VCARD',
].join('\n')

export const DEFAULT_TEMPLATES: Template[] = [
  // ── Adresse & Versand ──
  template('address', 'Adress-Etikett', 'shipping', ADDRESS_29x90, [
    text(5, 4, 80, 'Max Mustermann', 5.5, { bold: true }),
    text(5, 11.5, 80, 'Musterstrasse 42', 4.5),
    text(5, 17.5, 80, '3000 Bern', 4.5),
  ]),
  template('sender', 'Absender-Etikett', 'shipping', SMALL_17x54, [
    text(4, 2.2, 46, 'ABSENDER', 2.2, { bold: true }),
    text(4, 5.2, 46, 'Max Mustermann', 3.4, { bold: true }),
    text(4, 9.6, 46, 'Musterstrasse 42 · 3000 Bern', 2.8),
  ]),
  template('shipping', 'Versand-Etikett', 'shipping', SHIPPING_62x100, [
    text(5, 4, 90, 'Absender: Muster AG · Musterstrasse 1 · 3000 Bern', 2.8),
    rule(5, 9, 90),
    text(5, 12, 90, 'EMPFÄNGER', 3, { bold: true }),
    text(5, 18, 90, 'Erika Beispiel', 8, { bold: true }),
    text(5, 29, 90, 'Beispielweg 7', 6.5),
    text(5, 38, 90, '8000 Zürich', 6.5),
    rule(5, 49, 90),
    text(5, 51.5, 90, 'Inhalt: ________________     Gewicht: ______ kg', 3.2),
  ]),
  template('parcel-barcode', 'Paket-Etikett mit Sendungsnummer', 'shipping', ENDLESS_62, [
    block(3, 3, 94, 9),
    text(5, 4.3, 90, 'PAKET', 5.6, { bold: true, white: true }),
    text(5, 4.9, 90, 'Sendung 1 von 1', 3.6, { white: true, align: 'right' }),
    text(5, 15, 90, 'Erika Beispiel', 7, { bold: true }),
    text(5, 24, 90, 'Beispielweg 7', 5.5),
    text(5, 31, 90, '8000 Zürich', 5.5),
    rule(3, 39.5, 94),
  ], [
    code('code128', 'Code 128', 'CH-2026-000123', 5, 41.5, 90, 18),
  ]),
  template('fragile', 'Vorsicht zerbrechlich', 'shipping', SHIPPING_62x100, [
    frame(4.5, 4.5, 91, 53, 1.2),
    triangle(10, 15, 27, 24),
    text(10, 21.5, 27, '!', 15, { bold: true, white: true, align: 'center' }),
    text(41, 12, 52, 'VORSICHT', 9.5, { bold: true }),
    text(41, 25, 52, 'ZERBRECHLICH', 5.8, { bold: true }),
    text(41, 35, 52, 'Bitte nicht werfen und nicht stapeln', 3.4),
  ]),
  template('moving-box', 'Umzugskarton', 'shipping', SHIPPING_62x100, [
    block(4, 4, 92, 14),
    text(6, 6.4, 88, 'ZIMMER: KÜCHE', 8, { bold: true, white: true }),
    text(6, 22, 88, 'Inhalt:', 4, { bold: true }),
    rule(6, 35, 88),
    rule(6, 43, 88),
    frame(6, 48, 5, 5, 0.4),
    text(13, 48.5, 30, 'Zerbrechlich', 3.6),
    frame(46, 48, 5, 5, 0.4),
    text(53, 48.5, 20, 'Schwer', 3.6),
    text(70, 47.2, 24, 'Nr. 07', 5.5, { bold: true, align: 'right' }),
  ]),

  // ── Büro & Organisation ──
  template('folder', 'Ordnerrücken schmal', 'office', FOLDER_17x87, [
    text(4, 4.3, 79, 'Rechnungen 2026', 7, { bold: true, align: 'center' }),
  ]),
  template('folder-wide', 'Ordnerrücken breit (hochkant)', 'office', ENDLESS_62, [
    // Rotated: when the label is stuck upright on the spine, the text reads normally
    text(114, 2, 58, 'STEUERN', 9, { bold: true, align: 'center', rotated: true }),
    block(100, 8, 0.4, 46),
    text(96, 2, 58, '2026', 14, { bold: true, align: 'center', rotated: true }),
    text(76, 2, 58, 'Belege · Quittungen', 4.5, { align: 'center', rotated: true }),
    block(66, 8, 0.4, 46),
    text(60, 2, 58, '01', 20, { bold: true, align: 'center', rotated: true }),
    text(14, 2, 58, 'Aufbewahren bis 2036', 3.5, { align: 'center', rotated: true }),
  ]),
  template('name-badge', 'Namensschild', 'office', ENDLESS_62, [
    block(3, 3, 86, 13),
    text(3, 6, 86, 'HALLO, ICH HEISSE', 6, { bold: true, white: true, align: 'center' }),
    text(3, 23, 86, 'Vorname', 16, { bold: true, align: 'center' }),
    text(3, 46, 86, 'Firma / Abteilung', 5.5, { align: 'center' }),
    block(3, 56, 86, 3),
  ]),
  template('visitor', 'Besucherausweis', 'office', SHIPPING_62x100, [
    block(4, 4, 92, 12),
    text(4, 5.7, 92, 'BESUCHER', 7.5, { bold: true, white: true, align: 'center' }),
    text(6, 19.5, 56, 'Name', 3, { bold: true }),
    rule(6, 30.5, 56),
    text(6, 33, 56, 'Firma', 3, { bold: true }),
    rule(6, 44, 56),
    text(6, 46.5, 56, 'Besuch bei', 3, { bold: true }),
    rule(6, 57, 56),
    text(68, 19.5, 26, 'Datum', 3, { bold: true }),
    rule(68, 30.5, 26),
    text(68, 33, 26, 'Ausweis-Nr.', 3, { bold: true }),
    text(68, 40, 26, '001', 10, { bold: true, align: 'center' }),
  ]),
  template('cable', 'Kabel-Etikett (Fähnchen)', 'office', ENDLESS_12, [
    // Printed twice: fold the label around the cable at the line
    text(3, 3.6, 36, 'LAN 1 · Switch', 4, { bold: true, align: 'center' }),
    block(40.8, 2, 0.4, 8),
    text(43, 3.6, 36, 'LAN 1 · Switch', 4, { bold: true, align: 'center' }),
  ]),
  template('type-plate', 'Typenschild mit Seriennummer', 'office', ADDRESS_38x90, [
    frame(3.8, 2.8, 82.4, 32.4, 0.5, 1.5),
    text(6.5, 5, 50, 'Muster AG', 5, { bold: true }),
    text(6.5, 12, 50, 'Modell: MX-200', 3.4),
    text(6.5, 17, 50, 'Serien-Nr.: SN-2026-000123', 3.4),
    text(6.5, 22, 50, 'Baujahr: 2026', 3.4),
    text(6.5, 28.5, 50, '230 V ~ 50 Hz · 120 W', 3),
  ], [
    code('datamatrix', 'Data Matrix', 'SN-2026-000123', 60, 7, 23, 23),
  ]),
  template('key-tag', 'Schlüssel-Etikett', 'office', SQUARE_23, [
    text(3.5, 5.5, 16, 'Keller', 4.2, { bold: true, align: 'center' }),
    text(3.5, 12, 16, 'Nr. 3', 3.4, { align: 'center' }),
  ]),

  // ── Lager & Inventar ──
  template('inventory', 'Inventar-Etikett mit QR-Code', 'storage', ADDRESS_29x90, [
    text(5, 3.5, 56, 'Eigentum von', 2.6),
    text(5, 7, 56, 'Muster AG', 5.2, { bold: true }),
    text(5, 14.5, 56, 'Inv.-Nr. 2026-0001', 3.6),
    text(5, 20, 56, 'Standort: Büro 2', 3),
  ], [
    code('qrcode', 'QR-Code', 'INV-2026-0001', 64, 3.5, 22, 22),
  ]),
  template('shelf-location', 'Lagerplatz mit Barcode', 'storage', ADDRESS_29x90, [
    text(5, 3, 48, 'A-03-2', 12, { bold: true }),
    text(5, 19.5, 48, 'Regal A · Fach 3 · Ebene 2', 2.8),
  ], [
    code('code128', 'Code 128', 'A-03-2', 55, 4, 30, 20),
  ]),
  template('shelf-strip', 'Regal-Beschriftung', 'storage', ENDLESS_29, [
    text(3, 4.5, 82, 'Schrauben M4 × 20', 8, { bold: true }),
    text(3, 16.5, 82, 'Edelstahl A2 · 200 Stück', 4),
  ]),
  template('storage-box', 'Kisten-Etikett mit Inhalt', 'storage', ENDLESS_62, [
    block(3, 3, 84, 11),
    text(5, 4.8, 80, 'KISTE 12', 6.5, { bold: true, white: true }),
    text(5, 17.3, 54, 'Weihnachtsdeko', 6, { bold: true }),
    text(5, 26, 54, 'Kugeln, Lichterketten, Baumspitze, Krippe', 3.6),
    text(5, 38, 54, 'Standort: Keller, Regal 2', 3.4),
    rule(3, 48, 84),
    text(5, 51, 80, 'Zuletzt geprüft: __________', 3),
  ], [
    code('qrcode', 'QR-Code', 'KISTE-12', 62, 17, 25, 25),
  ]),
  template('product-ean', 'Artikel-Etikett mit EAN', 'storage', ADDRESS_29x90, [
    text(5, 4, 46, 'Bio-Honig', 5.5, { bold: true }),
    text(5, 11.2, 46, 'Wildblüte · 500 g', 3.5),
    text(5, 17.5, 46, 'CHF 9.90', 5, { bold: true }),
  ], [
    code('ean13', 'EAN-13', '7612345678900', 52, 3.5, 34, 22),
  ]),
  template('price-tag', 'Preisschild', 'storage', MULTI_39x48, [
    text(4, 3, 40, 'Bio-Honig 500 g', 4, { bold: true, align: 'center' }),
    rule(4, 9.5, 40),
    text(4.5, 13.2, 10, 'CHF', 3.2, { bold: true }),
    text(12, 11, 32, '9.90', 13, { bold: true, align: 'center' }),
    rule(4, 27.5, 40),
    text(4, 29, 40, '100 g = CHF 1.98', 2.8, { align: 'center' }),
    text(4, 33, 40, 'Art.-Nr. 10234', 2.4, { align: 'center' }),
  ]),
  template('cloakroom', 'Garderoben-Nummer', 'storage', MULTI_39x48, [
    text(4, 3, 40, 'GARDEROBE', 3.2, { bold: true, align: 'center' }),
    text(4, 7, 40, '042', 15, { bold: true, align: 'center' }),
  ], [
    code('code128', 'Code 128', '042', 6, 25.5, 36, 11),
  ]),

  // ── Haushalt & Küche ──
  template('pantry', 'Vorratsglas', 'household', ADDRESS_29x90, [
    text(5, 3.5, 80, 'MEHL', 11, { bold: true, align: 'center' }),
    rule(25, 17.6, 40),
    text(5, 19.2, 80, 'Typ 550 · haltbar bis 12/2027', 3.6, { align: 'center' }),
  ]),
  template('freezer', 'Gefrier-Etikett', 'household', ADDRESS_29x90, [
    text(5, 3.3, 50, 'Inhalt', 2.6, { bold: true }),
    text(5, 6.6, 80, 'Bolognese', 7, { bold: true }),
    rule(5, 15.8, 80, 0.2),
    text(5, 17, 27, 'Eingefroren am', 2.4, { bold: true }),
    text(5, 20.3, 27, '20.12.2026', 4.2),
    text(36, 17, 20, 'Portionen', 2.4, { bold: true }),
    text(36, 20.3, 20, '4', 4.2),
    text(60, 17, 25, 'Haltbar bis', 2.4, { bold: true }),
    text(60, 20.3, 25, '06/2027', 4.2),
  ]),
  template('opened', 'Geöffnet am / Haltbar bis', 'household', SMALL_17x54, [
    text(4, 2.6, 22, 'Geöffnet am', 2.4, { bold: true }),
    text(4, 6.4, 22, '__.__.____', 4),
    block(26.8, 2.6, 0.3, 11),
    text(29, 2.6, 21, 'Haltbar bis', 2.4, { bold: true }),
    text(29, 6.4, 21, '__.__.____', 4),
  ]),
  template('homemade', 'Hausgemacht (rund)', 'household', ROUND_58, [
    ring(29, 29, 24.4, 0.6),
    ring(29, 29, 22.6, 0.25),
    text(9, 13, 40, 'HAUSGEMACHT', 3.4, { bold: true, align: 'center' }),
    text(7, 19.5, 44, 'Erdbeer-', 7, { bold: true, align: 'center' }),
    text(7, 27.5, 44, 'Konfitüre', 7, { bold: true, align: 'center' }),
    text(9, 39, 40, 'Sommer 2026', 3.6, { align: 'center' }),
  ]),
  template('belongs-to', 'Namensaufkleber «gehört»', 'household', SMALL_17x54, [
    text(4, 2.2, 46, 'Dieses Buch gehört', 2.6, { align: 'center' }),
    text(4, 6, 46, 'Lena Muster', 5.5, { bold: true, align: 'center' }),
  ]),
  template('plant', 'Pflanzen-Etikett', 'household', FOLDER_17x87, [
    text(4, 2.5, 60, 'Tomate «San Marzano»', 5, { bold: true }),
    text(4, 9.3, 60, 'Solanum lycopersicum', 3, { italic: true }),
    text(65, 2.8, 18, 'Aussaat', 2.4, { bold: true, align: 'right' }),
    text(65, 6, 18, '03/2026', 3.6, { align: 'right' }),
  ]),
  template('gift', 'Geschenkanhänger', 'household', MULTI_39x48, [
    text(5, 3.5, 38, 'Für', 3.4, { italic: true }),
    text(4, 8.5, 40, 'Anna', 8.5, { bold: true, align: 'center' }),
    rule(10, 20.5, 28),
    text(4, 23, 40, 'Frohe Weihnachten!', 3.6, { align: 'center' }),
    text(5, 30, 38, 'von Max', 3.2, { italic: true, align: 'right' }),
  ]),

  // ── Hinweise & Schilder ──
  template('warning', 'Warnhinweis', 'signs', ENDLESS_62, [
    frame(3.5, 3.5, 110, 55, 1),
    triangle(8, 13, 36, 32),
    text(8, 21.5, 36, '!', 20, { bold: true, white: true, align: 'center' }),
    text(49, 10, 62, 'ACHTUNG', 11.5, { bold: true }),
    text(49, 26, 62, 'Hochspannung', 7, { bold: true }),
    text(49, 37.5, 62, 'Zutritt nur für Fachpersonal', 3.8),
  ]),
  template('do-not-switch-off', 'Nicht ausschalten', 'signs', ADDRESS_29x90, [
    block(3.5, 2.5, 83, 24, 1.5),
    text(3.5, 6.2, 83, 'NICHT AUSSCHALTEN!', 5.8, { bold: true, white: true, align: 'center' }),
    text(3.5, 16, 83, 'Server läuft – bei Fragen: IT, Tel. 123', 3.4, { white: true, align: 'center' }),
  ]),
  template('defective', 'Defekt – nicht benutzen', 'signs', ADDRESS_29x90, [
    frame(3.9, 2.9, 82.2, 23.2, 0.8),
    text(3.5, 4.4, 83, 'DEFEKT', 9, { bold: true, align: 'center' }),
    text(3.5, 16.6, 83, 'Nicht benutzen · gemeldet am: __________', 3.4, { align: 'center' }),
  ]),
  template('inspected', 'Prüfplakette', 'signs', MULTI_39x48, [
    frame(3.8, 2.8, 40.4, 33.4, 0.6, 2),
    text(4, 5, 40, 'GEPRÜFT', 6.5, { bold: true, align: 'center' }),
    rule(8, 13.5, 32),
    text(7, 15.5, 16, 'Datum', 2.4, { bold: true }),
    text(7, 19, 16, '12/2026', 3.8),
    text(26, 15.5, 16, 'Fällig', 2.4, { bold: true }),
    text(26, 19, 16, '12/2027', 3.8),
    text(7, 27, 34, 'Prüfer: __________', 3),
  ]),
  template('price-dot', 'Preispunkt (rund)', 'signs', ROUND_24, [
    ring(12, 12, 9.4, 0.4),
    text(3, 4.4, 18, 'nur', 2.6, { align: 'center' }),
    text(2.4, 7.6, 19.2, '5.–', 7.5, { bold: true, align: 'center' }),
  ]),

  // ── QR-Codes & Kontakt ──
  template('wifi', 'WLAN-Zugang mit QR-Code', 'codes', ENDLESS_62, [
    text(58, 6, 50, 'WLAN', 9, { bold: true }),
    text(58, 18.5, 50, 'Netzwerk', 2.8, { bold: true }),
    text(58, 22, 50, 'Gast-WLAN', 5.5),
    text(58, 31.5, 50, 'Passwort', 2.8, { bold: true }),
    text(58, 35, 50, 'Passwort123', 5.5),
    text(58, 49, 50, 'Kamera auf den Code richten', 2.8),
  ], [
    code('qrcode', 'QR-Code', WIFI_DATA, 4, 6, 50, 50),
  ]),
  template('qr-link', 'QR-Code mit Link', 'codes', ADDRESS_29x90, [
    text(31, 4.6, 54, 'Mehr Infos online', 4.6, { bold: true }),
    text(31, 11.8, 54, 'Einfach QR-Code scannen', 3.2),
    text(31, 18.4, 54, 'example.com', 3.4),
  ], [
    code('qrcode', 'QR-Code', 'https://example.com', 5, 3.5, 22, 22),
  ]),
  template('contact', 'Kontakt-Etikett (vCard)', 'codes', ENDLESS_62, [
    text(58, 8, 56, 'Max Mustermann', 6, { bold: true }),
    text(58, 16.5, 56, 'Muster AG', 4),
    rule(58, 24.5, 52),
    text(58, 27.5, 56, '+41 31 123 45 67', 4),
    text(58, 34, 56, 'max@example.com', 4),
    text(58, 49, 56, 'Kontakt scannen und speichern', 2.8),
  ], [
    code('qrcode', 'QR-Code', VCARD_DATA, 4, 6, 50, 50),
  ]),
]
