# Read-only inventory import (NetBox / DCImanager)

Scaffold only — **no live credentials, no writes to racks**.

## Contract

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/orgs/{org_id}/inventory/import/contract` | Machine-readable contract sketch |
| `POST /api/v1/orgs/{org_id}/inventory/import/dry-run` | Validate a payload; returns `would_create` previews |

### Dry-run body (shape)

```json
{
  "source": "netbox",
  "source_base_url": "https://netbox.example.invalid",
  "dry_run": true,
  "devices": [
    {
      "external_id": "nb-42",
      "name": "web-01",
      "hostname": "10.0.0.10",
      "rack_name": "A1",
      "u_position": 20,
      "u_height": 1,
      "device_type": "server",
      "reserved": false,
      "tags": ["prod"]
    }
  ]
}
```

`source` ∈ `netbox` | `dcimanager` | `generic`.

`device_type` ∈ `server` | `switch` | `pdu` | `other`.

## Future apply (not implemented)

A future `POST .../import/apply` would upsert racks/servers from the same schema. It must remain **import of inventory for monitoring**, never BMC/power/OS/port control. Upstream API tokens must not land in this scaffold.

See also [dcim-observe-only.md](./dcim-observe-only.md).
