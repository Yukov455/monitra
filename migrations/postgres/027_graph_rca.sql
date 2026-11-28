-- Module 7: Graph-based Root Cause Analysis

CREATE TABLE IF NOT EXISTS topology_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    node_type TEXT NOT NULL CHECK (node_type IN ('server','db','service','switch','network','app')),
    name TEXT NOT NULL,
    external_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, external_id)
);

CREATE TABLE IF NOT EXISTS topology_edges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    source_id UUID NOT NULL REFERENCES topology_nodes(id) ON DELETE CASCADE,
    target_id UUID NOT NULL REFERENCES topology_nodes(id) ON DELETE CASCADE,
    dependency_type TEXT NOT NULL CHECK (dependency_type IN ('network','api','db_connection','hosting')),
    weight NUMERIC NOT NULL DEFAULT 1.0,
    UNIQUE (source_id, target_id, dependency_type)
);

CREATE INDEX IF NOT EXISTS idx_topo_nodes_org ON topology_nodes(org_id);
CREATE INDEX IF NOT EXISTS idx_topo_edges_org ON topology_edges(org_id);

CREATE TABLE IF NOT EXISTS incident_rca_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    root_cause_node_id UUID REFERENCES topology_nodes(id) ON DELETE SET NULL,
    blast_radius JSONB NOT NULL DEFAULT '[]'::jsonb,
    confidence_score NUMERIC,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (incident_id)
);

CREATE OR REPLACE FUNCTION compute_blast_radius(start_node UUID, p_org UUID)
RETURNS TABLE(node_id UUID, depth INT, path UUID[]) AS $$
    WITH RECURSIVE walk AS (
        SELECT start_node AS node_id, 0 AS depth, ARRAY[start_node] AS path
        UNION ALL
        SELECT e.target_id, w.depth + 1, w.path || e.target_id
        FROM walk w
        JOIN topology_edges e ON e.source_id = w.node_id AND e.org_id = p_org
        WHERE NOT (e.target_id = ANY(w.path)) AND w.depth < 10
    )
    SELECT * FROM walk;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION compute_root_cause_candidates(start_node UUID, p_org UUID)
RETURNS TABLE(node_id UUID, depth INT) AS $$
    WITH RECURSIVE walk AS (
        SELECT start_node AS node_id, 0 AS depth
        UNION ALL
        SELECT e.source_id, w.depth + 1
        FROM walk w
        JOIN topology_edges e ON e.target_id = w.node_id AND e.org_id = p_org
        WHERE w.depth < 10
    )
    SELECT * FROM walk;
$$ LANGUAGE sql STABLE;

SELECT enable_org_rls('topology_nodes'::regclass);
SELECT enable_org_rls('topology_edges'::regclass);
SELECT enable_org_rls('incident_rca_results'::regclass);
