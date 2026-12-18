import { contextBridge, ipcRenderer } from 'electron'
import type {
  CalibrationSettings,
  CheckRecord,
  Ejidatario,
  HistoryFilters,
  NewCheckInput,
  NewSheetCheckInput,
  PeopleImportResult,
  PersonType,
  PrintableCheck,
  SheetCalibration,
  SheetPrinterKind,
  SheetCheckRecord,
  SheetPrintable,
  Worker
} from '../shared/types'

const api = {
  workers: {
    listActive: (): Promise<Worker[]> => ipcRenderer.invoke('workers:listActive'),
    listAll: (): Promise<Worker[]> => ipcRenderer.invoke('workers:listAll'),
    add: (name: string): Promise<Worker> => ipcRenderer.invoke('workers:add', name),
    rename: (id: string, name: string): Promise<void> =>
      ipcRenderer.invoke('workers:rename', id, name),
    delete: (id: string): Promise<void> => ipcRenderer.invoke('workers:delete', id),
    setActive: (id: string, active: boolean): Promise<void> =>
      ipcRenderer.invoke('workers:setActive', id, active)
  },
  ejidatarios: {
    listActive: (): Promise<Ejidatario[]> => ipcRenderer.invoke('ejidatarios:listActive'),
    listAll: (): Promise<Ejidatario[]> => ipcRenderer.invoke('ejidatarios:listAll'),
    add: (name: string): Promise<Ejidatario> => ipcRenderer.invoke('ejidatarios:add', name),
    rename: (id: string, name: string): Promise<void> =>
      ipcRenderer.invoke('ejidatarios:rename', id, name),
    delete: (id: string): Promise<void> => ipcRenderer.invoke('ejidatarios:delete', id),
    setActive: (id: string, active: boolean): Promise<void> =>
      ipcRenderer.invoke('ejidatarios:setActive', id, active)
  },
  checks: {
    insert: (input: NewCheckInput): Promise<CheckRecord> =>
      ipcRenderer.invoke('checks:insert', input),
    listPending: (personType?: PersonType): Promise<CheckRecord[]> =>
      ipcRenderer.invoke('checks:listPending', personType),
    history: (filters: HistoryFilters): Promise<CheckRecord[]> =>
      ipcRenderer.invoke('checks:history', filters),
    deletePending: (id: string): Promise<void> => ipcRenderer.invoke('checks:deletePending', id)
  },
  calibration: {
    load: (): Promise<CalibrationSettings> => ipcRenderer.invoke('calibration:load'),
    save: (settings: CalibrationSettings): Promise<void> =>
      ipcRenderer.invoke('calibration:save', settings),
    listPrinters: (): Promise<{ name: string; displayName: string }[]> =>
      ipcRenderer.invoke('calibration:listPrinters'),
    pickReferenceImage: (): Promise<string | null> =>
      ipcRenderer.invoke('calibration:pickReferenceImage'),
    referenceImageDataUrl: (settings?: CalibrationSettings): Promise<string | null> =>
      ipcRenderer.invoke('calibration:referenceImageDataUrl', settings)
  },
  people: {
    /** null = se canceló. */
    export: (): Promise<{ path: string; trabajadores: number; ejidatarios: number } | null> =>
      ipcRenderer.invoke('people:export'),
    import: (): Promise<PeopleImportResult | null> => ipcRenderer.invoke('people:import')
  },
  sheet: {
    list: (personType?: PersonType): Promise<SheetCheckRecord[]> => ipcRenderer.invoke('sheet:list', personType),
    insert: (input: NewSheetCheckInput): Promise<SheetCheckRecord> => ipcRenderer.invoke('sheet:insert', input),
    delete: (id: string): Promise<void> => ipcRenderer.invoke('sheet:delete', id),
    print: (printer: SheetPrinterKind, id: string): Promise<SheetCheckRecord> =>
      ipcRenderer.invoke('sheet:print', printer, id),
    testPrint: (sheet: SheetCalibration): Promise<void> => ipcRenderer.invoke('sheet:testPrint', sheet),
    /** Una hoja del libro: un id por lugar (de arriba hacia abajo), null = se queda en blanco. */
    printBook: (ids: (string | null)[]): Promise<void> => ipcRenderer.invoke('sheet:printBook', ids),
    preview: (printer: SheetPrinterKind, check: SheetPrintable | null, sheet?: SheetCalibration): Promise<string> =>
      ipcRenderer.invoke('sheet:preview', printer, check, sheet),
    loadCalibration: (printer: SheetPrinterKind): Promise<SheetCalibration> =>
      ipcRenderer.invoke('sheet:loadCalibration', printer),
    saveCalibration: (printer: SheetPrinterKind, sheet: SheetCalibration): Promise<void> =>
      ipcRenderer.invoke('sheet:saveCalibration', printer, sheet),
    hasReference: (): Promise<boolean> => ipcRenderer.invoke('sheet:hasReference'),
    pickReference: (): Promise<boolean> => ipcRenderer.invoke('sheet:pickReference')
  },
  print: {
    batch: (ids: string[]): Promise<number> => ipcRenderer.invoke('print:batch', ids),
    reprint: (ids: string[]): Promise<number> => ipcRenderer.invoke('print:reprint', ids),
    quickTest: (printerName: string): Promise<void> =>
      ipcRenderer.invoke('print:quickTest', printerName),
    fontTest: (calibration: CalibrationSettings): Promise<void> =>
      ipcRenderer.invoke('print:fontTest', calibration),
    testPage: (calibration: CalibrationSettings): Promise<void> =>
      ipcRenderer.invoke('print:testPage', calibration),
    preview: (check: PrintableCheck, calibration?: CalibrationSettings): Promise<string> =>
      ipcRenderer.invoke('print:preview', check, calibration)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
