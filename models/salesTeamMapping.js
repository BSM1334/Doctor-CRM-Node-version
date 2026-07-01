const { query } = require('./index');

async function findTeamLeaderForSales(sales_id) {
    const rows = await query(`
        SELECT
            st.*,
            leader.id AS leader_id,
            leader.username AS leader_username,
            leader.first_name AS leader_first_name,
            leader.last_name AS leader_last_name,
            leader.is_active AS leader_is_active
        FROM webapp_salesteammapping st
        LEFT JOIN auth_user leader ON st.team_leader_id = leader.id
        WHERE st.sales_id = ?
    `, [sales_id]);
    return rows[0] || null;
}

async function findSalesByLeaderId(leader_id) {
    return query(`
        SELECT
            st.*,
            sales.id AS sales_id,
            sales.username AS sales_username,
            sales.first_name AS sales_first_name,
            sales.last_name AS sales_last_name,
            sales.is_active AS sales_is_active,
            ur.phone AS sales_phone
        FROM webapp_salesteammapping st
        LEFT JOIN auth_user sales ON st.sales_id = sales.id
        LEFT JOIN webapp_userrole ur ON sales.id = ur.user_id
        WHERE st.team_leader_id = ?
    `, [leader_id]);
}

async function findAllSalesToLeaderMappings() {
    return query(`
        SELECT
            st.*,
            sales.username AS sales_username,
            sales.first_name AS sales_first_name,
            sales.last_name AS sales_last_name,
            leader.username AS leader_username,
            leader.first_name AS leader_first_name,
            leader.last_name AS leader_last_name
        FROM webapp_salesteammapping st
        LEFT JOIN auth_user sales ON st.sales_id = sales.id
        LEFT JOIN auth_user leader ON st.team_leader_id = leader.id
    `);
}

async function assignSalesToLeader(sales_id, leader_id) {
    const existing = await findTeamLeaderForSales(sales_id);
    if (existing) {
        return query('UPDATE webapp_salesteammapping SET team_leader_id = ?, assigned_date = NOW() WHERE sales_id = ?', [leader_id, sales_id]);
    }
    return query('INSERT INTO webapp_salesteammapping (sales_id, team_leader_id, assigned_date) VALUES (?, ?, NOW())', [sales_id, leader_id]);
}

async function unassignSalesFromLeader(team_leader_id) {
    return query('UPDATE webapp_salesteammapping SET team_leader_id = NULL WHERE team_leader_id = ?', [team_leader_id]);
}

async function deleteSalesMappingBySalesId(sales_id) {
    return query('DELETE FROM webapp_salesteammapping WHERE sales_id = ?', [sales_id]);
}

module.exports = {
    findTeamLeaderForSales,
    findSalesByLeaderId,
    findAllSalesToLeaderMappings,
    assignSalesToLeader,
    unassignSalesFromLeader,
    deleteSalesMappingBySalesId,
};
