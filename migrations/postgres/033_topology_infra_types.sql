-- Extend topology node types for infrastructure hierarchy (server / VM / container / hypervisor)

ALTER TABLE topology_nodes DROP CONSTRAINT IF EXISTS topology_nodes_node_type_check;
ALTER TABLE topology_nodes ADD CONSTRAINT topology_nodes_node_type_check
    CHECK (node_type IN (
        'server', 'db', 'service', 'switch', 'network', 'app',
        'container', 'vm', 'hypervisor'
    ));

CREATE INDEX IF NOT EXISTS idx_logs_org_ts ON logs (org_id, timestamp DESC);
