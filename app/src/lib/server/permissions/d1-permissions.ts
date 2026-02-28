/**
 * D1 Permissions Adapter Implementation
 */

import type {
	PermissionsAdapter,
	Permission,
	Role,
	RoleWithPermissions,
	UserRole,
	RoomBan,
	RoomMute,
	RoomInvite
} from './types';
import { DEFAULT_ROLES } from './types';

export class D1PermissionsAdapter implements PermissionsAdapter {
	constructor(private db: D1Database) {}

	// Permissions
	async getAllPermissions(): Promise<Permission[]> {
		const result = await this.db.prepare('SELECT * FROM permissions').all();
		return (result.results || []).map(this.mapPermission);
	}

	async getPermissionsByCategory(category: string): Promise<Permission[]> {
		const result = await this.db
			.prepare('SELECT * FROM permissions WHERE category = ?')
			.bind(category)
			.all();
		return (result.results || []).map(this.mapPermission);
	}

	// Roles
	async getRole(roleId: string): Promise<Role | null> {
		const result = await this.db
			.prepare('SELECT * FROM roles WHERE id = ?')
			.bind(roleId)
			.first();
		return result ? this.mapRole(result) : null;
	}

	async getRolesByRoom(roomId: string): Promise<Role[]> {
		const result = await this.db
			.prepare('SELECT * FROM roles WHERE room_id = ? ORDER BY position DESC')
			.bind(roomId)
			.all();
		return (result.results || []).map(this.mapRole);
	}

	async getRoleWithPermissions(roleId: string): Promise<RoleWithPermissions | null> {
		const role = await this.getRole(roleId);
		if (!role) return null;

		const permissions = await this.getRolePermissions(roleId);
		return { ...role, permissions };
	}

