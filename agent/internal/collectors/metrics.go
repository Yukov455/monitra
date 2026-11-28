package collectors

import (
	"bufio"
	"os"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/mem"
)

type Metrics struct {
	CPUUsagePercent  float32 `json:"cpu_usage_percent"`
	RAMUsagePercent  float32 `json:"ram_usage_percent"`
	DiskUsagePercent float32 `json:"disk_usage_percent"`
}

func SystemMetrics() (Metrics, error) {
	var m Metrics
	if pct, err := cpu.Percent(0, false); err == nil && len(pct) > 0 {
		m.CPUUsagePercent = float32(pct[0])
	}
	if vm, err := mem.VirtualMemory(); err == nil {
		m.RAMUsagePercent = float32(vm.UsedPercent)
	}
	if du, err := disk.Usage("/"); err == nil {
		m.DiskUsagePercent = float32(du.UsedPercent)
	}
	return m, nil
}

func TailFile(path string, maxLines int) ([]string, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	var lines []string
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		lines = append(lines, scanner.Text())
		if len(lines) > maxLines {
			lines = lines[1:]
		}
	}
	return lines, scanner.Err()
}
