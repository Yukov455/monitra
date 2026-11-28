package collectors

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"time"

	"monitra/agent/internal/config"
)

type TelemetryProxmoxCluster struct {
	Version    string `json:"version"`
	NodeCount  int    `json:"node_count"`
	VMCount    int    `json:"vm_count"`
	RunningVMs int    `json:"running_vms"`
	LXCCount   int    `json:"lxc_count"`
}

type TelemetryProxmoxNode struct {
	Name             string  `json:"name"`
	Status           string  `json:"status"`
	CPUUsagePercent  float32 `json:"cpu_usage_percent"`
	CPUCores         int     `json:"cpu_cores"`
	RAMUsagePercent  float32 `json:"ram_usage_percent"`
	RAMUsedBytes     uint64  `json:"ram_used_bytes"`
	RAMTotalBytes    uint64  `json:"ram_total_bytes"`
	DiskUsagePercent float32 `json:"disk_usage_percent"`
	DiskUsedBytes    uint64  `json:"disk_used_bytes"`
	DiskTotalBytes   uint64  `json:"disk_total_bytes"`
	UptimeSeconds    uint64  `json:"uptime_seconds"`
}

type TelemetryProxmoxVM struct {
	VMID             int     `json:"vmid"`
	Name             string  `json:"name"`
	Node             string  `json:"node"`
	Type             string  `json:"type"`
	Status           string  `json:"status"`
	CPUUsagePercent  float32 `json:"cpu_usage_percent"`
	CPUCores         int     `json:"cpu_cores"`
	RAMUsagePercent  float32 `json:"ram_usage_percent"`
	RAMUsedBytes     uint64  `json:"ram_used_bytes"`
	RAMTotalBytes    uint64  `json:"ram_total_bytes"`
	DiskUsagePercent float32 `json:"disk_usage_percent"`
	DiskUsedBytes    uint64  `json:"disk_used_bytes"`
	DiskTotalBytes   uint64  `json:"disk_total_bytes"`
	UptimeSeconds    uint64  `json:"uptime_seconds"`
}

type TelemetryProxmox struct {
	Enabled   bool                    `json:"enabled"`
	Connected bool                    `json:"connected"`
	Error     string                  `json:"error,omitempty"`
	Cluster   TelemetryProxmoxCluster `json:"cluster"`
	Nodes     []TelemetryProxmoxNode  `json:"nodes"`
	VMs       []TelemetryProxmoxVM    `json:"vms"`
}

type pveResource struct {
	Type    string  `json:"type"`
	ID      string  `json:"id"`
	Node    string  `json:"node"`
	Name    string  `json:"name"`
	Status  string  `json:"status"`
	VMID    int     `json:"vmid"`
	CPU     float64 `json:"cpu"`
	MaxCPU  int     `json:"maxcpu"`
	Mem     int64   `json:"mem"`
	MaxMem  int64   `json:"maxmem"`
	Disk    int64   `json:"disk"`
	MaxDisk int64   `json:"maxdisk"`
	Uptime  int64   `json:"uptime"`
}

type pveVersion struct {
	Version string `json:"version"`
	Release string `json:"release"`
}

// CollectProxmox gathers PVE metrics on Proxmox hosts via local pvesh (no token needed).
// Optional API tokens in config are used for remote PVE or explicit setup.
func CollectProxmox(cfg *config.ProxmoxConfig) *TelemetryProxmox {
	if cfg != nil && !cfg.Enabled && (cfg.TokenID == "" || cfg.TokenSecret == "") {
		return nil
	}

	hasToken := cfg != nil && cfg.TokenID != "" && cfg.TokenSecret != ""
	if hasToken {
		return collectProxmoxViaAPI(cfg)
	}

	if isProxmoxHost() {
		return collectProxmoxViaPvesh()
	}

	if cfg != nil && cfg.Enabled {
		return &TelemetryProxmox{
			Enabled:   true,
			Connected: false,
			Error:     "proxmox token_id/token_secret not configured",
		}
	}
	return nil
}

func isProxmoxHost() bool {
	if _, err := os.Stat("/etc/pve/.version"); err == nil {
		return true
	}
	return findPvesh() != ""
}

func findPvesh() string {
	for _, path := range []string{"/usr/sbin/pvesh", "/usr/bin/pvesh"} {
		if _, err := os.Stat(path); err == nil {
			return path
		}
	}
	return ""
}

