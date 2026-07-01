const { query } = require('./index');

async function findPermissionsForUser(user_id) {
    return query('SELECT * FROM webapp_permissiongrant WHERE granted_to_id = ?', [user_id]);
}

async function grantPermission(user_id, permission) {
    const existing = await query('SELECT * FROM webapp_permissiongrant WHERE granted_to_id = ? AND permission = ?', [user_id, permission]);
    if (existing.length === 0) {
        return query('INSERT INTO webapp_permissiongrant (permission, granted_to_id) VALUES (?, ?)', [permission, user_id]);
    }
    return null;
}

async function deletePermissionsForUser(user_id) {
    return query('DELETE FROM webapp_permissiongrant WHERE granted_to_id = ?', [user_id]);
}

module.exports = {
    findPermissionsForUser,
    grantPermission,
    deletePermissionsForUser,
};