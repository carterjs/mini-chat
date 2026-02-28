import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// Get a specific role
export const GET: RequestHandler = async ({ params, locals }) => {
	const { roleId } = params;

	const role = await locals.permissions.getRoleWithPermissions(roleId);
	if (!role) {
		throw error(404, 'Role not found');
	}

	return json({ role });
};

// Update a role
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const userId = locals.userId;
	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const { room, roleId } = params;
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

	// Get existing role
	const existingRole = await locals.permissions.getRole(roleId);
	if (!existingRole || existingRole.roomId !== roomData.id) {
		throw error(404, 'Role not found');
	}

	// Can't edit system roles
	if (existingRole.isSystem) {
		throw error(403, 'Cannot edit system roles');
	}

	const body = await request.json();
	const { name, description, color, permissions: permissionNames, position } = body;

	// Update role metadata
	const updates: any = {};
	if (name !== undefined) updates.name = name;
	if (description !== undefined) updates.description = description;
	if (color !== undefined) updates.color = color;
	if (position !== undefined) updates.position = position;

	if (Object.keys(updates).length > 0) {
		await locals.permissions.updateRole(roleId, updates);
	}

	// Update permissions if provided
	if (permissionNames) {
		const allPermissions = await locals.permissions.getAllPermissions();
		const permissionMap = new Map(allPermissions.map((p) => [p.name, p.id]));
		const permissionIds = permissionNames
			.map((name: string) => permissionMap.get(name))
			.filter((id: string | undefined): id is string => id !== undefined);

		await locals.permissions.setRolePermissions(roleId, permissionIds);
	}

	// Get updated role
	const role = await locals.permissions.getRoleWithPermissions(roleId);

	return json({ role });
};

// Delete a role
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const userId = locals.userId;
	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const { room, roleId } = params;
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

	// Get existing role
	const existingRole = await locals.permissions.getRole(roleId);
	if (!existingRole || existingRole.roomId !== roomData.id) {
		throw error(404, 'Role not found');
	}

	// Can't delete system roles
	if (existingRole.isSystem) {
		throw error(403, 'Cannot delete system roles');
	}

	await locals.permissions.deleteRole(roleId);

	return json({ success: true });
};
