# DCIM observe-only boundary

Monitra clones **availability + inventory overlay**, not DCImanager-style server management.

## In scope (observe)

- Uptime checks (HTTP/TCP/ping/DNS/SSL/heartbeat) and incidents
- Rack / U inventory visualization
- Device type labels: `server` | `switch` | `pdu` | `other`
- Reserved U placeholders (inventory only)
- Color-by-availability from ping/ports, linked checks (`rack_server_id`), and agent presence
- Agent telemetry readouts (CPU/RAM/disk, optional BMC **sensor read** for power/temp)
- Incident → rack blast radius (neighbors in the same rack)
- Public status pages linked to checks or rack servers
- Read-only inventory import **scaffolding** (NetBox / DCI dry-run) — see [inventory-import-readonly.md](./inventory-import-readonly.md)

## Out of scope (never)

- BMC / IPMI **control**: power on/off, reboot, BIOS writes
- OS install / PXE / imaging
- Switch port or VLAN changes
- PDU outlet switching
- IPAM address allocation / provisioning
- Any write path that “manages the server” remotely as a DCIM control plane

## Positioning

Use Monitra **beside** DCImanager/NetBox: they own hardware control; Monitra owns “is it up, where is it, who is affected, tell the customer.”
