import { expect, mock, test } from 'claude-code/testing'

const DIA = 86_400_000
const NOW = Date.parse('2026-12-10T12:00:00Z')

const BANDA = {
  plugin: 'uso-semanal',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

// Día 3 del ciclo (faltan 4,5 días): máximo 42,9%.
const casos = [
  { usado: 30, color: '#22c55e', texto: /^te quedan 12,9%/ },
  { usado: 50, color: '#f97316', texto: /^te pasaste 7,1%/ },
  { usado: 53, color: '#ef4444', texto: /^te pasaste 10,1%/ },
]

for (const c of casos) {
  test(`uso ${c.usado}%`, async ($, on) => {
    mock.clock(on, { now: NOW })
    mock.store(on)
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.measure', (_, e) => ({ changed: e.changed }))
    on('session.usage', () => ({
      value: { startedAt: NOW, context: { window: 200000 }, rateLimits: [] },
    }))

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.session.measure({
      context: { window: 200000 },
      changed: ['rateLimits'],
      rateLimits: [
        { kind: 'seven_day', percentUsed: c.usado, resetsAt: new Date(NOW + 4.5 * DIA).toISOString() },
        { kind: 'five_hour', percentUsed: 12, resetsAt: new Date(NOW + 5_400_000).toISOString() },
      ],
    })

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...BANDA, surface })
      expect((await ui.find({ type: 'Text', text: c.texto }))?.props.color).toBe(c.color)
      expect(await ui.find({ type: 'Text', text: /Día 3 de 7.*máximo hoy 42,9%.*4 d 12 h/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /5 h: 12% usado · se reinicia en 1 h 30 min/ })).toBeDefined()
      await ui.unmount()
    }
  })
}
