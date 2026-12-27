/**
 * Release notes feature: exact route that serves cached official GitHub
 * releases of DeepSeek Harness and compares them with the installed version.
 */

import { json, messageOf, query } from '../util.js'
import { RELEASES_SOURCE_URL, createReleaseNotesService } from './service.js'

export const RELEASES_ROUTE = '/api/dsh-qols/releases/notes'

export const feature = {
  id: 'releases',
  register(ctx) {
    const log = (message) => console.log(message)
    const service = createReleaseNotesService({ log })
    const handler = async (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405, { allow: 'GET' })
        res.end()
        return
      }
      const refreshParam = query(req, 'refresh')
      const refresh = refreshParam === '1' || refreshParam === 'true'
      try {
        const snapshot = await service.getSnapshot({ refresh })
        json(res, 200, snapshot)
      } catch (error) {
        log(`[qols-releases] notes failed: ${messageOf(error)}`)
        const status = error?.code === 'RELEASES_UNAVAILABLE' ? 502 : 500
        json(res, status, { ok: false, error: messageOf(error) })
      }
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: RELEASES_ROUTE,
        handler,
      }), `qols: releases ${RELEASES_ROUTE}`)
    } catch (error) {
      log(`[qols] could not register ${RELEASES_ROUTE}: ${messageOf(error)}`)
      throw error
    }
  },
}

export { RELEASES_SOURCE_URL }
