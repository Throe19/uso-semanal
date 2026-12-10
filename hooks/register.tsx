import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Lectura, Ventana } from '../types'

const vista = atom({ plugin: 'uso-semanal', key: 'vista' } as const, null)

const HORA = 3_600_000
const DIA = 24 * HORA
const VERDE = '#22c55e'
const NARANJO = '#f97316'
const ROJO = '#ef4444'

type Limite = { kind: string; percentUsed: number; resetsAt?: string }

const leer = (limites: readonly Limite[]): Lectura => {
  const ventana = (kind: string): Ventana | undefined => {
    const l = limites.find(x => x.kind === kind)

    return l?.resetsAt
      ? { percent: l.percentUsed, resetsAt: Date.parse(l.resetsAt) }
      : undefined
  }

  return { semana: ventana('seven_day'), cinco: ventana('five_hour') }
}

// Una lectura vieja (sesión reanudada) no debe pisar una más nueva.
const masNueva = (guardada?: Ventana, otra?: Ventana) => {
  if (!otra) return guardada
  if (!guardada || otra.resetsAt > guardada.resetsAt) return otra

  return otra.resetsAt === guardada.resetsAt && otra.percent > guardada.percent
    ? otra
    : guardada
}

const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

const falta = (ms: number) => {
  const min = Math.max(0, Math.ceil(ms / 60_000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60

  if (d > 0) return `${d} d ${h} h`

  return h > 0 ? `${h} h ${m} min` : `${m} min`
}

const barraSvg = (percent: number, dia: number, color: string) => {
  const lleno = Math.min(100, Math.max(0, percent)) * 7
  const tramos = [0, 1, 2, 3, 4, 5, 6]
    .map(i => {
      const x = i * 100 + 1.5
      const fondo = i < dia ? 0.45 : 0.18
      const ancho = Math.max(0, Math.min(97, lleno - i * 100))

      return (
        `<rect x="${x}" width="97" height="12" fill="#808080" fill-opacity="${fondo}"/>` +
        `<rect x="${x}" width="${ancho}" height="12" fill="${color}"/>`
      )
    })
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="12" viewBox="0 0 700 12" preserveAspectRatio="none">${tramos}</svg>`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const refrescar = async (fresca?: Lectura) => {
      const guardada = ((await $.store.get('lectura')) ?? {}) as Lectura
      const lectura = {
        semana: masNueva(guardada.semana, fresca?.semana),
        cinco: masNueva(guardada.cinco, fresca?.cinco),
      }

      if (fresca) await $.store.set('lectura', lectura)

      const now = await $.clock.now()
      await update($, vista, () => ({ ...lectura, now }))
    }

    const result = await next(e)
    await refrescar(leer((await $.session.usage()).rateLimits))
    // Cada minuto: cuenta regresiva y lecturas de otras sesiones.
    $.clock.every(60_000, () => void refrescar())

    return result
  })

  // Dato recién llegado de la API: manda sobre lo guardado.
  on('session.measure', async ($, e, next) => {
    const nueva = leer(e.rateLimits)

    if (nueva.semana || nueva.cinco) {
      const guardada = ((await $.store.get('lectura')) ?? {}) as Lectura
      const lectura = {
        semana: nueva.semana ?? guardada.semana,
        cinco: nueva.cinco ?? guardada.cinco,
      }
      await $.store.set('lectura', lectura)
      const now = await $.clock.now()
      await update($, vista, () => ({ ...lectura, now }))
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const v = await read($, vista)

    if (e.props.hasSurvey || v === null) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { semana, cinco, now } = v

    const linea5h = (
      <Text dimColor size="caption">
        {!cinco
          ? 'Límite de 5 h: sin lectura todavía'
          : cinco.resetsAt <= now
            ? 'Límite de 5 h: ya se reinició (sin lectura nueva)'
            : `Límite de 5 h: ${num(cinco.percent)}% usado · se reinicia en ${falta(cinco.resetsAt - now)}`}
      </Text>
    )

    if (!semana || semana.resetsAt <= now) {
      return (
        <Box flexDirection="column">
          <Text dimColor>
            {semana
              ? 'Uso semanal: la semana se reinició. Se actualiza con tu próximo mensaje.'
              : 'Uso semanal: esperando la primera lectura (envía un mensaje).'}
          </Text>
          {linea5h}
        </Box>
      )
    }

    const inicio = semana.resetsAt - 7 * DIA
    const dia = Math.min(7, Math.max(1, Math.floor((now - inicio) / DIA) + 1))
    const maximo = (dia * 100) / 7
    const exceso = semana.percent - maximo
    const color = exceso <= 0 ? VERDE : exceso < 10 ? NARANJO : ROJO

    let barra

    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Svg } = $.ui.resolve(e)
      barra = (
        <Svg
          source={barraSvg(semana.percent, dia, color)}
          alt={`Uso semanal ${num(semana.percent)}% de un máximo de ${num(maximo)}% hoy`}
          height={12}
        />
      )
    } else {
      const ancho = Math.max(2, Math.floor((e.props.bodyColumns - 8) / 7))
      const llenas = Math.round((Math.min(100, semana.percent) / 100) * ancho * 7)
      barra = (
        <Box>
          {[0, 1, 2, 3, 4, 5, 6].map(i => {
            const n = Math.max(0, Math.min(ancho, llenas - i * ancho))

            return (
              <Text>
                <Text dimColor>│</Text>
                <Text color={color}>{'█'.repeat(n)}</Text>
                <Text dimColor>{(i < dia ? '▒' : '░').repeat(ancho - n)}</Text>
              </Text>
            )
          })}
          <Text dimColor>│</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        {barra}
        <Text>
          Día {dia} de 7 · usado {num(semana.percent)}% · máximo hoy {num(maximo)}% ·{' '}
          <Text color={color} weight="semibold">
            {exceso <= 0
              ? `te quedan ${num(-exceso)}%`
              : `te pasaste ${num(exceso)}%`}
          </Text>{' '}
          · reinicio en {falta(semana.resetsAt - now)}
        </Text>
        {linea5h}
      </Box>
    )
  })
}
