export type ServerHealthStatus = 'up' | 'down' | 'degraded' | 'unknown'
export type RackDeviceType = 'server' | 'switch' | 'pdu' | 'other'

export interface PortCheck {
  port: number
  status: ServerHealthStatus
}

export interface RackServer {
  id: string
  rack_id: string
  name: string
  hostname: string
  u_position: number
  u_height: 1 | 2 | 4
  ping_enabled: boolean
  ping_target: string
  ping_status: ServerHealthStatus
  agent_host?: string | null
  ports: PortCheck[]
  power_draw_watts?: number | null
  thermal_status?: 'norm' | 'warning' | 'critical' | null
  network_uplink_speed_mbps?: number | null
  temperature_celsius?: number | null
  device_type?: RackDeviceType
  reserved?: boolean
}

export interface Rack {
  id: string
  org_id: string
  name: string
  location: string
  height_u: number
  description?: string
  hall_id?: string | null
  row_id?: string | null
  map_x?: number | null
  map_z?: number | null
  map_rotation?: number
  servers: RackServer[]
}

export type RackInput = Pick<Rack, 'name' | 'location' | 'height_u' | 'description'>
export type RackServerInput = Pick<
  RackServer,
  | 'name'
  | 'hostname'
  | 'u_position'
  | 'u_height'
  | 'ping_enabled'
  | 'ping_target'
  | 'agent_host'
  | 'device_type'
  | 'reserved'
> & {
  ports: { port: number; status?: ServerHealthStatus }[]
}
