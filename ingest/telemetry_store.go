package main

import (
	"database/sql"
)

func updateRackDCIM(db *sql.DB, orgID, host string, hw map[string]interface{}) {
	if hw == nil {
		return
	}
	thermal, _ := hw["thermal_status"].(string)
	if thermal == "" {
		thermal = "norm"
	}
	var power *int
	if v, ok := hw["power_draw_watts"].(float64); ok {
		p := int(v)
		power = &p
	}
	var temp *float64
	if v, ok := hw["temperature_celsius"].(float64); ok {
		temp = &v
	}
	var uplink *int
	if v, ok := hw["network_uplink_speed_mbps"].(float64); ok {
		u := int(v)
		uplink = &u
	}
	_, _ = db.Exec(`
		UPDATE rack_servers rs SET
			power_draw_watts = COALESCE($3, power_draw_watts),
			temperature_celsius = COALESCE($4, temperature_celsius),
			thermal_status = $5::thermal_status,
			network_uplink_speed_mbps = COALESCE($6, network_uplink_speed_mbps),
			dcim_updated_at = NOW()
		FROM racks r
		WHERE rs.rack_id = r.id AND r.org_id = $1::uuid
		  AND (rs.agent_host = $2 OR rs.hostname = $2)
	`, orgID, host, power, temp, thermal, uplink)
}

func persistTelemetryMetrics(db *sql.DB, orgID, host, checkID string, payload map[string]interface{}) {
	cpu := floatField(payload, "cpu_usage_percent")
	ram := floatField(payload, "ram_usage_percent")
	disk := floatField(payload, "disk_usage_percent")
	var checkArg interface{} = nil
	if checkID != "" {
		checkArg = checkID
	}
	_, _ = db.Exec(`
		INSERT INTO system_metrics (org_id, host, check_id, cpu_usage_percent, ram_usage_percent, disk_usage_percent)
		VALUES ($1::uuid, $2, $3, $4, $5, $6)
	`, orgID, host, checkArg, cpu, ram, disk)
}

func floatField(m map[string]interface{}, key string) *float32 {
	v, ok := m[key]
	if !ok {
		return nil
	}
	switch t := v.(type) {
	case float64:
		f := float32(t)
		return &f
	case float32:
		return &t
	default:
		return nil
	}
}
