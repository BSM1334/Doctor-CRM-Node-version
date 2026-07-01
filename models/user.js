const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { query } = require('./index');

function verifyDjangoPassword(password, encoded) {
    if (!encoded || typeof encoded !== 'string') {
        return false;
    }

    const parts = encoded.split('$');
    if (parts.length !== 4 || !parts[0].startsWith('pbkdf2_')) {
        return false;
    }

    const algorithm = parts[0].replace('pbkdf2_', '');
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const expectedHash = parts[3];

    if (!Number.isInteger(iterations) || iterations <= 0 || !salt || !expectedHash) {
        return false;
    }

    const digest = algorithm === 'sha1' ? 'sha1' : 'sha256';
    const keyLength = digest === 'sha1' ? 20 : 32;
    const derived = crypto.pbkdf2Sync(password, salt, iterations, keyLength, digest).toString('base64');
    return derived === expectedHash;
}

async function findByUsername(username) {
    const rows = await query('SELECT * FROM auth_user WHERE username = ?', [username]);
    return rows[0] || null;
}

async function findById(id) {
    const rows = await query('SELECT * FROM auth_user WHERE id = ?', [id]);
    return rows[0] || null;
}

async function createUser({ username, password, first_name = '', last_name = '', email = '', is_superuser = 0, is_staff = 0, is_active = 1 }) {
    const hashed = await bcrypt.hash(password, 10);
    const result = await query(
        'INSERT INTO auth_user (password, last_login, is_superuser, username, first_name, last_name, email, is_staff, is_active, date_joined) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, NOW())',
        [hashed, is_superuser, username, first_name, last_name, email, is_staff, is_active]
    );
    return { id: result.insertId, username, first_name, last_name, email, is_superuser, is_staff, is_active };
}

async function validatePassword(user, password) {
    if (!user || !user.password) {
        return false;
    }

    if (user.password.startsWith('$2')) {
        return bcrypt.compare(password, user.password);
    }

    return verifyDjangoPassword(password, user.password);
}

async function updateUser(id, data) {
    await query(
        'UPDATE auth_user SET username = ?, first_name = ?, last_name = ?, email = ? WHERE id = ?',
        [data.username, data.first_name || '', data.last_name || '', data.email || '', id]
    );
}

async function setPassword(id, password) {
    const hashed = await bcrypt.hash(password, 10);
    await query('UPDATE auth_user SET password = ? WHERE id = ?', [hashed, id]);
}

async function deleteUser(id) {
    await query('DELETE FROM auth_user WHERE id = ?', [id]);
}

module.exports = {
    findByUsername,
    findById,
    createUser,
    validatePassword,
    updateUser,
    setPassword,
    deleteUser,
};
