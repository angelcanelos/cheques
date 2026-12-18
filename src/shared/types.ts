export interface Worker {
  id: string
  name: string
  active: boolean
  createdAt: string
}

export interface Ejidatario {
  id: string
  name: string
  active: boolean
  createdAt: string
}

export type CheckStatus = 'pending' | 'printed'

/** Tipo de persona a la que pertenece un cheque: trabajador o ejidatario. */
export type PersonType = 'trabajadores' | 'ejidatarios'

export interface CheckRecord {
  id: string
  workerId: string
  workerName: string
  amountCents: number
  amountWords: string
  checkDate: string
  status: CheckStatus
  createdAt: string
  printedAt: string | null
  reprintCount: number
  /** Los registros antiguos sin este campo se consideran de trabajadores. */
  personType: PersonType
}

export interface NewCheckInput {
  workerId: string
  workerName: string
  amountCents: number
  amountWords: string
  checkDate: string
  personType: PersonType
}

/** Datos que se colocan en la forma. La fecha es un solo conjunto (día, mes y año en la misma línea). */
export type FieldKey = 'payeeName' | 'amountNumeric' | 'amountWords' | 'date'

export type FieldAlign = 'left' | 'center' | 'right'

export interface FieldPosition {
  xMm: number
  yMm: number
  fontSizePt: number
  bold: boolean
  /** Punto de anclaje: X es el borde izquierdo, el centro o el borde derecho del texto. */
  align: FieldAlign
}

/** Letra de la impresora matricial: Sans Serif (parecida a Arial), Roman, o borrador (más rápida y clara). */
export type PrintFont = 'sans' | 'roman' | 'draft'

/** Nivel de oscuridad de la letra, de 1 (normal) a 5 (máxima). */
export type PrintLevel = 1 | 2 | 3 | 4 | 5

/** Hoja que usa el driver de Windows (la Epson LX-350 solo ofrece Carta y A4). */
export type DriverPaper = 'A4' | 'Letter'

/** 'escp' = texto directo a la impresora matricial (Epson LX, ESC/P). 'windows' = impresión gráfica por el driver. */
export type PrintMode = 'escp' | 'windows'

export interface CalibrationSettings {
  version: number
  /** Ancho y largo de UNA forma continua (un cheque). El largo define cuánto avanza el papel entre cheques. */
  pageWidthMm: number
  pageHeightMm: number
  printMode: PrintMode
  /** Impresora del modo directo (la de "texto"). */
  printerName: string | null
  /** Impresora del modo Windows (la Epson con su driver normal). Vacío = detectarla sola. */
  windowsPrinterName: string | null
  driverPaper: DriverPaper
  /** Ajuste solo del modo Windows: el origen de la hoja del driver es distinto al del modo directo. */
  winOffsetXMm: number
  winOffsetYMm: number
  referenceImagePath: string | null
  /** Ajuste global aplicado a todos los datos (para corregir un corrimiento general). */
  offsetXMm: number
  offsetYMm: number
  /** Ajuste vertical extra que solo se aplica cuando se imprimen varios cheques a la vez (+ = abajo). */
  batchOffsetYMm: number
  /** Solo modo Windows: gira la página 90° si la impresora la saca de lado. */
  rotateLandscape: boolean
  printFont: PrintFont
  printLevel: PrintLevel
  /** false = letra de peso normal (fina) aunque el nivel de oscuridad siga alto. */
  boldEnabled: boolean
  /** Letra del modo Windows (catálogo en shared/fonts.ts). */
  windowsFont: string
  /** Separación entre el día y el mes, y entre el mes y el año (mm). */
  dateGapDayMonthMm: number
  dateGapMonthYearMm: number
  fields: Record<FieldKey, FieldPosition>
}

/** Texto final que se imprime en cada posición. */
export interface CheckPrintData {
  payeeName: string
  amountNumeric: string
  amountWords: string
  day: string
  month: string
  year: string
}

export interface PrintableCheck {
  workerName: string
  amountCents: number
  amountWords: string
  checkDate: string
}

export interface HistoryFilters {
  workerName?: string
  dateFrom?: string
  dateTo?: string
  personType?: PersonType
}

// ---------- Módulo de cheques sueltos (Banorte, hoja por hoja) ----------

/** Datos que se imprimen en el cheque Banorte: los del cheque y los del talón (izquierda). */
export type SheetFieldKey =
  | 'date'
  | 'payeeName'
  | 'amountNumeric'
  | 'amountWords'
  | 'stubDate'
  | 'stubPayee'
  | 'stubConcept'
  | 'stubAmount'

/** Renglón extra de un dato largo (p. ej. el nombre en el talón sigue hacia abajo). */
export interface SheetLine2 {
  xMm: number
  yMm: number
  maxWidthMm: number
}

