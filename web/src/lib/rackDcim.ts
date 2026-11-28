import type { Rack, RackServer } from '../types/rack'

export type ThermalLevel = 'norm' | 'warning' | 'critical'

export function rackThermalSummary(rack: Rack) {
  let norm = 0
  let warning = 0
  let critical = 0
  let totalWatts = 0
  let withPower = 0
  for (const s of rack.servers) {
    const t = s.thermal_status || 'norm'
    if (t === 'critical') critical++
    else if (t === 'warning') warning++
    else norm++
    if (s.power_draw_watts != null) {
      totalWatts += s.power_draw_watts
      withPower++
    }
  }
  return { norm, warning, critical, totalWatts, withPower }
}

export function dcimBalanceAdvice(rack: Rack): string[] {
  const tips: string[] = []
  const { critical, warning, totalWatts } = rackThermalSummary(rack)
  const hot = rack.servers.filter((s) => s.thermal_status === 'critical' || s.thermal_status === 'warning')
  const cold = rack.servers.filter((s) => (s.thermal_status || 'norm') === 'norm' && s.power_draw_watts != null)

  if (critical > 0) {
    tips.push(
      `В стойке «${rack.name}» ${critical} узел(ов) в критической тепловой зоне — перенесите нагрузку на соседние U или усильте обдув.`,
    )
  }
  if (warning > 0 && critical === 0) {
    tips.push(`Предупреждение по температуре на ${warning} сервере(ах): запланируйте балансировку до пика нагрузки.`)
  }
  if (hot.length > 0 && cold.length > 0) {
    const hottest = [...hot].sort((a, b) => (b.power_draw_watts ?? 0) - (a.power_draw_watts ?? 0))[0]
    const target = [...cold].sort((a, b) => (a.power_draw_watts ?? 0) - (b.power_draw_watts ?? 0))[0]
    if (hottest && target) {
      tips.push(
        `Рекомендация: снизить нагрузку на «${hottest.name}» (U${hottest.u_position}) и перераспределить сервисы на «${target.name}» (U${target.u_position}).`,
      )
    }
  }
  if (totalWatts > 0 && rack.servers.length >= 3) {
    const avg = totalWatts / rack.servers.filter((s) => s.power_draw_watts != null).length
    const overloaded = rack.servers.filter((s) => (s.power_draw_watts ?? 0) > avg * 1.35)
    if (overloaded.length > 0) {
      tips.push(
        `Потребление выше среднего (+35%): ${overloaded.map((s) => s.name).join(', ')}. Суммарно по стойке ~${totalWatts} Вт.`,
      )
    }
  }
  if (tips.length === 0) {
    tips.push('Тепловой баланс в норме. Продолжайте мониторинг через агент (чтение сенсоров / Proxmox).')
  }
  return tips
}

export function serverDcimAdvice(server: RackServer, rack: Rack): string[] {
  const tips: string[] = []
  if (server.thermal_status === 'critical') {
    tips.push('Критическая температура: проверьте вентиляторы, пыль и загрузку CPU.')
  } else if (server.thermal_status === 'warning') {
    tips.push('Повышенная температура: рассмотрите перенос виртуальных машин на менее нагруженный узел.')
  }
  const peers = rack.servers.filter((s) => s.id !== server.id && s.power_draw_watts != null)
  if (server.power_draw_watts != null && peers.length > 0) {
    const avg = peers.reduce((a, s) => a + (s.power_draw_watts ?? 0), 0) / peers.length
    if (server.power_draw_watts > avg * 1.3) {
      const lighter = [...peers].sort((a, b) => (a.power_draw_watts ?? 0) - (b.power_draw_watts ?? 0))[0]
      if (lighter) {
        tips.push(`Потребление ${server.power_draw_watts} Вт выше среднего по стойке. Кандидат для разгрузки: «${lighter.name}».`)
      }
    }
  }
  if (server.network_uplink_speed_mbps != null && server.network_uplink_speed_mbps < 1000) {
    tips.push(`Uplink ${server.network_uplink_speed_mbps} Мбит/с — при росте трафика рассмотрите апгрейд до 10G.`)
  }
  return tips
}
