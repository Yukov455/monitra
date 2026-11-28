package collectors

import (
	"context"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type HardwareSensors struct {
	PowerDrawWatts     *int     `json:"power_draw_watts,omitempty"`
	TemperatureCelsius *float32 `json:"temperature_celsius,omitempty"`
	ThermalStatus      string   `json:"thermal_status,omitempty"`
	NetworkUplinkMbps  *int     `json:"network_uplink_speed_mbps,omitempty"`
}

var ipmiTempRe = regexp.MustCompile(`(?i)degrees\s+C\s*:\s*([\d.]+)`)
var ipmiPowerRe = regexp.MustCompile(`(?i)Instantaneous power reading:\s*([\d.]+)\s*Watts`)

// CollectHardware reads IPMI sensors when ipmitool is available (Module 3).
func CollectHardware() *HardwareSensors {
	text, ok := readIPMISensors()
	if !ok {
		return proxmoxHardwareFallback()
	}
	s := parseIPMISensorText(text)
	if s.ThermalStatus == "" {
		s.ThermalStatus = "norm"
	}
	return s
}

func readIPMISensors() (string, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	for _, args := range [][]string{
		{"-I", "open", "sensor"},
		{"sensor"},
	} {
		out, err := exec.CommandContext(ctx, "ipmitool", args...).Output()
		if err == nil && len(out) > 0 {
			return string(out), true
		}
	}
	return "", false
}

func parseIPMISensorText(text string) *HardwareSensors {
	s := &HardwareSensors{}
	if m := ipmiPowerRe.FindStringSubmatch(text); len(m) > 1 {
		if w, err := strconv.Atoi(strings.Split(m[1], ".")[0]); err == nil {
			s.PowerDrawWatts = &w
		}
	}
	for _, line := range strings.Split(text, "\n") {
		lower := strings.ToLower(line)
		if s.PowerDrawWatts == nil && strings.Contains(lower, "watt") {
			if w := parseIPMITableValue(line, "watt"); w != nil {
				s.PowerDrawWatts = w
			}
		}
		if s.TemperatureCelsius == nil && (strings.Contains(lower, "temp") || strings.Contains(lower, "ambient") || strings.Contains(lower, "inlet")) {
			if t := parseIPMITableTemp(line); t != nil {
				s.TemperatureCelsius = t
				s.ThermalStatus = thermalFromTemp(*t)
			}
			if m := ipmiTempRe.FindStringSubmatch(line); len(m) > 1 {
				if t, err := strconv.ParseFloat(m[1], 32); err == nil {
					v := float32(t)
					s.TemperatureCelsius = &v
					s.ThermalStatus = thermalFromTemp(v)
				}
			}
		}
	}
	return s
}

// HP iLO table: "Power Meter | 268 | Watts | ok" or "01-Inlet Ambient | 37,000 | degrees C | ok"
func parseIPMITableValue(line, unit string) *int {
	parts := strings.Split(line, "|")
	if len(parts) < 3 {
		return nil
	}
	name := strings.ToLower(strings.TrimSpace(parts[0]))
	valStr := strings.TrimSpace(parts[1])
	unitStr := strings.ToLower(strings.TrimSpace(parts[2]))
	if !strings.Contains(unitStr, unit) {
		return nil
	}
	if unit == "watt" && !strings.Contains(name, "power meter") && !strings.Contains(name, "power") {
		// Prefer total chassis power, skip per-PSU lines when scanning generically.
		if strings.Contains(name, "supply") {
			return nil
		}
	}
	n := normalizeIPMINumber(valStr)
	if n == nil {
		return nil
	}
	v := int(*n)
	return &v
}

func parseIPMITableTemp(line string) *float32 {
	parts := strings.Split(line, "|")
	if len(parts) < 3 {
		return nil
	}
	name := strings.ToLower(strings.TrimSpace(parts[0]))
	unitStr := strings.ToLower(strings.TrimSpace(parts[2]))
	if !strings.Contains(unitStr, "degree") {
		return nil
	}
	if !(strings.Contains(name, "inlet") || strings.Contains(name, "ambient") || strings.Contains(name, "temp")) {
		return nil
	}
	n := normalizeIPMINumber(strings.TrimSpace(parts[1]))
	if n == nil {
		return nil
	}
	v := float32(*n)
	return &v
}

func normalizeIPMINumber(raw string) *float64 {
	raw = strings.TrimSpace(raw)
	if raw == "" || strings.EqualFold(raw, "na") {
		return nil
	}
	raw = strings.ReplaceAll(raw, ",", ".")
	if i := strings.Index(raw, "."); i >= 0 {
		raw = raw[:i]
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return nil
	}
	return &v
}

func thermalFromTemp(c float32) string {
	switch {
	case c >= 75:
		return "critical"
	case c >= 60:
		return "warning"
	default:
		return "norm"
	}
}

func proxmoxHardwareFallback() *HardwareSensors {
	return &HardwareSensors{ThermalStatus: "norm"}
}
