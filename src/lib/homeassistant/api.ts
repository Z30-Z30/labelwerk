/**
 * Devices and entities from Home Assistant, as delivered by the app's own
 * server (server/homeassistant.mjs). The browser never holds the access token.
 */

export interface HaEntity {
  entityId: string
  name: string
  domain: string
}

export interface HaDevice {
  id: string
  name: string
  manufacturer: string | null
  model: string | null
  modelId: string | null
  area: string | null
  swVersion: string | null
  hwVersion: string | null
  serialNumber: string | null
  ip: string[]
  mac: string[]
  hostname: string | null
  /** The device's own web page, if the integration knows it */
  configurationUrl: string | null
  /** The device's page in Home Assistant */
  url: string | null
  entities: HaEntity[]
}

export interface HaLooseEntity extends HaEntity {
  area: string | null
}

export interface HaInventory {
  haName: string | null
  haVersion: string | null
  devices: HaDevice[]
  /** Entities that belong to no device (helpers, templates, …) */
  entities: HaLooseEntity[]
}

export type HaProblem =
  /** There is no server behind the app (opened from a plain web server or in development) */
  | { kind: 'no-server' }
  /** The server has no HA_URL / HA_TOKEN */
  | { kind: 'not-configured' }
  /** Home Assistant could not be reached or refused */
  | { kind: 'failed'; message: string }

export class HaError extends Error {
  problem: HaProblem
  constructor(problem: HaProblem) {
    super(problem.kind === 'failed' ? problem.message : problem.kind)
    this.problem = problem
  }
}

/** Load the inventory. Throws a HaError that says what is missing. */
export async function loadHaInventory(): Promise<HaInventory> {
  let response: Response
  try {
    response = await fetch('api/ha/devices', { signal: AbortSignal.timeout(20000) })
  } catch {
    throw new HaError({ kind: 'no-server' })
  }
  const isJson = response.headers.get('content-type')?.includes('application/json') ?? false
  if (!isJson) throw new HaError({ kind: 'no-server' })
  const body = await response.json() as HaInventory | { error?: string }
  if (response.ok) return body as HaInventory
  if (response.status === 501) throw new HaError({ kind: 'not-configured' })
  throw new HaError({ kind: 'failed', message: (body as { error?: string }).error ?? `HTTP ${response.status}` })
}
