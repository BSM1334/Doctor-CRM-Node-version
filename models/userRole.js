const { query } = require('./index');

async function createUserRole({ user_id, phone, team_number, role, is_approved = 0 }) {
    const result = await query(
        'INSERT INTO webapp_userrole (user_id, phone, team_number, role, is_approved, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
        [user_id, phone, team_number, role, is_approved]
    );
    return { id: result.insertId, user_id, phone, team_number, role, is_approved };
}

async function findByUserId(user_id) {
    const rows = await query('SELECT * FROM webapp_userrole WHERE user_id = ?', [user_id]);
    return rows[0] || null;
}

async function findApprovedByRole(role) {
    return query(
        'SELECT ur.*, u.username, u.first_name, u.last_name FROM webapp_userrole ur JOIN auth_user u ON ur.user_id = u.id WHERE ur.is_approved = 1 AND ur.role = ?',
        [role]
    );
}

async function findPendingRoles() {
    return query('SELECT ur.*, u.username FROM webapp_userrole ur JOIN auth_user u ON ur.user_id = u.id WHERE ur.is_approved = 0');
}

async function approveUserRole(user_id) {
    return query('UPDATE webapp_userrole SET is_approved = 1 WHERE user_id = ?', [user_id]);
}

async function findApprovedUsers() {
    return query('SELECT ur.*, u.username, u.first_name, u.last_name FROM webapp_userrole ur JOIN auth_user u ON ur.user_id = u.id WHERE ur.is_approved = 1');
}

async function searchApprovedUsers(queryValue) {
    return query(
        'SELECT ur.*, u.username, u.first_name FROM webapp_userrole ur JOIN auth_user u ON ur.user_id = u.id WHERE ur.is_approved = 1 AND (u.username LIKE ? OR u.first_name LIKE ? OR ur.phone LIKE ?)',
        [`%${queryValue}%`, `%${queryValue}%`, `%${queryValue}%`]
    );
}

async function updateUserRole(user_id, data) {
    const fields = [];
    const values = [];

    if (data.phone !== undefined) {
        fields.push('phone = ?');
        values.push(data.phone);
    }
    if (data.team_number !== undefined) {
        fields.push('team_number = ?');
        values.push(data.team_number);
    }
    if (data.role !== undefined) {
        fields.push('role = ?');
        values.push(data.role);
    }

    if (!fields.length) {
        return null;
    }

    values.push(user_id);
    return query(`UPDATE webapp_userrole SET ${fields.join(', ')} WHERE user_id = ?`, values);
}

async function rejectUserRole(user_id) {
    return query('DELETE FROM webapp_userrole WHERE user_id = ?', [user_id]);
}

module.exports = {
    createUserRole,
    findByUserId,
    findApprovedByRole,
    findPendingRoles,
    approveUserRole,
    findApprovedUsers,
    searchApprovedUsers,
    updateUserRole,
    rejectUserRole,
};
