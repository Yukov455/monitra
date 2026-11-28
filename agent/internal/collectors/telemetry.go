package collectors

import (
	"context"
	"os"
	"os/exec"
	"strings"
	"time"

	"monitra/agent/internal/config"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/load"
	"github.com/shirou/gopsutil/v4/mem"
	"github.com/shirou/gopsutil/v4/net"
	"github.com/shirou/gopsutil/v4/process"
)

type TelemetryIP struct {
	Iface string `json:"iface"`
	IP    string `json:"ip"`
}

type TelemetryProcess struct {
	PID        int32   `json:"pid"`
	Name       string  `json:"name"`
	CPUPercent float64 `json:"cpu_percent"`
	MemPercent float32 `json:"mem_percent"`
}

type TelemetryDocker struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Image  string `json:"image"`
	Status string `json:"status"`
}

type TelemetryVM struct {
	Name  string `json:"name"`
	State string `json:"state"`
}

type Telemetry struct {
	Host             string             `json:"host"`
	Timestamp        string             `json:"timestamp"`
	CPUUsagePercent  float32            `json:"cpu_usage_percent"`
	RAMUsagePercent  float32            `json:"ram_usage_percent"`
	DiskUsagePercent float32            `json:"disk_usage_percent"`
	RAMTotalBytes    uint64             `json:"ram_total_bytes"`
	RAMUsedBytes     uint64             `json:"ram_used_bytes"`
	DiskTotalBytes   uint64             `json:"disk_total_bytes"`
	DiskUsedBytes    uint64             `json:"disk_used_bytes"`
	LoadAvg          []float64          `json:"load_avg"`
	IPs              []TelemetryIP      `json:"ips"`
	Processes        []TelemetryProcess `json:"processes"`
	Docker           []TelemetryDocker  `json:"docker"`
	VMs              []TelemetryVM      `json:"vms"`
	Proxmox          *TelemetryProxmox  `json:"proxmox,omitempty"`
	Hardware         *HardwareSensors   `json:"hardware,omitempty"`
}

func CollectTelemetry(host string, proxmoxCfg *config.ProxmoxConfig) (Telemetry, error) {
	t := Telemetry{
		Host:      host,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}
	if pct, err := cpu.Percent(0, false); err == nil && len(pct) > 0 {
		t.CPUUsagePercent = float32(pct[0])
	}
	if vm, err := mem.VirtualMemory(); err == nil {
		t.RAMUsagePercent = float32(vm.UsedPercent)
		t.RAMTotalBytes = vm.Total
		t.RAMUsedBytes = vm.Used
	}
	if du, err := disk.Usage("/"); err == nil {
		t.DiskUsagePercent = float32(du.UsedPercent)
		t.DiskTotalBytes = du.Total
		t.DiskUsedBytes = du.Used
	}
	if la, err := load.Avg(); err == nil {
		t.LoadAvg = []float64{la.Load1, la.Load5, la.Load15}
	}
	t.IPs = collectIPs()
	t.Processes = collectTopProcesses(12)
	t.Docker = collectDocker()
	t.VMs = collectVMs()
	if px := CollectProxmox(proxmoxCfg); px != nil {
		t.Proxmox = px
		if px.Connected && len(px.VMs) > 0 {
			t.VMs = proxmoxVMsAsLegacy(px.VMs)
		}
	}
	t.Hardware = CollectHardware()
	return t, nil
}

func proxmoxVMsAsLegacy(vms []TelemetryProxmoxVM) []TelemetryVM {
	out := make([]TelemetryVM, 0, len(vms))
	for _, vm := range vms {
		out = append(out, TelemetryVM{Name: vm.Name, State: vm.Status})
	}
	return out
}

func collectIPs() []TelemetryIP {
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil
	}
	var out []TelemetryIP
	for _, iface := range ifaces {
		for _, addr := range iface.Addrs {
			ip := strings.Split(addr.Addr, "/")[0]
			if ip == "" || ip == "127.0.0.1" || strings.HasPrefix(ip, "fe80:") {
				continue
			}
			out = append(out, TelemetryIP{Iface: iface.Name, IP: ip})
		}
	}
	return out
}

func collectTopProcesses(limit int) []TelemetryProcess {
	procs, err := process.Processes()
	if err != nil {
		return nil
	}
	type scored struct {
		p   TelemetryProcess
		cpu float64
	}
	var scoredList []scored
	for _, p := range procs {
		name, _ := p.Name()
		cpuPct, _ := p.CPUPercent()
		memPct, _ := p.MemoryPercent()
		scoredList = append(scoredList, scored{
			p: TelemetryProcess{
				PID:        p.Pid,
				Name:       name,
				CPUPercent: cpuPct,
				MemPercent: memPct,
			},
			cpu: cpuPct,
		})
		if len(scoredList) > limit*3 {
			break
		}
	}
	for i := 0; i < len(scoredList); i++ {
		for j := i + 1; j < len(scoredList); j++ {
			if scoredList[j].cpu > scoredList[i].cpu {
				scoredList[i], scoredList[j] = scoredList[j], scoredList[i]
			}
		}
	}
	if len(scoredList) > limit {
		scoredList = scoredList[:limit]
	}
	out := make([]TelemetryProcess, len(scoredList))
	for i, s := range scoredList {
		out[i] = s.p
	}
	return out
}

func collectDocker() []TelemetryDocker {
	if _, err := os.Stat("/var/run/docker.sock"); err != nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "docker", "ps", "--format", "{{.ID}}|{{.Names}}|{{.Image}}|{{.Status}}").Output()
	if err != nil {
		return nil
	}
	var containers []TelemetryDocker
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "|", 4)
		if len(parts) < 4 {
			continue
		}
		containers = append(containers, TelemetryDocker{
			ID:     parts[0],
			Name:   parts[1],
			Image:  parts[2],
			Status: parts[3],
		})
		if len(containers) >= 20 {
			break
		}
	}
	return containers
}

func collectVMs() []TelemetryVM {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "virsh", "-c", "qemu:///system", "list", "--all").Output()
	if err != nil {
		return nil
	}
	var vms []TelemetryVM
	lines := strings.Split(string(out), "\n")
	for i, line := range lines {
		if i < 2 || strings.TrimSpace(line) == "" {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 3 {
			continue
		}
		vms = append(vms, TelemetryVM{Name: fields[1], State: fields[2]})
		if len(vms) >= 20 {
			break
		}
	}
	return vms
}
