/**
 * Reads devices and entities from Home Assistant.
 *
 * The app in the browser never talks to Home Assistant itself: the access
 * token stays here on the server, and the browser only gets the finished list.
 *
 * Everything needed (device, entity and area registry) is only available over
 * Home Assistant's WebSocket API.
 */

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/
const MAC = /^(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i

/** How to reach Home Assistant, from the environment. `null` = not set up. */
export function haConnection(env = process.env) {
  const token = env.HA_TOKEN?.trim()
  const url = env.HA_URL?.trim()
  if (url && token) {
    const base = new URL(url)
    const ws = new URL(base)
    ws.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
    ws.pathname = `${base.pathname.replace(/\/+$/, '')}/api/websocket`
    return { wsUrl: ws.href, token, baseUrl: base.href.replace(/\/+$/, ''), source: 'env' }
  }
  // Running as a Home Assistant add-on: the Supervisor provides access
  if (env.SUPERVISOR_TOKEN) {
    return { wsUrl: 'ws://supervisor/core/websocket', token: env.SUPERVISOR_TOKEN, baseUrl: null, source: 'supervisor' }
  }
  return null
}

const COMMANDS = {
  devices: { type: 'config/device_registry/list', required: true },
  entities: { type: 'config/entity_registry/list', required: true },
  areas: { type: 'config/area_registry/list', required: false },
  states: { type: 'get_states', required: true },
  config: { type: 'get_config', required: false },
}

/** Fetch the raw registries and states over one short WebSocket session. */
export function fetchRegistries({ wsUrl, token }, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const names = Object.keys(COMMANDS)
    const results = {}
    let pending = names.length
    let settled = false
    const ws = new WebSocket(wsUrl)

    const finish = (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { ws.close() } catch { /* already closed */ }
      if (error) reject(error)
      else resolve(results)
    }
    const timer = setTimeout(() => finish(new Error('Home Assistant did not answer in time')), timeoutMs)

    ws.addEventListener('message', (event) => {
      let message
      try { message = JSON.parse(event.data) } catch { return }

      if (message.type === 'auth_required') {
        ws.send(JSON.stringify({ type: 'auth', access_token: token }))
      } else if (message.type === 'auth_invalid') {
        finish(new Error('Home Assistant rejects the access token (check HA_TOKEN)'))
      } else if (message.type === 'auth_ok') {
        names.forEach((name, index) => ws.send(JSON.stringify({ id: index + 1, type: COMMANDS[name].type })))
      } else if (message.type === 'result') {
        const name = names[message.id - 1]
        if (!name) return
        if (message.success) {
          results[name] = message.result
        } else if (COMMANDS[name].required) {
          finish(new Error(`Home Assistant: ${message.error?.message ?? 'Abfrage fehlgeschlagen'} (${COMMANDS[name].type})`))
          return
        }
        if (--pending === 0) finish()
      }
    })
    ws.addEventListener('error', () => finish(new Error('Home Assistant cannot be reached (check HA_URL)')))
    ws.addEventListener('close', () => finish(new Error('Home Assistant hat die Verbindung geschlossen')))
  })
}

const unique = (values) => [...new Set(values.filter(Boolean))]
const normaliseMac = (mac) => mac.toUpperCase().replace(/-/g, ':')

/** IP addresses / MAC addresses / host name that an entity's state reveals about its device */
function networkHints(entityId, state) {
  const hints = { ip: [], mac: [], hostname: [] }
  if (!state) return hints
  const attributes = state.attributes ?? {}

  for (const key of ['ip', 'ip_address', 'ipv4_address', 'local_ip']) {
    if (typeof attributes[key] === 'string' && IPV4.test(attributes[key])) hints.ip.push(attributes[key])
  }
  for (const key of ['mac', 'mac_address']) {
    if (typeof attributes[key] === 'string' && MAC.test(attributes[key])) hints.mac.push(normaliseMac(attributes[key]))
  }
  for (const key of ['host_name', 'hostname']) {
    if (typeof attributes[key] === 'string' && attributes[key]) hints.hostname.push(attributes[key])
  }

  // Sensors such as "sensor.shelly_ip_address" or "sensor.esp_mac" carry the value as their state
  const value = typeof state.state === 'string' ? state.state.trim() : ''
  if (/(^|[._])ip([._]|$)|ip_address|ip_adresse/.test(entityId) && IPV4.test(value)) hints.ip.push(value)
  if (/(^|[._])mac([._]|$)|mac_address|mac_adresse/.test(entityId) && MAC.test(value)) hints.mac.push(normaliseMac(value))
  return hints
}