export interface SheetField {
  /** false = este dato no se imprime. */
  enabled: boolean
  /** X / Y de la esquina superior del texto, medidos desde la esquina superior izquierda de la hoja. */
  xMm: number
  yMm: number
  fontSizePt: number
  align: FieldAlign
  /** Ancho disponible: si el texto no cabe pasa al siguiente renglón (o, si no hay, se hace más chico). */
  maxWidthMm: number
  /** Renglones de abajo, en orden, para cuando el texto no cabe en el primero. */
  moreLines?: SheetLine2[]
}

/** Cómo se escribe la fecha: 16/12/2026, 16/DIC/2026 o 16 DE DICIEMBRE DE 2026. */
export type SheetDateFormat = 'numeric' | 'short' | 'long'

export interface SheetCalibration {
  version: number
  /**
   * Ajuste extra cuando en Ajustes está el modo "Directo a la impresora": ahí la impresora cuenta
   * desde donde deja cargada la hoja, no desde la orilla.
   */
  escpOffsetXMm: number
  escpOffsetYMm: number
  /** Hoja que se le pide al driver de Windows (la copia de prueba es tamaño carta). */
  paper: DriverPaper
  /** Ajuste general de este módulo (no usa los ajustes de las formas continuas). */
  offsetXMm: number
  offsetYMm: number
  /** Ajuste extra solo para los datos del talón (la parte izquierda), además del general. */
  stubOffsetXMm: number
  stubOffsetYMm: number
  dateFormat: SheetDateFormat
  stubDateFormat: SheetDateFormat
  /**
   * 'thin': letra delgada, sin negrita ni refuerzo y con los números del importe más separados
   * (se distinguen mejor en la de puntos). 'ajustes': la intensidad y negrita de Ajustes.
   * La fuente y el modo siempre son los de Ajustes.
   */
  letterStyle: SheetLetterStyle
  /** En qué impresora salen estos cheques. */
  printer: SheetPrinterKind
  inkjet: SheetInkjetSettings
  fields: Record<SheetFieldKey, SheetField>
}

export type SheetLetterStyle = 'thin' | 'ajustes'
/** 'dotMatrix': la de puntos (con el modo de Ajustes). 'inkjet': Epson de tinta, cheque parado. */
/** 'book' = hoja del libro (3 cheques unidos) en la Epson, entra acostada como viene. */
export type SheetPrinterKind = 'dotMatrix' | 'inkjet' | 'book'
/** Qué orilla del cheque entra primero a la impresora (el cheque va parado, con el frente hacia ti). */
export type SheetInkjetFeed = 'stubFirst' | 'chequeFirst' | 'topFirst'

export interface SheetInkjetSettings {
  /** '' = la primera Epson de tinta que encuentre (L3251…) o la predeterminada. */
  printerName: string
  /** Medidas del cheque (largo con talón × alto). */
  chequeWidthMm: number
  chequeHeightMm: number
  /**
   * Dónde queda la esquina de arriba a la izquierda del cheque real en las medidas de la copia
   * (las posiciones se midieron sobre la copia). Negativo = el cheque empieza antes que la copia.
   */
  originXMm: number
  originYMm: number
  /**
   * En el cheque real lo impreso va un poco inclinado respecto a sus orillas: mm que sube (−) o
   * baja (+) por cada metro hacia la derecha.
   */
  skewYMmPerM: number
  /** Ajuste extra en lo alto solo para el importe de la casilla $ (positivo = más abajo). */
  amountOffsetYMm: number
  feed: SheetInkjetFeed
  /** Ajuste propio de la Epson, a lo largo (X) y a lo alto (Y) del cheque; positivo = derecha / abajo. */
  offsetXMm: number
  offsetYMm: number
}

export interface SheetCheckRecord {
  id: string
  personId: string
  personName: string
  personType: PersonType
  amountCents: number
  checkDate: string
  concept: string
  /** Número impreso en el cheque (opcional, solo para el registro). */
  checkNumber: string
  createdAt: string
  /** null = se guardó pero todavía no se imprime. */
  printedAt: string | null
  printCount: number
  /** Solo los del libro: en qué lugar de la hoja va (1 = el de arriba). */
  bookSlot?: number
}

export interface NewSheetCheckInput {
  personId: string
  personName: string
  personType: PersonType
  amountCents: number
  checkDate: string
  concept: string
  checkNumber: string
  bookSlot?: number
}

/** Lo que se necesita para acomodar un cheque suelto en la hoja. */
export interface SheetPrintable {
  personName: string
  amountCents: number
  checkDate: string
  concept: string
}

/** Archivo para pasar los catálogos de personas a otra computadora. */
export interface PeopleExportFile {
  format: 'chequesapp-personas'
  version: 1
  exportedAt: string
  trabajadores: { name: string; active: boolean }[]
  ejidatarios: { name: string; active: boolean }[]
}

export interface PeopleImportResult {
  trabajadores: { added: number; existing: number }
  ejidatarios: { added: number; existing: number }
}

/** Un texto ya acomodado en la hoja (con el ajuste general incluido). */
export interface SheetItem {
  text: string
  xMm: number
  yMm: number
  fontSizePt: number
  align: FieldAlign
  /** Espacio extra entre letras (los importes, con la letra delgada). */
  letterSpacingMm?: number
}
