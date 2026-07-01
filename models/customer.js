const { query } = require('./index');

function addComputedFields(customer) {
    if (!customer) return null;
    if (customer.stage_start_date) {
        const start = new Date(customer.stage_start_date);
        const diffTime = Math.max(0, Date.now() - start.getTime());
        customer.days_in_stage = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    } else {
        customer.days_in_stage = 0;
    }
    const fourteenDays = 14 * 24 * 60 * 60 * 1000;
    customer.is_danger = customer.current_stage !== 'contract_signed' &&
        customer.stage_start_date &&
        (Date.now() - new Date(customer.stage_start_date).getTime() > fourteenDays);
    return customer;
}

async function findBySalesRep(sales_rep_id) {
    const rows = await query('SELECT * FROM webapp_customer WHERE sales_rep_id = ? ORDER BY created_at DESC', [sales_rep_id]);
    return rows.map(addComputedFields);
}

async function findAll() {
    const rows = await query(`
        SELECT
            c.*,
            sales.username AS sales_rep_username,
            sales.first_name AS sales_rep_first_name,
            sales.last_name AS sales_rep_last_name
        FROM webapp_customer c
        LEFT JOIN auth_user sales ON c.sales_rep_id = sales.id
        ORDER BY c.created_at DESC
    `);
    return rows.map(addComputedFields);
}

async function countBySalesRepIds(salesRepIds) {
    if (!Array.isArray(salesRepIds) || salesRepIds.length === 0) {
        return [];
    }
    const placeholders = salesRepIds.map(() => '?').join(',');
    return query(
        `SELECT sales_rep_id, COUNT(*) AS count FROM webapp_customer WHERE sales_rep_id IN (${placeholders}) GROUP BY sales_rep_id`,
        salesRepIds
    );
}

async function findById(id) {
    const rows = await query(`
        SELECT
            c.*,
            sales.username AS sales_rep_username,
            sales.first_name AS sales_rep_first_name,
            sales.last_name AS sales_rep_last_name
        FROM webapp_customer c
        LEFT JOIN auth_user sales ON c.sales_rep_id = sales.id
        WHERE c.id = ?
    `, [id]);
    return rows[0] ? addComputedFields(rows[0]) : null;
}

async function createCustomer(data) {
    const stageStartDate = data.stage_start_date || new Date();
    const result = await query(
        'INSERT INTO webapp_customer (first_name, last_name, phone, request, customer_type, current_stage, stage_start_date, created_at, updated_at, sales_rep_id) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), ?)',
        [data.first_name, data.last_name, data.phone, data.request || '', data.customer_type, data.current_stage, stageStartDate, data.sales_rep_id]
    );
    return { id: result.insertId, ...data };
}

async function updateCustomer(id, data) {
    await query(
        'UPDATE webapp_customer SET first_name = ?, last_name = ?, phone = ?, request = ?, customer_type = ?, current_stage = ?, stage_start_date = ?, sales_rep_id = ?, updated_at = NOW() WHERE id = ?',
        [data.first_name, data.last_name, data.phone, data.request || '', data.customer_type, data.current_stage, data.stage_start_date, data.sales_rep_id, id]
    );
}

async function updateCustomerStage(id, current_stage) {
    await query(
        'UPDATE webapp_customer SET current_stage = ?, stage_start_date = NOW(), updated_at = NOW() WHERE id = ?',
        [current_stage, id]
    );
}

async function reassignSalesRep(oldSalesRepId, newSalesRepId) {
    await query('UPDATE webapp_customer SET sales_rep_id = ? WHERE sales_rep_id = ?', [newSalesRepId, oldSalesRepId]);
}

async function deleteCustomer(id) {
    await query('DELETE FROM webapp_customer WHERE id = ?', [id]);
}

async function countAll() {
    const rows = await query('SELECT COUNT(*) AS count FROM webapp_customer');
    return rows[0]?.count || 0;
}

async function countByStage(stage) {
    const rows = await query('SELECT COUNT(*) AS count FROM webapp_customer WHERE current_stage = ?', [stage]);
    return rows[0]?.count || 0;
}

async function search(queryValue) {
    const rows = await query(
        'SELECT * FROM webapp_customer WHERE first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? ORDER BY created_at DESC',
        [`%${queryValue}%`, `%${queryValue}%`, `%${queryValue}%`]
    );
    return rows.map(addComputedFields);
}

module.exports = {
    findBySalesRep,
    findAll,
    findById,
    createCustomer,
    updateCustomer,
    updateCustomerStage,
    reassignSalesRep,
    deleteCustomer,
    countAll,
    countByStage,
    countBySalesRepIds,
    search,
};