/**
 * Turn the registries into what a label needs: one entry per device with its
 * name, model, room, network addresses and entities — plus the entities that
 * belong to no device (helpers, templates, …).
 */
export function buildDeviceList({ devices = [], entities = [], areas = [], states = [], config = null }, baseUrl = null) {
  const areaNames = new Map(areas.map(area => [area.area_id, area.name]))
  const stateById = new Map(states.map(state => [state.entity_id, state]))
  const entitiesByDevice = new Map()
  const loose = []

  for (const entry of entities) {
    if (entry.disabled_by) continue
    const state = stateById.get(entry.entity_id)
    const entity = {
      entityId: entry.entity_id,
      name: entry.name || state?.attributes?.friendly_name || entry.original_name || entry.entity_id,
      domain: entry.entity_id.split('.')[0],
      areaId: entry.area_id ?? null,
    }
    if (entry.device_id) {
      if (!entitiesByDevice.has(entry.device_id)) entitiesByDevice.set(entry.device_id, [])
      entitiesByDevice.get(entry.device_id).push(entity)
    } else {
      loose.push(entity)
    }
  }

  const haUrl = baseUrl ?? config?.external_url ?? config?.internal_url ?? null

  const deviceList = devices
    .filter(device => !device.disabled_by && device.entry_type !== 'service')
    .map(device => {
      const own = entitiesByDevice.get(device.id) ?? []
      const ip = []
      const mac = (device.connections ?? [])
        .filter(([type, value]) => type === 'mac' && typeof value === 'string')
        .map(([, value]) => normaliseMac(value))
      const hostname = []

      // Many integrations link to the device's own web page: http://192.168.1.20
      if (device.configuration_url) {
        try {
          const host = new URL(device.configuration_url).hostname
          if (IPV4.test(host)) ip.push(host)
          else if (host && !host.includes('homeassistant')) hostname.push(host)
        } catch { /* not a URL (e.g. "homeassistant://…") */ }
      }
      for (const entity of own) {
        const hints = networkHints(entity.entityId, stateById.get(entity.entityId))
        ip.push(...hints.ip)
        mac.push(...hints.mac)
        hostname.push(...hints.hostname)
      }

      return {
        id: device.id,
        name: device.name_by_user || device.name || 'Unnamed device',
        manufacturer: device.manufacturer ?? null,
        model: device.model ?? null,
        modelId: device.model_id ?? null,
        area: areaNames.get(device.area_id) ?? null,
        swVersion: device.sw_version ?? null,
        hwVersion: device.hw_version ?? null,
        serialNumber: device.serial_number ?? null,
        ip: unique(ip),
        mac: unique(mac),
        hostname: unique(hostname)[0] ?? null,
        configurationUrl: /^https?:/.test(device.configuration_url ?? '') ? device.configuration_url : null,
        url: haUrl ? `${haUrl.replace(/\/+$/, '')}/config/devices/device/${device.id}` : null,
        entities: own
          .map(({ entityId, name, domain }) => ({ entityId, name, domain }))
          .sort((a, b) => a.entityId.localeCompare(b.entityId)),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))

  return {
    haName: config?.location_name ?? null,
    haVersion: config?.version ?? null,
    devices: deviceList,
    entities: loose
      .map(({ entityId, name, domain, areaId }) => ({ entityId, name, domain, area: areaNames.get(areaId) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de')),
  }
}
