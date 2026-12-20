import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import { X, AlertCircle, Camera, Download, Upload, ChevronDown } from 'lucide-react'
import { renderCode, renderCodeToDataUrl, isQrCode, type CodeRenderSpec } from '../../lib/barcode'
import { STRUCTURED_CODES, getDefaultValues, type CodeField } from '../../lib/codeFields'
import {
  loadSavedCodes, saveCode, deleteSavedCode,
  loadRecentCodes, addRecentCode, generateCodeId,
  exportCodes, importCodes,
  type SavedCode,
} from '../../lib/codeStore'
import { useTranslation } from '../../hooks/useTranslation'

// The camera scanner (Tapirscan, WebAssembly) is only loaded when it is actually used
const CodeScanner = lazy(() => import('./CodeScanner').then(m => ({ default: m.CodeScanner })))

export interface CodeConfig {
  type: string
  label: string
  data: string
  scale: number
  ecLevel?: string
  barColor?: string
  bgColor?: string
  fieldValues?: Record<string, string>
}

interface CodeType {
  id: string
  label: string
  placeholder: string
  hint: string
}

const CODE_CATEGORIES = [
  {
    label: 'Standard Linear',
    codes: [
      { id: 'code128', label: 'Code 128', placeholder: '1234567890', hint: 'Alle ASCII-Zeichen (0-127). Automatische Zeichensatzwahl (A/B/C). Sehr verbreitet in Logistik und Handel.' },
      { id: 'code39', label: 'Code 39', placeholder: 'HELLO123', hint: 'Grossbuchstaben A-Z, Ziffern 0-9, Sonderzeichen: - . $ / + % und Leerzeichen.' },
      { id: 'code39ext', label: 'Code 39 Extended', placeholder: 'Hello!', hint: 'Voller ASCII-Zeichensatz (128 Zeichen) durch Zeichenpaare.' },
      { id: 'code93', label: 'Code 93', placeholder: 'TEST93', hint: 'Grossbuchstaben A-Z, Ziffern 0-9, Sonderzeichen: - . $ / + % und Leerzeichen. Kompakter als Code 39.' },
      { id: 'code93ext', label: 'Code 93 Extended', placeholder: 'Test!', hint: 'Voller ASCII-Zeichensatz (128 Zeichen).' },
      { id: 'code11', label: 'Code 11', placeholder: '12345-678', hint: 'Ziffern 0-9 und Bindestrich (-). Verwendet in der Telekommunikation.' },
      { id: 'rationalizedCodabar', label: 'Codabar', placeholder: 'A12345B', hint: 'Ziffern 0-9, Zeichen: - $ : / . +. Start/Stop-Zeichen: A, B, C oder D. Blutbanken, Bibliotheken.' },
      { id: 'msi', label: 'MSI Plessey', placeholder: '12345678', hint: 'Nur Ziffern 0-9. Verwendet für Lagerregale und Inventar.' },
      { id: 'plessey', label: 'Plessey UK', placeholder: '12345678', hint: 'Ziffern 0-9 und Buchstaben A-F (Hexadezimal). Bibliotheken UK.' },
      { id: 'telepen', label: 'Telepen', placeholder: 'HELLO', hint: 'Voller ASCII-Zeichensatz. Entwickelt in UK.' },
      { id: 'telepennumeric', label: 'Telepen Numeric', placeholder: '12345678', hint: 'Nur Ziffern, paarweise kodiert. Doppelte Datendichte.' },
      { id: 'channelcode', label: 'Channel Code', placeholder: '1234', hint: 'Ziffern 0-9. Sehr kompakt, 3-8 Stellen.' },
      { id: 'bc412', label: 'BC412', placeholder: '12345', hint: 'Ziffern 0-9 und Grossbuchstaben. Halbleiter-Industrie (IBM).' },
      { id: 'raw', label: 'Custom 1D', placeholder: '1234567890', hint: 'Benutzerdefinierte Balkenmuster.' },
    ],
  },
  {
    label: 'EAN / UPC',
    codes: [
      { id: 'ean13', label: 'EAN-13', placeholder: '5901234123457', hint: 'Genau 13 Ziffern (letzte = Prüfsumme). Weltweiter Produktcode im Einzelhandel.' },
      { id: 'ean8', label: 'EAN-8', placeholder: '96385074', hint: 'Genau 8 Ziffern (letzte = Prüfsumme). Für kleine Produkte.' },
      { id: 'ean14', label: 'EAN-14', placeholder: '14512345678906', hint: '14 Ziffern. Für Versandkartons und Paletten (Umverpackungen).' },
      { id: 'ean2', label: 'EAN-2 Addon', placeholder: '12', hint: '2 Ziffern. Zusatz für Zeitschriften (Ausgabennummer).' },
      { id: 'ean5', label: 'EAN-5 Addon', placeholder: '12345', hint: '5 Ziffern. Zusatz für Bücher (Preis).' },
      { id: 'upca', label: 'UPC-A', placeholder: '012345678905', hint: '12 Ziffern (letzte = Prüfsumme). Nordamerikanischer Produktcode.' },
      { id: 'upce', label: 'UPC-E', placeholder: '01234565', hint: '8 Ziffern. Komprimierte Version von UPC-A für kleine Produkte.' },
      { id: 'isbn', label: 'ISBN', placeholder: '978-3-16-148410-0', hint: 'ISBN-13 Buchnummer. Format: 978-X-XX-XXXXXX-X. Bindestriche optional.' },
      { id: 'ismn', label: 'ISMN', placeholder: '979-0-2600-0043-8', hint: 'Internationale Standardmusiknummer. Beginnt mit 979-0.' },
      { id: 'issn', label: 'ISSN', placeholder: '0317-8471', hint: 'Internationale Standardnummer für Zeitschriften. 8 Ziffern mit Bindestrich.' },
    ],
  },
  {
    label: 'ITF / 2 of 5',
    codes: [
      { id: 'interleaved2of5', label: 'Interleaved 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern, gerade Anzahl. Sehr verbreitet auf Kartons und in der Logistik.' },
      { id: 'itf14', label: 'ITF-14', placeholder: '15400141288763', hint: '14 Ziffern. Handelseinheiten und Umverpackungen (GTIN-14).' },
      { id: 'code2of5', label: 'Code 25 (Standard)', placeholder: '1234567890', hint: 'Nur Ziffern. Älterer Industriestandard.' },
      { id: 'industrial2of5', label: 'Industrial 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern. Industrie-Anwendungen.' },
      { id: 'iata2of5', label: 'IATA 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern. Luftfracht-Anwendungen (IATA).' },
      { id: 'datalogic2of5', label: 'Datalogic 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern. Datalogic-Variante.' },
      { id: 'coop2of5', label: 'COOP 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern. Italienische COOP-Variante.' },
      { id: 'matrix2of5', label: 'Matrix 2 of 5', placeholder: '1234567890', hint: 'Nur Ziffern. Matrix-Variante für Lagerverwaltung.' },
    ],
  },
  {
    label: 'Pharma / Gesundheit',
    codes: [
      { id: 'pharmacode', label: 'Pharmacode', placeholder: '12345', hint: 'Zahl von 3 bis 131070. Pharmazeutische Verpackungskontrolle.' },
      { id: 'pharmacode2', label: 'Pharmacode 2-Track', placeholder: '12345', hint: 'Zahl von 4 bis 64570080. Zweispuriger Pharmacode für mehr Kapazität.' },
      { id: 'pzn', label: 'PZN (Pharmazentralnr.)', placeholder: '1234567', hint: '7 Ziffern + Prüfziffer. Deutsche Pharmazentralnummer für Medikamente.' },
      { id: 'code32', label: 'Italian Pharmacode', placeholder: '12345678', hint: '8 Ziffern + Prüfziffer. Italienischer Arzneimittelcode (Codice 32).' },
      { id: 'hibccode128', label: 'HIBC Code 128', placeholder: '+A123BJC5D6E71', hint: 'HIBC-Format: Beginnt mit +, Buchstaben/Ziffern. Medizinprodukte und Gesundheitswesen.' },
      { id: 'hibccode39', label: 'HIBC Code 39', placeholder: '+A123BJC5D6E71', hint: 'HIBC im Code-39-Format. Medizinprodukte-Kennzeichnung.' },
    ],
  },
  {
    label: 'Logistik / Transport',
    codes: [
      { id: 'sscc18', label: 'SSCC-18', placeholder: '106141411234567897', hint: '18 Ziffern. Serial Shipping Container Code für Paletten und Container.' },
      { id: 'codablockf', label: 'Codablock F', placeholder: '1234567890', hint: 'Gestapelter Code 128. ASCII-Zeichen, grosse Datenmengen auf kleinem Raum.' },
      { id: 'code16k', label: 'Code 16K', placeholder: '1234567890', hint: 'Gestapelter Barcode, bis 77 ASCII-Zeichen oder 154 Ziffern.' },
      { id: 'code49', label: 'Code 49', placeholder: '1234567890', hint: 'Gestapelter Barcode, bis 49 ASCII-Zeichen. 2-8 Reihen.' },
      { id: 'flattermarken', label: 'Flattermarken', placeholder: '1234', hint: 'Einfacher Zahlcode, 1-4 Stellen. Druckindustrie Seitenmarkierung.' },
      { id: 'mands', label: 'Marks & Spencer', placeholder: '12345678', hint: '8 Ziffern. Marks & Spencer Einzelhandel UK.' },
    ],
  },
  {
    label: 'GS1 / DataBar',
    codes: [
      { id: 'gs1-128', label: 'GS1-128', placeholder: '(01)12345678901231', hint: 'GS1 Application Identifiers in Klammern, z.B. (01) = GTIN, (10) = Charge, (17) = Verfallsdatum. Logistik und Handel.' },
      { id: 'databaromni', label: 'GS1 DataBar Omni', placeholder: '0112345678901231', hint: '14 Ziffern (GTIN-14). Omnidirektional lesbar. POS-Einsatz.' },
      { id: 'databartruncated', label: 'GS1 DataBar Truncated', placeholder: '0112345678901231', hint: '14 Ziffern. Verkürzte Variante, nur mit Handscanner lesbar.' },
      { id: 'databarlimited', label: 'GS1 DataBar Limited', placeholder: '(01)15012345678907', hint: 'GTIN-14 beginnend mit 0 oder 1. Für kleine Produkte.' },
      { id: 'databarexpanded', label: 'GS1 DataBar Expanded', placeholder: '(01)12345678901231', hint: 'GS1 AIs, variable Länge. Zusatzinfos wie Gewicht, Verfallsdatum.' },
      { id: 'databarexpandedstacked', label: 'GS1 DataBar Exp. Stacked', placeholder: '(01)12345678901231', hint: 'Gestapelte Version von DataBar Expanded. Platzsparend.' },
      { id: 'databarstacked', label: 'GS1 DataBar Stacked', placeholder: '0112345678901231', hint: '14 Ziffern. Gestapelt für enge Flächen.' },
      { id: 'databarstackedomni', label: 'GS1 DataBar Stacked Omni', placeholder: '0112345678901231', hint: '14 Ziffern. Gestapelt, omnidirektional lesbar.' },
    ],
  },
  {
    label: '2D / Matrix Codes',
    codes: [
      { id: 'qrcode', label: 'QR-Code', placeholder: 'https://example.com', hint: 'Beliebiger Text, URLs, vCards, WLAN-Daten etc. Bis 4296 Zeichen. Fehlerkorrektur wählbar (L/M/Q/H).' },
      { id: 'microqrcode', label: 'Micro QR-Code', placeholder: 'Hello', hint: 'Kompakter QR-Code. Max. 35 Ziffern oder 21 Buchstaben. Für sehr kleine Flächen.' },
      { id: 'rectangularmicroqrcode', label: 'Rectangular Micro QR', placeholder: 'Hello', hint: 'Rechteckiger Micro-QR. Noch kompakter, für schmale Flächen.' },
      { id: 'swissqrcode', label: 'Swiss QR-Code', placeholder: 'SPC\n0200\n1\nCH4431999123000889012\nS\nMax Muster\nMusterstrasse\n1\n8000\nZürich\nCH\n\n\n\n\n\n\n\n1949.75\nCHF\nS\nPia Muster\nMusterstrasse\n1\n3000\nBern\nCH\nQRR\n210000000003139471430009017\nRechnung 2024-001\nEPD', hint: 'Schweizer QR-Rechnung (ISO 20022). Pflichtfelder: SPC-Header, IBAN, Empfänger (Name, Adresse, PLZ, Ort, Land), Betrag, Währung (CHF/EUR), Zahler, Referenztyp (QRR/SCOR/NON), Referenznummer. Zeilenumbruch (\\n) trennt Felder.' },
      { id: 'datamatrix', label: 'Data Matrix', placeholder: 'Hello World', hint: 'Beliebiger Text/Binärdaten. Bis 2335 Zeichen. Sehr robust, auch bei Beschädigung lesbar. Industrie und Pharma.' },
      { id: 'datamatrixrectangular', label: 'Data Matrix Rectangular', placeholder: 'Hello', hint: 'Rechteckige Data Matrix. Für längliche Flächen.' },
      { id: 'gs1datamatrix', label: 'GS1 Data Matrix', placeholder: '(01)12345678901231', hint: 'Data Matrix mit GS1 Application Identifiers. Pharma-Serialisierung, Medizinprodukte.' },
      { id: 'pdf417', label: 'PDF417', placeholder: 'Hello World', hint: 'Beliebiger Text. Bis 1850 Zeichen. Ausweise, Führerscheine, Bordkarten.' },
      { id: 'pdf417compact', label: 'PDF417 Compact', placeholder: 'Hello World', hint: 'Kompakte PDF417-Variante ohne rechte Begrenzung.' },
      { id: 'micropdf417', label: 'MicroPDF417', placeholder: 'Hello', hint: 'Kompakte PDF417-Variante. Max. 150 Bytes. Für enge Flächen.' },
      { id: 'azteccode', label: 'Aztec Code', placeholder: 'Hello World', hint: 'Beliebiger Text. Bis 3832 Ziffern. Kein Ruhezone nötig. Bahn-/Flugtickets.' },
      { id: 'azteccodecompact', label: 'Aztec Code Compact', placeholder: 'Hello', hint: 'Kompakte Aztec-Variante. Max. 4 Schichten.' },
      { id: 'aztecrune', label: 'Aztec Runes', placeholder: '15', hint: 'Zahl von 0 bis 255. Sehr kleiner Aztec-Code für einfache Kennzeichnung.' },
      { id: 'maxicode', label: 'MaxiCode', placeholder: '152382802840001', hint: 'Fest 1 Zoll gross. Strukturierte Daten: PLZ + Ländercode + Serviceklasse. UPS-Pakete.' },
      { id: 'codeone', label: 'Code One', placeholder: 'Hello World', hint: 'Beliebiger Text. Verschiedene Grössen (A-T). Schnell druckbar.' },
      { id: 'dotcode', label: 'DotCode', placeholder: 'Hello World', hint: 'Beliebiger Text. Für Hochgeschwindigkeits-Industriedruck (Inkjet).' },
      { id: 'hanxin', label: 'Han Xin Code', placeholder: 'Hello World', hint: 'Beliebiger Text inkl. Chinesisch (GB18030). Bis 7827 Ziffern. Chinesischer Standard.' },
      { id: 'ultracode', label: 'Ultracode', placeholder: 'Hello World', hint: 'Farbiger 2D-Code. Beliebiger Text. Hohe Datendichte durch Farbkodierung.' },
      { id: 'gs1qrcode', label: 'GS1 QR-Code', placeholder: '(01)12345678901231', hint: 'QR-Code mit GS1 Application Identifiers. Produktkennzeichnung und Rückverfolgung.' },
    ],
  },
  {
    label: 'Post / Versand',
    codes: [
      { id: 'postnet', label: 'USPS POSTNET', placeholder: '12345', hint: '5, 9 oder 11 Ziffern (PLZ, PLZ+4 oder Delivery Point). US-Postsortierung.' },
      { id: 'planet', label: 'USPS PLANET', placeholder: '1234567890', hint: '11 oder 13 Ziffern. US-Post Sendungsverfolgung.' },
      { id: 'onecode', label: 'USPS Intelligent Mail', placeholder: '01234567890123456789', hint: '20, 25, 29 oder 31 Ziffern. Tracking + Routing der US-Post. Ersetzt POSTNET/PLANET.' },
      { id: 'royalmail', label: 'Royal Mail 4-State', placeholder: 'LE28HS9Z', hint: 'Buchstaben A-Z und Ziffern 0-9. Britische Post Sortiercode (Postleitzahl).' },
      { id: 'mailmark', label: 'Royal Mail Mailmark', placeholder: '1100000000000000000000000000000', hint: '22 oder 29 Zeichen. Moderner Royal Mail Barcode für Briefe und Pakete.' },
      { id: 'kix', label: 'KIX (NL Post)', placeholder: '2500GG30250', hint: 'Buchstaben A-Z und Ziffern 0-9. Niederländische Post (PostNL) Sortiercode.' },
      { id: 'japanpost', label: 'Japan Post', placeholder: '1531247-106', hint: 'Ziffern 0-9, Bindestrich. Japanische Post Sortiercode (Postleitzahl + Adresse).' },
      { id: 'auspost', label: 'AusPost', placeholder: '12345678', hint: '8 Ziffern. Australische Post Sortiercode.' },
      { id: 'identcode', label: 'Deutsche Post Identcode', placeholder: '563102430313', hint: '12 Ziffern (11 + Prüfziffer). Deutsche Post Sendungsverfolgung Pakete.' },
      { id: 'leitcode', label: 'Deutsche Post Leitcode', placeholder: '2130506101300', hint: '14 Ziffern (13 + Prüfziffer). Deutsche Post Sortierung nach PLZ + Strasse.' },
    ],
  },
]

