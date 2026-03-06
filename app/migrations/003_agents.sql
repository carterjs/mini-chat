-- Agent System for Mini Chat
-- Allows external agents to participate in rooms via webhooks

-- Add user_type to distinguish humans from agents
ALTER TABLE users ADD COLUMN user_type TEXT NOT NULL DEFAULT 'human';
CREATE INDEX idx_users_type ON users(user_type);

-- API tokens for agent authentication
CREATE TABLE IF NOT EXISTS api_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    last_used_at INTEGER,
    expires_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_api_tokens_user ON api_tokens(user_id);
CREATE INDEX idx_api_tokens_hash ON api_tokens(token_hash);
CREATE INDEX idx_api_tokens_expires ON api_tokens(expires_at);

-- Agent registration in rooms
CREATE TABLE IF NOT EXISTS room_agents (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL, -- The agent's user account
    webhook_url TEXT NOT NULL,
    webhook_secret TEXT, -- Optional secret for webhook signature verification
    trigger_config TEXT NOT NULL DEFAULT '{"type":"all"}', -- JSON config: all, mentions, keywords, etc.
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(room_id, user_id)
);

CREATE INDEX idx_room_agents_room ON room_agents(room_id);
CREATE INDEX idx_room_agents_user ON room_agents(user_id);
CREATE INDEX idx_room_agents_active ON room_agents(room_id, is_active);

-- Webhook delivery logs (for debugging and monitoring)
CREATE TABLE IF NOT EXISTS webhook_logs (
    id TEXT PRIMARY KEY,
    room_agent_id TEXT NOT NULL,
    message_id TEXT,
    status_code INTEGER,
    response_time_ms INTEGER,
    error TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_agent_id) REFERENCES room_agents(id) ON DELETE CASCADE,
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE INDEX idx_webhook_logs_agent ON webhook_logs(room_agent_id);
CREATE INDEX idx_webhook_logs_created ON webhook_logs(created_at);
