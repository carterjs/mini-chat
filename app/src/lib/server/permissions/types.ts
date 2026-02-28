/**
 * Permissions and Roles types
 */

export interface Permission {
	id: string;
	name: string;
	description: string;
	category: 'room' | 'members' | 'messages' | 'settings';
	createdAt: number;
}

export interface Role {
	id: string;
	roomId: string;
	name: string;
	description?: string;
	color?: string;
	isDefault: boolean;
	isSystem: boolean;
	position: number;
	createdAt: number;
	updatedAt: number;
}

export interface RoleWithPermissions extends Role {
	permissions: Permission[];
}

export interface UserRole {
	userId: string;
	roomId: string;
	roleId: string;
	assignedBy?: string;
	assignedAt: number;
}

export interface RoomBan {
	id: string;
	roomId: string;
	userId: string;
	bannedBy: string;
	reason?: string;
	expiresAt?: number;
	createdAt: number;
}

export interface RoomMute {
	id: string;
	roomId: string;
	userId: string;
	mutedBy: string;
	reason?: string;
	expiresAt?: number;
	createdAt: number;
}

export interface RoomInvite {
	id: string;
	roomId: string;
	invitedUserId?: string;
	invitedBy: string;
	code?: string;
	uses: number;
	maxUses?: number;
	expiresAt?: number;
	createdAt: number;
}

export interface PermissionsAdapter {
	// Permissions
	getAllPermissions(): Promise<Permission[]>;
	getPermissionsByCategory(category: string): Promise<Permission[]>;

	// Roles
	getRole(roleId: string): Promise<Role | null>;
	getRolesByRoom(roomId: string): Promise<Role[]>;
	getRoleWithPermissions(roleId: string): Promise<RoleWithPermissions | null>;
	createRole(role: Omit<Role, 'id' | 'createdAt' | 'updatedAt'>): Promise<Role>;
	updateRole(roleId: string, updates: Partial<Role>): Promise<void>;
	deleteRole(roleId: string): Promise<void>;

	// Role permissions
	getRolePermissions(roleId: string): Promise<Permission[]>;
	setRolePermissions(roleId: string, permissionIds: string[]): Promise<void>;
	addRolePermission(roleId: string, permissionId: string): Promise<void>;
	removeRolePermission(roleId: string, permissionId: string): Promise<void>;

	// User roles
	getUserRoles(userId: string, roomId: string): Promise<Role[]>;
	getUsersWithRole(roomId: string, roleId: string): Promise<string[]>;
	assignRole(
		userId: string,
		roomId: string,
		roleId: string,
		assignedBy?: string
	): Promise<void>;
	removeRole(userId: string, roomId: string, roleId: string): Promise<void>;
	removeAllRoles(userId: string, roomId: string): Promise<void>;

	// Permission checks
	hasPermission(
		userId: string,
		roomId: string,
		permission: string
	): Promise<boolean>;
	getUserPermissions(userId: string, roomId: string): Promise<string[]>;

	// Bans
	getBan(roomId: string, userId: string): Promise<RoomBan | null>;
	getBansByRoom(roomId: string): Promise<RoomBan[]>;
	createBan(ban: Omit<RoomBan, 'id' | 'createdAt'>): Promise<RoomBan>;
	removeBan(roomId: string, userId: string): Promise<void>;
	cleanExpiredBans(): Promise<void>;

	// Mutes
	getMute(roomId: string, userId: string): Promise<RoomMute | null>;
	getMutesByRoom(roomId: string): Promise<RoomMute[]>;
	createMute(mute: Omit<RoomMute, 'id' | 'createdAt'>): Promise<RoomMute>;
	removeMute(roomId: string, userId: string): Promise<void>;
	cleanExpiredMutes(): Promise<void>;

	// Invites
	getInvite(code: string): Promise<RoomInvite | null>;
	getInvitesByRoom(roomId: string): Promise<RoomInvite[]>;
	createInvite(invite: Omit<RoomInvite, 'id' | 'createdAt'>): Promise<RoomInvite>;
	useInvite(code: string): Promise<void>;
	deleteInvite(inviteId: string): Promise<void>;
	cleanExpiredInvites(): Promise<void>;

	// Room setup
	initializeRoomRoles(roomId: string, ownerId: string): Promise<void>;
}

// Default role configurations
export const DEFAULT_ROLES = {
	OWNER: {
		name: 'Owner',
		description: 'Room owner with full control',
		color: '#FFD700',
		isSystem: true,
		isDefault: false,
		position: 1000,
		permissions: '*' // All permissions
	},
	MODERATOR: {
		name: 'Moderator',
		description: 'Trusted member with moderation powers',
		color: '#3B3BBB',
		isSystem: false,
		isDefault: false,
		position: 900,
		permissions: [
			'members.invite',
			'members.kick',
			'members.ban',
			'members.mute',
			'members.assign_roles',
			'members.view_list',
			'messages.send',
			'messages.edit_own',
			'messages.delete_own',
			'messages.edit_any',
			'messages.delete_any',
			'messages.pin',
			'messages.search',
			'settings.edit_topic',
			'settings.edit_description'
		]
	},
	MEMBER: {
		name: 'Member',
		description: 'Regular room member',
		color: '#888888',
		isSystem: false,
		isDefault: true,
		position: 100,
		permissions: [
			'messages.send',
			'messages.edit_own',
			'messages.delete_own',
			'members.view_list',
			'messages.search'
		]
	},
	EVERYONE: {
		name: 'Everyone',
		description: 'Base permissions for all users',
		color: '#CCCCCC',
		isSystem: true,
		isDefault: false,
		position: 0,
		permissions: ['members.view_list', 'messages.search']
	}
} as const;
