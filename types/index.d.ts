export type Ventana = { percent: number; resetsAt: number }

export type Lectura = { semana?: Ventana; cinco?: Ventana }

export type Vista = Lectura & { now: number }

declare module 'claude-code' {
  interface PluginState {
    'uso-semanal': { vista: Vista | null }
  }
}
