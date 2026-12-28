import Schema from '@deepseek-ai/schemastery'

import { features } from './features/index.js'
import { recordRegistration, resetRegistrations } from './features/health.js'

export const name = 'qols'

export const inject = ['webServer']

/**
 * The only knob worth exposing: the Liked plugins card can install, update,
 * toggle and remove plugins in the profile through the host plugin manager.
 * Teams that pin their profile can turn those mutations off without editing
 * the plugin.
 */
export const Config = Schema.object({
  updates: Schema.object({
    enabled: Schema.boolean()
      .default(true)
      .description('Allow the Liked plugins settings section to install, update, toggle and remove plugins in the current profile.'),
  }).default({}),
})

export function apply(ctx, config) {
  console.log('[qols] loaded')
  const runtime = { updatesEnabled: config?.updates?.enabled !== false }
  resetRegistrations()
  for (const feature of features) {
    try {
      feature.register(ctx, runtime)
      recordRegistration(feature.id, null)
    } catch (error) {
      recordRegistration(feature.id, error)
      console.error('[qols] feature failed', feature && feature.id, error)
    }
  }
}
