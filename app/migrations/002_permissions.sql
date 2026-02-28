-- Permissions and Roles System
-- Flexible RBAC with customizable roles per room

-- Core permissions that can be granted
-- These are the atomic actions users can perform
CREATE TABLE IF NOT EXISTS permissions (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL, -- 'room', 'members', 'messages', 'settings'
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Insert default permissions
INSERT OR IGNORE INTO permissions (id, name, description, category) VALUES
    -- Room permissions
    ('perm_room_delete', 'room.delete', 'Delete the entire room', 'room'),
    ('perm_room_transfer', 'room.transfer_ownership', 'Transfer room ownership to another user', 'room'),
    ('perm_room_archive', 'room.archive', 'Archive/unarchive the room', 'room'),

    -- Settings permissions
    ('perm_settings_topic', 'settings.edit_topic', 'Change room topic', 'settings'),
    ('perm_settings_description', 'settings.edit_description', 'Change room description', 'settings'),
    ('perm_settings_durable', 'settings.make_durable', 'Make room durable (persistent)', 'settings'),
    ('perm_settings_private', 'settings.make_private', 'Make room private (invite-only)', 'settings'),
    ('perm_settings_roles', 'settings.manage_roles', 'Create, edit, delete custom roles', 'settings'),

    -- Member permissions
    ('perm_members_invite', 'members.invite', 'Invite users to the room', 'members'),
    ('perm_members_kick', 'members.kick', 'Remove users from the room', 'members'),
    ('perm_members_ban', 'members.ban', 'Ban users from the room', 'members'),
    ('perm_members_mute', 'members.mute', 'Mute users (they can read but not send)', 'members'),
    ('perm_members_assign_roles', 'members.assign_roles', 'Assign roles to members', 'members'),
    ('perm_members_view', 'members.view_list', 'View member list', 'members'),

    -- Message permissions
    ('perm_msg_send', 'messages.send', 'Send messages to the room', 'messages'),
    ('perm_msg_edit_own', 'messages.edit_own', 'Edit your own messages', 'messages'),
    ('perm_msg_delete_own', 'messages.delete_own', 'Delete your own messages', 'messages'),
    ('perm_msg_edit_any', 'messages.edit_any', 'Edit any message', 'messages'),
    ('perm_msg_delete_any', 'messages.delete_any', 'Delete any message', 'messages'),
    ('perm_msg_pin', 'messages.pin', 'Pin important messages', 'messages'),
    ('perm_msg_search', 'messages.search', 'Search message history', 'messages');

-- Roles: Named collections of permissions
CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    color TEXT, -- Hex color for UI display
    is_default BOOLEAN NOT NULL DEFAULT 0, -- Default role for new members
    is_system BOOLEAN NOT NULL DEFAULT 0, -- System role (owner, everyone) - can't be deleted
    position INTEGER NOT NULL DEFAULT 0, -- Higher position = more important (for display order)
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    UNIQUE(room_id, name)
);

CREATE INDEX idx_roles_room ON roles(room_id);
CREATE INDEX idx_roles_position ON roles(room_id, position);

-- Which permissions does each role have
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id TEXT NOT NULL,
    permission_id TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE INDEX idx_role_perms_role ON role_permissions(role_id);

-- Which users have which roles in which rooms
CREATE TABLE IF NOT EXISTS user_roles (
    user_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    assigned_by TEXT, -- User who assigned this role
    assigned_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (user_id, room_id, role_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id, room_id);
CREATE INDEX idx_user_roles_room ON user_roles(room_id);

-- Bans and mutes
CREATE TABLE IF NOT EXISTS room_bans (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    banned_by TEXT NOT NULL,
    reason TEXT,
    expires_at INTEGER, -- NULL = permanent
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (banned_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(room_id, user_id)
);

CREATE INDEX idx_bans_room ON room_bans(room_id);
CREATE INDEX idx_bans_user ON room_bans(user_id);
CREATE INDEX idx_bans_expires ON room_bans(expires_at);

CREATE TABLE IF NOT EXISTS room_mutes (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    muted_by TEXT NOT NULL,
    reason TEXT,
    expires_at INTEGER, -- NULL = permanent
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (muted_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(room_id, user_id)
);

CREATE INDEX idx_mutes_room ON room_mutes(room_id);
CREATE INDEX idx_mutes_user ON room_mutes(user_id);
CREATE INDEX idx_mutes_expires ON room_mutes(expires_at);

-- Add description and private flag to rooms
ALTER TABLE rooms ADD COLUMN description TEXT;
ALTER TABLE rooms ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;

-- Invites for private rooms
CREATE TABLE IF NOT EXISTS room_invites (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    invited_user_id TEXT, -- NULL = public invite code
    invited_by TEXT NOT NULL,
    code TEXT UNIQUE, -- For shareable invite links
    uses INTEGER NOT NULL DEFAULT 0,
    max_uses INTEGER, -- NULL = unlimited
    expires_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (invited_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_invites_room ON room_invites(room_id);
CREATE INDEX idx_invites_code ON room_invites(code);
CREATE INDEX idx_invites_user ON room_invites(invited_user_id);
