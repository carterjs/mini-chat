import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// List all roles in a room
export const GET: RequestHandler = async ({ params, locals }) => {
	const { room } = params;

	// Get room
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	// Get roles with permissions
	const roles = await locals.permissions.getRolesByRoom(roomData.id);

	// Get permissions for each role
	const rolesWithPermissions = await Promise.all(
		roles.map(async (role) => ({
			...role,
			permissions: await locals.permissions.getRolePermissions(role.id)
		}))
	);

	return json({ roles: rolesWithPermissions });
};

// Create a new role
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const userId = locals.userId;
	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const { room } = params;
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	// Check permission
	const canManage = await locals.permissions.hasPermission(
		userId,
		roomData.id,
		'settings.manage_roles'
	);
	if (!canManage) {
		throw error(403, 'You do not have permission to manage roles');
	}

	const body = await request.json();
	const { name, description, color, permissions: permissionNames, position } = body;

	if (!name || !permissionNames) {
		throw error(400, 'Missing required fields: name, permissions');
	}

	// Create role
	const role = await locals.permissions.createRole({
		roomId: roomData.id,
		name,
		description,
		color: color || '#888888',
		isDefault: false,
		isSystem: false,
		position: position || 500
	});

	// Get permission IDs from names
	const allPermissions = await locals.permissions.getAllPermissions();
	const permissionMap = new Map(allPermissions.map((p) => [p.name, p.id]));
	const permissionIds = permissionNames
		.map((name: string) => permissionMap.get(name))
		.filter((id: string | undefined): id is string => id !== undefined);

	// Set role permissions
	await locals.permissions.setRolePermissions(role.id, permissionIds);

	// Get role with permissions
	const roleWithPerms = await locals.permissions.getRoleWithPermissions(role.id);

	return json({ role: roleWithPerms }, { status: 201 });
};
