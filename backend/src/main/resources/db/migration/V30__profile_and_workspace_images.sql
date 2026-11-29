-- Only normalized, bounded PNG thumbnails are persisted. Original uploads are never retained.
CREATE TABLE collector.user_profile_images (
    user_id uuid PRIMARY KEY REFERENCES collector.users(id) ON DELETE CASCADE,
    png bytea NOT NULL CHECK (octet_length(png) BETWEEN 8 AND 1500000)
);
CREATE TABLE collector.workspace_brand_images (
    workspace_id uuid PRIMARY KEY REFERENCES collector.workspaces(id) ON DELETE CASCADE,
    png bytea NOT NULL CHECK (octet_length(png) BETWEEN 8 AND 1500000)
);