func collectProxmoxViaPvesh() *TelemetryProxmox {
	pvesh := findPvesh()
	if pvesh == "" {
		return &TelemetryProxmox{
			Enabled:   true,
			Connected: false,
			Error:     "pvesh not found",
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()

	out := &TelemetryProxmox{
		Enabled: true,
		Nodes:   []TelemetryProxmoxNode{},
		VMs:     []TelemetryProxmoxVM{},
	}

	if verJSON, err := exec.CommandContext(ctx, pvesh, "get", "/version", "--output-format", "json").Output(); err == nil {
		var version pveVersion
		if json.Unmarshal(verJSON, &version) == nil {
			out.Cluster.Version = strings.TrimSpace(version.Version + " " + version.Release)
		}
	}

	resourcesJSON, err := exec.CommandContext(ctx, pvesh, "get", "/cluster/resources", "--output-format", "json").Output()
	if err != nil {
		out.Connected = false
		out.Error = trimExecErr(err)
		return out
	}

	var resources []pveResource
	if err := json.Unmarshal(resourcesJSON, &resources); err != nil {
		out.Connected = false
		out.Error = err.Error()
		return out
	}

	populateProxmoxFromResources(out, resources)
	out.Connected = true
	return out
}

func collectProxmoxViaAPI(cfg *config.ProxmoxConfig) *TelemetryProxmox {
	client := &http.Client{
		Timeout: 8 * time.Second,
		Transport: &http.Transport{
			TLSClientConfig: &tls.Config{InsecureSkipVerify: !cfg.VerifySSL},
		},
	}
	base := fmt.Sprintf("https://%s:%d/api2/json", cfg.Host, cfg.Port)
	auth := fmt.Sprintf("PVEAPIToken=%s=%s", cfg.TokenID, cfg.TokenSecret)

	out := &TelemetryProxmox{
		Enabled: true,
		Nodes:   []TelemetryProxmoxNode{},
		VMs:     []TelemetryProxmoxVM{},
	}

	version, err := pveGet[pveVersion](client, base+"/version", auth)
	if err == nil {
		out.Cluster.Version = strings.TrimSpace(version.Version + " " + version.Release)
	}

	resources, err := pveGet[[]pveResource](client, base+"/cluster/resources", auth)
	if err != nil {
		out.Connected = false
		out.Error = err.Error()
		return out
	}

	populateProxmoxFromResources(out, resources)
	out.Connected = true
	return out
}

func populateProxmoxFromResources(out *TelemetryProxmox, resources []pveResource) {
	for _, item := range resources {
		switch item.Type {
		case "node":
			out.Cluster.NodeCount++
			out.Nodes = append(out.Nodes, TelemetryProxmoxNode{
				Name:             item.Name,
				Status:           item.Status,
				CPUUsagePercent:  cpuPercent(item.CPU),
				CPUCores:         item.MaxCPU,
				RAMUsagePercent:  bytesPercent(item.Mem, item.MaxMem),
				RAMUsedBytes:     uint64(max64(item.Mem, 0)),
				RAMTotalBytes:    uint64(max64(item.MaxMem, 0)),
				DiskUsagePercent: bytesPercent(item.Disk, item.MaxDisk),
				DiskUsedBytes:    uint64(max64(item.Disk, 0)),
				DiskTotalBytes:   uint64(max64(item.MaxDisk, 0)),
				UptimeSeconds:    uint64(max64(item.Uptime, 0)),
			})
		case "qemu", "lxc":
			if item.Type == "lxc" {
				out.Cluster.LXCCount++
			} else {
				out.Cluster.VMCount++
			}
			if item.Status == "running" {
				out.Cluster.RunningVMs++
			}
			vmCPU := item.CPU
			if item.MaxCPU > 0 {
				vmCPU = item.CPU / float64(item.MaxCPU)
			}
			out.VMs = append(out.VMs, TelemetryProxmoxVM{
				VMID:             item.VMID,
				Name:             item.Name,
				Node:             item.Node,
				Type:             item.Type,
				Status:           item.Status,
				CPUUsagePercent:  cpuPercent(vmCPU),
				CPUCores:         item.MaxCPU,
				RAMUsagePercent:  bytesPercent(item.Mem, item.MaxMem),
				RAMUsedBytes:     uint64(max64(item.Mem, 0)),
				RAMTotalBytes:    uint64(max64(item.MaxMem, 0)),
				DiskUsagePercent: bytesPercent(item.Disk, item.MaxDisk),
				DiskUsedBytes:    uint64(max64(item.Disk, 0)),
				DiskTotalBytes:   uint64(max64(item.MaxDisk, 0)),
				UptimeSeconds:    uint64(max64(item.Uptime, 0)),
			})
		}
	}
}

func trimExecErr(err error) string {
	if err == nil {
		return ""
	}
	msg := err.Error()
	if idx := strings.Index(msg, ": exit status"); idx > 0 {
		return strings.TrimSpace(msg[:idx])
	}
	return msg
}

func pveGet[T any](client *http.Client, url, auth string) (T, error) {
	var zero T
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return zero, err
	}
	req.Header.Set("Authorization", auth)
	resp, err := client.Do(req)
	if err != nil {
		return zero, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return zero, err
	}
	if resp.StatusCode >= 300 {
		return zero, fmt.Errorf("proxmox API %s: %s", resp.Status, strings.TrimSpace(string(body)))
	}
	var wrapped struct {
		Data T `json:"data"`
	}
	if err := json.Unmarshal(body, &wrapped); err != nil {
		return zero, err
	}
	return wrapped.Data, nil
}

func cpuPercent(v float64) float32 {
	if v <= 0 {
		return 0
	}
	if v <= 1 {
		return float32(v * 100)
	}
	if v <= 100 {
		return float32(v)
	}
	return 100
}

func bytesPercent(used, total int64) float32 {
	if total <= 0 {
		return 0
	}
	return float32(float64(used) / float64(total) * 100)
}

func max64(v int64, min int64) int64 {
	if v < min {
		return min
	}
	return v
}