// Build a flat lookup
const ALL_CODES: CodeType[] = CODE_CATEGORIES.flatMap(cat => cat.codes)

const QR_EC_LEVELS = [
  { id: 'L', label: 'L — Niedrig (7%)' },
  { id: 'M', label: 'M — Mittel (15%)' },
  { id: 'Q', label: 'Q — Quartil (25%)' },
  { id: 'H', label: 'H — Hoch (30%)' },
]

const CODE_BY_ID = new Map(ALL_CODES.map(c => [c.id, c]))

export interface CodeEditInfo {
  type: string
  data: string
  scale: number
  ecLevel?: string
  label?: string
  barColor?: string
  bgColor?: string
  fieldValues?: Record<string, string>
}

interface Props {
  open: boolean
  onClose: () => void
  onInsert: (config: CodeConfig, mode: 'replace' | 'new') => void
  editInfo?: CodeEditInfo | null
}

export function CodeDialog({ open, onClose, onInsert, editInfo }: Props) {
  const { t } = useTranslation()
  const [selectedType, setSelectedType] = useState('code128')
  const [data, setData] = useState('1234567890')
  const [scale, setScale] = useState(2)
  const [ecLevel, setEcLevel] = useState('M')
  const [search, setSearch] = useState('')
  // Small screens show one of the three columns at a time
  const [pane, setPane] = useState<'type' | 'content' | 'library'>('content')
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({})
  const [codeName, setCodeName] = useState('')
  const [savedCodes, setSavedCodes] = useState<SavedCode[]>([])
  const [recentCodes, setRecentCodes] = useState<SavedCode[]>([])
  const [libSearch, setLibSearch] = useState('')
  const [showScanner, setShowScanner] = useState(false)
  const [barColor, setBarColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#ffffff')
  const importInputRef = useRef<HTMLInputElement>(null)

  const structuredDef = STRUCTURED_CODES[selectedType]
  const isStructured = !!structuredDef
  const effectiveData = isStructured ? structuredDef.assemble(fieldValues) : data

  // The dialog stays mounted so it remembers the last code between uses.
  // Each time it opens, refresh the library and load the code being edited.
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setSavedCodes(loadSavedCodes())
      setRecentCodes(loadRecentCodes())
      if (editInfo) {
        setSelectedType(editInfo.type)
        setData(editInfo.data)
        setScale(editInfo.scale)
        setCodeName(editInfo.label ?? '')
        setBarColor(editInfo.barColor ?? '#000000')
        setBgColor(editInfo.bgColor ?? '#ffffff')
        if (editInfo.ecLevel) setEcLevel(editInfo.ecLevel)
        const def = STRUCTURED_CODES[editInfo.type]
        if (editInfo.fieldValues) setFieldValues(editInfo.fieldValues)
        else if (def) setFieldValues(def.disassemble?.(editInfo.data) ?? getDefaultValues(def))
      }
    }
  }

  if (!open) return null

  const typeInfo = CODE_BY_ID.get(selectedType)
  const isQR = isQrCode(selectedType)

  const handleTypeChange = (id: string) => {
    const currentInfo = CODE_BY_ID.get(selectedType)
    const newInfo = CODE_BY_ID.get(id)
    const isDefault = data === currentInfo?.placeholder || data === ''

    setSelectedType(id)

    // Set up structured fields if the new type has them
    const newStructured = STRUCTURED_CODES[id]
    if (newStructured) {
      setFieldValues(getDefaultValues(newStructured))
    }

    if (isDefault) {
      if (newInfo) setData(newInfo.placeholder)
    } else if (!newStructured && newInfo) {
      // Keep the entered data if it is valid for the new type, otherwise
      // fall back to that type's example.
      const entered = data
      renderCodeToDataUrl({ type: id, data: entered, scale: 1, ecLevel: 'L', barHeight: 6, includeText: false })
        .catch(() => setData(current => (current === entered ? newInfo.placeholder : current)))
    }
  }

  const setFieldValue = (key: string, value: string) => {
    setFieldValues(prev => ({ ...prev, [key]: value }))
  }

  const doInsert = (mode: 'replace' | 'new') => {
    // Add to recent history
    const recent: SavedCode = {
      id: generateCodeId(),
      name: codeName || `${typeInfo?.label ?? selectedType}`,
      type: selectedType,
      typeLabel: typeInfo?.label ?? selectedType,
      data: effectiveData,
      scale,
      ecLevel: isQR ? ecLevel : undefined,
      fieldValues: isStructured ? { ...fieldValues } : undefined,
      createdAt: Date.now(),
    }
    addRecentCode(recent)
    setRecentCodes(loadRecentCodes())

    onInsert({
      type: selectedType,
      label: typeInfo?.label ?? selectedType,
      data: effectiveData,
      scale,
      ecLevel: isQR ? ecLevel : undefined,
      barColor: barColor !== '#000000' ? barColor : undefined,
      bgColor: bgColor !== '#ffffff' ? bgColor : undefined,
      fieldValues: isStructured ? { ...fieldValues } : undefined,
    }, mode)
    onClose()
  }

  const handleSaveCode = () => {
    const name = codeName || `${typeInfo?.label ?? selectedType} — ${new Date().toLocaleDateString('de-CH')}`
    const code: SavedCode = {
      id: generateCodeId(),
      name,
      type: selectedType,
      typeLabel: typeInfo?.label ?? selectedType,
      data: effectiveData,
      scale,
      ecLevel: isQR ? ecLevel : undefined,
      fieldValues: isStructured ? { ...fieldValues } : undefined,
      createdAt: Date.now(),
    }
    saveCode(code)
    setSavedCodes(loadSavedCodes())
  }

  const handleLoadCode = (code: SavedCode) => {
    setSelectedType(code.type)
    setData(code.data)
    setScale(code.scale)
    setCodeName(code.name)
    if (code.ecLevel) setEcLevel(code.ecLevel)
    if (code.fieldValues) {
      setFieldValues(code.fieldValues)
    } else {
      const def = STRUCTURED_CODES[code.type]
      if (def) setFieldValues(getDefaultValues(def))
    }
  }

  const handleDeleteCode = (id: string) => {
    deleteSavedCode(id)
    setSavedCodes(loadSavedCodes())
  }

  const filteredCategories = CODE_CATEGORIES.map(cat => ({
    ...cat,
    codes: cat.codes.filter(c =>
      !search || c.label.toLowerCase().includes(search.toLowerCase()) || c.id.toLowerCase().includes(search.toLowerCase())
    ),
  })).filter(cat => cat.codes.length > 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-3">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-6xl h-[94dvh] sm:h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 shrink-0">
          <h2 className="text-lg font-semibold text-gray-900">{t('code.title')}</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowScanner(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50"
              title="Code mit Kamera scannen"
            >
              <Camera size={16} />
              <span>{t('code.scan')}</span>
            </button>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Small screens: switch between the three columns */}
        <div className="md:hidden flex shrink-0 gap-1 p-1.5 border-b border-gray-200 bg-gray-50 text-sm" role="tablist">
          {([
            ['type', typeInfo?.label ?? t('code.paneType')],
            ['content', t('code.paneContent')],
            ['library', t('code.library')],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={pane === id}
              onClick={() => setPane(id)}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg font-medium ${pane === id ? 'bg-white text-blue-700 shadow-sm border border-gray-200' : 'text-gray-600 border border-transparent'}`}
            >
              <span className="truncate">{label}</span>
              {id === 'type' && <ChevronDown size={14} className="shrink-0" />}
            </button>
          ))}
        </div>

        {/* Body: 3-column layout */}
        <div className="flex flex-1 min-h-0">
          {/* Left: Code list */}
          <div className={`${pane === 'type' ? 'flex' : 'hidden'} md:flex w-full md:w-64 shrink-0 md:border-r border-gray-200 flex-col bg-gray-50`}>
            {/* Search */}
            <div className="p-2 border-b border-gray-200">
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('code.search')}
                className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-sm bg-white"
              />
            </div>
            {/* Scrollable list */}
            <div className="flex-1 overflow-y-auto">
              {filteredCategories.map(cat => (
                <div key={cat.label}>
                  <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wide bg-gray-100 sticky top-0 border-b border-gray-200">
                    {cat.label}
                  </div>
                  {cat.codes.map(c => (
                    <button
                      key={c.id}
                      onClick={() => { handleTypeChange(c.id); setPane('content') }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-blue-50 transition-colors text-left border-b border-gray-100 ${
                        c.id === selectedType ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
                      }`}
                    >
                      <MiniPreview type={c.id} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate text-xs">{c.label}</div>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
              {filteredCategories.length === 0 && (
                <p className="p-4 text-sm text-gray-400 text-center">Kein Code gefunden</p>
              )}
            </div>
          </div>

          {/* Right: Preview (fixed) + Settings (scrollable) */}
          <div className={`${pane === 'content' ? 'flex' : 'hidden'} md:flex flex-1 min-w-0 flex-col min-h-0`}>
            {/* Live preview — always visible */}
            <div className="p-4 shrink-0 border-b border-gray-100">
              <CodePreview type={selectedType} data={effectiveData} scale={scale} ecLevel={isQR ? ecLevel : undefined} barColor={barColor} bgColor={bgColor} />
              <div className="mt-2 text-sm text-gray-500">
                {t('code.selected')} <strong className="text-gray-900">{typeInfo?.label}</strong> <span className="text-xs text-gray-400">({selectedType})</span>
              </div>
              {typeInfo?.hint && (
                <p className="mt-1 text-xs text-gray-500 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 leading-relaxed">
                  {typeInfo.hint}
                </p>
              )}
            </div>

            {/* Settings — scrollable */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Data input — structured or simple */}
              {isStructured ? (
                <div className="space-y-3">
                  <label className="text-sm font-medium text-gray-700">{t('code.fields')}</label>
                  {structuredDef.fields.map(field => (
                    <StructuredField
                      key={field.key}
                      field={field}
                      value={fieldValues[field.key] ?? ''}
                      onChange={v => setFieldValue(field.key, v)}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">{t('code.data')}</label>
                  <input
                    type="text"
                    value={data}
                    onChange={e => setData(e.target.value)}
                    placeholder={typeInfo?.placeholder}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}

              {/* Scale */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">{t('code.scale', { value: scale })}</label>
                <input type="range" min={1} max={6} step={0.5} value={scale} onChange={e => setScale(Number(e.target.value))} className="w-full" />
                <div className="flex justify-between text-xs text-gray-400"><span>{t('code.scaleSmall')}</span><span>{t('code.scaleLarge')}</span></div>
              </div>

              {/* QR Error Correction */}
              {isQR && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">{t('code.errorCorrection')}</label>
                  <select value={ecLevel} onChange={e => setEcLevel(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                    {QR_EC_LEVELS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </div>
              )}

              {/* Colors */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="text-sm font-medium text-gray-700">{t('code.colors')}</label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-xs text-gray-500">{t('code.barColor')}</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <input type="color" value={barColor} onChange={e => setBarColor(e.target.value)} className="w-8 h-6 cursor-pointer rounded border-0 p-0" />
                      <input type="text" value={barColor} onChange={e => setBarColor(e.target.value)} className="flex-1 min-w-0 border border-gray-300 rounded px-1.5 py-0.5 text-xs font-mono" maxLength={7} />
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500">{t('code.bgColor')}</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <input type="color" value={bgColor} onChange={e => setBgColor(e.target.value)} className="w-8 h-6 cursor-pointer rounded border-0 p-0" />
                      <input type="text" value={bgColor} onChange={e => setBgColor(e.target.value)} className="flex-1 min-w-0 border border-gray-300 rounded px-1.5 py-0.5 text-xs font-mono" maxLength={7} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Name + Save */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="text-sm font-medium text-gray-700">{t('code.name')}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codeName}
                    onChange={e => setCodeName(e.target.value)}
                    placeholder={typeInfo?.label ?? 'Mein Code'}
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    onClick={handleSaveCode}
                    className="px-3 py-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 shrink-0"
                  >
                    {t('code.save')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Code Library */}
          <div className={`${pane === 'library' ? 'flex' : 'hidden'} md:flex w-full md:w-56 shrink-0 md:border-l border-gray-200 flex-col bg-gray-50`}>
            <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{t('code.library')}</h3>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    const json = exportCodes()
                    const blob = new Blob([json], { type: 'application/json' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `labelwerk-codes-${new Date().toISOString().slice(0, 10)}.json`
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                  className="p-1 rounded hover:bg-gray-200 text-gray-500"
                  title="Codes exportieren (JSON)"
                >
                  <Download size={14} />
                </button>
                <button
                  onClick={() => importInputRef.current?.click()}
                  className="p-1 rounded hover:bg-gray-200 text-gray-500"
                  title="Codes importieren (JSON)"
                >
                  <Upload size={14} />
                </button>
              </div>
            </div>
            <div className="p-2 border-b border-gray-200">
              <input
                type="text"
                value={libSearch}
                onChange={e => setLibSearch(e.target.value)}
                placeholder="Suchen..."
                className="w-full border border-gray-300 rounded-md px-2 py-1 text-xs bg-white"
              />
            </div>
            <div className="flex-1 overflow-y-auto">
              {/* Recent codes */}
              {recentCodes.length > 0 && (
                <>
                  <div className="px-3 py-1 text-xs font-semibold text-gray-400 uppercase tracking-wide bg-gray-100 sticky top-0">
                    {t('code.recentlyCreated')}
                  </div>
                  {recentCodes
                    .filter(c => !libSearch || c.name.toLowerCase().includes(libSearch.toLowerCase()))
                    .map(c => (
                    <button
                      key={c.id}
                      onClick={() => { handleLoadCode(c); setPane('content') }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 border-b border-gray-100 transition-colors"
                    >
                      <div className="font-medium text-gray-700 truncate">{c.name}</div>
                      <div className="text-gray-400 truncate">{c.typeLabel}</div>
                    </button>
                  ))}
                </>
              )}

              {/* Saved codes */}
              <div className="px-3 py-1 text-xs font-semibold text-gray-400 uppercase tracking-wide bg-gray-100 sticky top-0">
                {t('code.saved')}
              </div>
              {savedCodes
                .filter(c => !libSearch || c.name.toLowerCase().includes(libSearch.toLowerCase()))
                .map(c => (
                <div
                  key={c.id}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs hover:bg-blue-50 border-b border-gray-100 transition-colors"
                >
                  <button
                    onClick={() => { handleLoadCode(c); setPane('content') }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="font-medium text-gray-700 truncate">{c.name}</div>
                    <div className="text-gray-400 truncate">{c.typeLabel}</div>
                  </button>
                  <button
                    onClick={() => handleDeleteCode(c.id)}
                    className="p-0.5 text-gray-300 hover:text-red-500 shrink-0"
                    title="Löschen"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {savedCodes.length === 0 && (
                <p className="px-3 py-3 text-xs text-gray-400 text-center">{t('code.noSaved')}</p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap justify-end gap-2 sm:gap-3 px-3 sm:px-5 py-3 border-t border-gray-200 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">{t('code.cancel')}</button>
          {editInfo ? (
            <>
              <button
                onClick={() => doInsert('new')}
                disabled={!effectiveData.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              >
                {t('code.insertNew')}
              </button>
              <button
                onClick={() => doInsert('replace')}
                disabled={!effectiveData.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {t('code.replace')}
              </button>
            </>
          ) : (
            <button
              onClick={() => doInsert('new')}
              disabled={!effectiveData.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('code.insert')}
            </button>
          )}
        </div>

        {/* Hidden import file input */}
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0]
            if (!file) return
            const reader = new FileReader()
            reader.onload = ev => {
              try {
                const count = importCodes(ev.target?.result as string, true)
                setSavedCodes(loadSavedCodes())
                alert(t('code.imported', { count }))
              } catch {
                alert(t('code.importFailed'))
              }
            }
            reader.readAsText(file)
            e.target.value = ''
          }}
        />

        {/* Code Scanner */}
        {showScanner && (
        <Suspense fallback={null}>
        <CodeScanner
          onClose={() => setShowScanner(false)}
          onScanned={(result) => {
            setSelectedType(result.format)
            setData(result.text)

            // If the code type has structured fields, disassemble the data
            const def = STRUCTURED_CODES[result.format]
            if (def) {
              if (def.disassemble) {
                // Parse scanned data into individual fields
                setFieldValues(def.disassemble(result.text))
              } else {
                setFieldValues(getDefaultValues(def))
              }
            }
            setShowScanner(false)
          }}
        />
        </Suspense>
        )}
      </div>
    </div>
  )
}

// Large live preview at the top
function CodePreview({ type, data, scale, ecLevel, barColor, bgColor }: { type: string; data: string; scale: number; ecLevel?: string; barColor?: string; bgColor?: string }) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState<string | null>(null)
  const hasData = data.trim() !== ''

  // Debounced, so typing doesn't re-render the code on every keystroke
  useEffect(() => {
    if (!hasData) return
    let cancelled = false
    const timer = setTimeout(() => {
      const target = canvasRef.current
      if (!target) return
      const spec: CodeRenderSpec = { type, data, scale: Math.max(1, scale * 0.8), ecLevel, barColor, bgColor, barHeight: 10 }
      renderCode(target, spec).then(
        () => { if (!cancelled) setError(null) },
        err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Invalid data') },
      )
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [type, data, hasData, scale, ecLevel, barColor, bgColor])

  return (
    <div className="rounded-lg p-6 flex flex-col items-center justify-center min-h-40 border border-gray-200" style={{ backgroundColor: bgColor || '#ffffff' }}>
      {!hasData ? (
        <p className="text-sm text-gray-400">{t('code.enterData')}</p>
      ) : (
        <>
          {error && (
            <div className="flex items-center gap-2 text-sm text-red-500">
              <AlertCircle size={16} /><span className="break-all">{error}</span>
            </div>
          )}
          {/* Kept mounted while an error is shown, so the next valid input can render again */}
          <canvas ref={canvasRef} className={`max-w-full max-h-48 ${error ? 'hidden' : ''}`} />
        </>
      )}
    </div>
  )
}

// Thumbnails for the type list. Each one is rendered once, when it first
// scrolls into view, and then cached for the rest of the session — rendering
// all ~90 symbologies up front made opening the dialog noticeably slow.
const thumbnailCache = new Map<string, string | null>() // null = cannot be rendered

function MiniPreview({ type }: { type: string }) {
  const placeholderRef = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState<string | null | undefined>(() => thumbnailCache.get(type))

  useEffect(() => {
    const el = placeholderRef.current
    if (src !== undefined || !el) return
    let cancelled = false

    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return
      observer.disconnect()
      const example = CODE_BY_ID.get(type)?.placeholder ?? '123'
      renderCodeToDataUrl({ type, data: example, scale: 1, ecLevel: 'L', barHeight: 6, includeText: false })
        .catch(() => null)
        .then(url => {
          thumbnailCache.set(type, url)
          if (!cancelled) setSrc(url)
        })
    })
    observer.observe(el)
    return () => { cancelled = true; observer.disconnect() }
  }, [type, src])

  if (!src) return <div ref={placeholderRef} className="w-8 h-6 bg-gray-100 rounded shrink-0" />
  return <img src={src} alt="" className="w-8 h-6 object-contain shrink-0 dark:invert dark:brightness-200" />
}

// Structured field input
function StructuredField({ field, value, onChange }: { field: CodeField; value: string; onChange: (v: string) => void }) {
  if (field.type === 'select' && field.options) {
    return (
      <div className="space-y-0.5">
        <label className="text-xs font-medium text-gray-600">
          {field.label} {field.required && <span className="text-red-400">*</span>}
        </label>
        <select
          value={value || field.defaultValue || ''}
          onChange={e => onChange(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-sm"
        >
          {field.options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {field.hint && <p className="text-xs text-gray-400">{field.hint}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-0.5">
      <label className="text-xs font-medium text-gray-600">
        {field.label} {field.required && <span className="text-red-400">*</span>}
      </label>
      <input
        type={field.type === 'number' ? 'number' : 'text'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={field.placeholder}
        maxLength={field.maxLength}
        className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-sm"
      />
      {field.hint && <p className="text-xs text-gray-400">{field.hint}</p>}
    </div>
  )
}