	async createRole(role: Omit<Role, 'id' | 'createdAt' | 'updatedAt'>): Promise<Role> {
		const id = crypto.randomUUID();
		await this.db
			.prepare(
				`INSERT INTO roles (id, room_id, name, description, color, is_default, is_system, position)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				id,
				role.roomId,
				role.name,
				role.description || null,
				role.color || null,
				role.isDefault ? 1 : 0,
				role.isSystem ? 1 : 0,
				role.position
			)
			.run();

		return this.getRole(id) as Promise<Role>;
	}

	async updateRole(roleId: string, updates: Partial<Role>): Promise<void> {
		const fields: string[] = [];
		const values: any[] = [];

		if (updates.name !== undefined) {
			fields.push('name = ?');
			values.push(updates.name);
		}
		if (updates.description !== undefined) {
			fields.push('description = ?');
			values.push(updates.description);
		}
		if (updates.color !== undefined) {
			fields.push('color = ?');
			values.push(updates.color);
		}
		if (updates.isDefault !== undefined) {
			fields.push('is_default = ?');
			values.push(updates.isDefault ? 1 : 0);
		}
		if (updates.position !== undefined) {
			fields.push('position = ?');
			values.push(updates.position);
		}

		if (fields.length === 0) return;

		fields.push('updated_at = unixepoch()');
		values.push(roleId);

		await this.db
			.prepare(`UPDATE roles SET ${fields.join(', ')} WHERE id = ?`)
			.bind(...values)
			.run();
	}

	async deleteRole(roleId: string): Promise<void> {
		await this.db.prepare('DELETE FROM roles WHERE id = ?').bind(roleId).run();
	}

	// Role permissions
	async getRolePermissions(roleId: string): Promise<Permission[]> {
		const result = await this.db
			.prepare(
				`SELECT p.* FROM permissions p
				JOIN role_permissions rp ON p.id = rp.permission_id
				WHERE rp.role_id = ?`
			)
			.bind(roleId)
			.all();
		return (result.results || []).map(this.mapPermission);
	}

	async setRolePermissions(roleId: string, permissionIds: string[]): Promise<void> {
		// Start transaction manually (D1 doesn't support BEGIN/COMMIT directly via prepared statements)
		// Delete existing
		await this.db
			.prepare('DELETE FROM role_permissions WHERE role_id = ?')
			.bind(roleId)
			.run();

		// Insert new
		for (const permissionId of permissionIds) {
			await this.db
				.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
				.bind(roleId, permissionId)
				.run();
		}
	}

	async addRolePermission(roleId: string, permissionId: string): Promise<void> {
		await this.db
			.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
			.bind(roleId, permissionId)
			.run();
	}

	async removeRolePermission(roleId: string, permissionId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?')
			.bind(roleId, permissionId)
			.run();
	}

	// User roles
	async getUserRoles(userId: string, roomId: string): Promise<Role[]> {
		const result = await this.db
			.prepare(
				`SELECT r.* FROM roles r
				JOIN user_roles ur ON r.id = ur.role_id
				WHERE ur.user_id = ? AND ur.room_id = ?
				ORDER BY r.position DESC`
			)
			.bind(userId, roomId)
			.all();
		return (result.results || []).map(this.mapRole);
	}

	async getUsersWithRole(roomId: string, roleId: string): Promise<string[]> {
		const result = await this.db
			.prepare('SELECT user_id FROM user_roles WHERE room_id = ? AND role_id = ?')
			.bind(roomId, roleId)
			.all();
		return (result.results || []).map((r: any) => r.user_id);
	}

	async assignRole(
		userId: string,
		roomId: string,
		roleId: string,
		assignedBy?: string
	): Promise<void> {
		await this.db
			.prepare(
				'INSERT OR IGNORE INTO user_roles (user_id, room_id, role_id, assigned_by) VALUES (?, ?, ?, ?)'
			)
			.bind(userId, roomId, roleId, assignedBy || null)
			.run();
	}

	async removeRole(userId: string, roomId: string, roleId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM user_roles WHERE user_id = ? AND room_id = ? AND role_id = ?')
			.bind(userId, roomId, roleId)
			.run();
	}

	async removeAllRoles(userId: string, roomId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM user_roles WHERE user_id = ? AND room_id = ?')
			.bind(userId, roomId)
			.run();
	}

	// Permission checks
	async hasPermission(
		userId: string,
		roomId: string,
		permission: string
	): Promise<boolean> {
		// Check if banned
		const ban = await this.getBan(roomId, userId);
		if (ban) {
			const now = Math.floor(Date.now() / 1000);
			if (!ban.expiresAt || ban.expiresAt > now) {
				return false; // Banned users have no permissions
			}
		}

		// Check if owner (owner has all permissions)
		const room = await this.db
			.prepare('SELECT owner_id FROM rooms WHERE id = ?')
			.bind(roomId)
			.first();
		if (room && room.owner_id === userId) {
			return true;
		}

		// Get all user's permissions
		const permissions = await this.getUserPermissions(userId, roomId);
		return permissions.includes(permission);
	}

	async getUserPermissions(userId: string, roomId: string): Promise<string[]> {
		const result = await this.db
			.prepare(
				`SELECT DISTINCT p.name FROM permissions p
				JOIN role_permissions rp ON p.id = rp.permission_id
				JOIN user_roles ur ON rp.role_id = ur.role_id
				WHERE ur.user_id = ? AND ur.room_id = ?`
			)
			.bind(userId, roomId)
			.all();

		return (result.results || []).map((r: any) => r.name);
	}

	// Bans
	async getBan(roomId: string, userId: string): Promise<RoomBan | null> {
		const result = await this.db
			.prepare('SELECT * FROM room_bans WHERE room_id = ? AND user_id = ?')
			.bind(roomId, userId)
			.first();
		return result ? this.mapBan(result) : null;
	}

	async getBansByRoom(roomId: string): Promise<RoomBan[]> {
		const result = await this.db
			.prepare('SELECT * FROM room_bans WHERE room_id = ?')
			.bind(roomId)
			.all();
		return (result.results || []).map(this.mapBan);
	}

	async createBan(ban: Omit<RoomBan, 'id' | 'createdAt'>): Promise<RoomBan> {
		const id = crypto.randomUUID();
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO room_bans (id, room_id, user_id, banned_by, reason, expires_at)
				VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(
				id,
				ban.roomId,
				ban.userId,
				ban.bannedBy,
				ban.reason || null,
				ban.expiresAt || null
			)
			.run();

		return this.getBan(ban.roomId, ban.userId) as Promise<RoomBan>;
	}

	async removeBan(roomId: string, userId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM room_bans WHERE room_id = ? AND user_id = ?')
			.bind(roomId, userId)
			.run();
	}

	async cleanExpiredBans(): Promise<void> {
		await this.db
			.prepare(
				'DELETE FROM room_bans WHERE expires_at IS NOT NULL AND expires_at < unixepoch()'
			)
			.run();
	}

	// Mutes
	async getMute(roomId: string, userId: string): Promise<RoomMute | null> {
		const result = await this.db
			.prepare('SELECT * FROM room_mutes WHERE room_id = ? AND user_id = ?')
			.bind(roomId, userId)
			.first();
		return result ? this.mapMute(result) : null;
	}

	async getMutesByRoom(roomId: string): Promise<RoomMute[]> {
		const result = await this.db
			.prepare('SELECT * FROM room_mutes WHERE room_id = ?')
			.bind(roomId)
			.all();
		return (result.results || []).map(this.mapMute);
	}

	async createMute(mute: Omit<RoomMute, 'id' | 'createdAt'>): Promise<RoomMute> {
		const id = crypto.randomUUID();
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO room_mutes (id, room_id, user_id, muted_by, reason, expires_at)
				VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(
				id,
				mute.roomId,
				mute.userId,
				mute.mutedBy,
				mute.reason || null,
				mute.expiresAt || null
			)
			.run();

		return this.getMute(mute.roomId, mute.userId) as Promise<RoomMute>;
	}

	async removeMute(roomId: string, userId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM room_mutes WHERE room_id = ? AND user_id = ?')
			.bind(roomId, userId)
			.run();
	}

	async cleanExpiredMutes(): Promise<void> {
		await this.db
			.prepare(
				'DELETE FROM room_mutes WHERE expires_at IS NOT NULL AND expires_at < unixepoch()'
			)
			.run();
	}

	// Invites
	async getInvite(code: string): Promise<RoomInvite | null> {
		const result = await this.db
			.prepare('SELECT * FROM room_invites WHERE code = ?')
			.bind(code)
			.first();
		return result ? this.mapInvite(result) : null;
	}

	async getInvitesByRoom(roomId: string): Promise<RoomInvite[]> {
		const result = await this.db
			.prepare('SELECT * FROM room_invites WHERE room_id = ?')
			.bind(roomId)
			.all();
		return (result.results || []).map(this.mapInvite);
	}

	async createInvite(
		invite: Omit<RoomInvite, 'id' | 'createdAt'>
	): Promise<RoomInvite> {
		const id = crypto.randomUUID();
		await this.db
			.prepare(
				`INSERT INTO room_invites (id, room_id, invited_user_id, invited_by, code, uses, max_uses, expires_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				id,
				invite.roomId,
				invite.invitedUserId || null,
				invite.invitedBy,
				invite.code || null,
				invite.uses,
				invite.maxUses || null,
				invite.expiresAt || null
			)
			.run();

		return this.getInvite(invite.code!) as Promise<RoomInvite>;
	}

	async useInvite(code: string): Promise<void> {
		await this.db
			.prepare('UPDATE room_invites SET uses = uses + 1 WHERE code = ?')
			.bind(code)
			.run();
	}

	async deleteInvite(inviteId: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM room_invites WHERE id = ?')
			.bind(inviteId)
			.run();
	}

	async cleanExpiredInvites(): Promise<void> {
		await this.db
			.prepare(
				`DELETE FROM room_invites
				WHERE (expires_at IS NOT NULL AND expires_at < unixepoch())
				OR (max_uses IS NOT NULL AND uses >= max_uses)`
			)
			.run();
	}

	// Room setup
	async initializeRoomRoles(roomId: string, ownerId: string): Promise<void> {
		// Get all permissions
		const allPermissions = await this.getAllPermissions();
		const permissionMap = new Map(allPermissions.map((p) => [p.name, p.id]));

		// Create default roles
		for (const [key, config] of Object.entries(DEFAULT_ROLES)) {
			const role = await this.createRole({
				roomId,
				name: config.name,
				description: config.description,
				color: config.color,
				isDefault: config.isDefault,
				isSystem: config.isSystem,
				position: config.position
			});

			// Add permissions
			if (config.permissions === '*') {
				// Owner gets all permissions
				await this.setRolePermissions(
					role.id,
					allPermissions.map((p) => p.id)
				);
			} else {
				const permissionIds = config.permissions
					.map((name) => permissionMap.get(name))
					.filter((id): id is string => id !== undefined);
				await this.setRolePermissions(role.id, permissionIds);
			}

			// Assign owner role to creator
			if (key === 'OWNER') {
				await this.assignRole(ownerId, roomId, role.id);
			}
		}
	}

	// Mappers
	private mapPermission(row: any): Permission {
		return {
			id: row.id,
			name: row.name,
			description: row.description,
			category: row.category,
			createdAt: row.created_at
		};
	}

	private mapRole(row: any): Role {
		return {
			id: row.id,
			roomId: row.room_id,
			name: row.name,
			description: row.description,
			color: row.color,
			isDefault: Boolean(row.is_default),
			isSystem: Boolean(row.is_system),
			position: row.position,
			createdAt: row.created_at,
			updatedAt: row.updated_at
		};
	}

	private mapBan(row: any): RoomBan {
		return {
			id: row.id,
			roomId: row.room_id,
			userId: row.user_id,
			bannedBy: row.banned_by,
			reason: row.reason,
			expiresAt: row.expires_at,
			createdAt: row.created_at
		};
	}

	private mapMute(row: any): RoomMute {
		return {
			id: row.id,
			roomId: row.room_id,
			userId: row.user_id,
			mutedBy: row.muted_by,
			reason: row.reason,
			expiresAt: row.expires_at,
			createdAt: row.created_at
		};
	}

	private mapInvite(row: any): RoomInvite {
		return {
			id: row.id,
			roomId: row.room_id,
			invitedUserId: row.invited_user_id,
			invitedBy: row.invited_by,
			code: row.code,
			uses: row.uses,
			maxUses: row.max_uses,
			expiresAt: row.expires_at,
			createdAt: row.created_at
		};
	}
}
