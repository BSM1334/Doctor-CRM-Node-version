const express = require('express');
const router = express.Router();
const { ensureAuthenticated } = require('../utils/auth');
const salesTeamMappingModel = require('../models/salesTeamMapping');
const customerModel = require('../models/customer');

// Sales dashboard - accessible to any authenticated sales rep
router.get('/sales-dashboard', ensureAuthenticated, async (req, res) => {
    const userId = req.user && req.user.id;
    const customers = await customerModel.findBySalesRep(userId);

    const now = Date.now();
    const fourteenDays = 14 * 24 * 60 * 60 * 1000;
    const contractsSigned = customers.filter((c) => c.current_stage === 'contract_signed').length;
    const inProgress = customers.length - contractsSigned;
    const dangerCustomers = customers.filter((c) => {
        if (!c.stage_start_date || c.current_stage === 'contract_signed') return false;
        return now > new Date(c.stage_start_date).getTime() + fourteenDays;
    });
    const thisMonth = new Date();
    const monthlyAcquisitions = customers.filter((c) => {
        if (!c.created_at) return false;
        const d = new Date(c.created_at);
        return d.getMonth() === thisMonth.getMonth() && d.getFullYear() === thisMonth.getFullYear();
    }).length;

    // Find team leader for this sales rep
    const mapping = await salesTeamMappingModel.findTeamLeaderForSales(userId);
    let teamLeader = null;
    if (mapping) {
        teamLeader = { username: mapping.leader_first_name || mapping.leader_username || mapping.leader_id };
    }

    res.render('sales_dashboard', {
        title: 'Sales Dashboard',
        totalCustomers: customers.length,
        contractsSigned,
        inProgress,
        dangerZone: dangerCustomers.length,
        dangerCustomers,
        monthlyAcquisitions,
        customers,
        user: req.user,
        teamLeader,
        showBackButton: false,
    });
});

// Team leader dashboard - accessible to authenticated users (team leader check done in view-level if needed)
router.get('/team-leader-dashboard', ensureAuthenticated, async (req, res) => {
    const teamLeaderId = req.user && req.user.id;
    const salesMembers = await salesTeamMappingModel.findSalesByLeaderId(teamLeaderId);
    const salesRepIds = salesMembers.map((member) => member.sales_id);
    const customerCounts = await customerModel.countBySalesRepIds(salesRepIds);
    const countBySalesRepId = customerCounts.reduce((map, item) => {
        map[item.sales_rep_id] = item.count;
        return map;
    }, {});
    const salesReps = salesMembers.map((mapping) => ({
        id: mapping.sales_id,
        sales_id: mapping.sales_id,
        username: mapping.sales_username,
        first_name: mapping.sales_first_name,
        last_name: mapping.sales_last_name,
        phone: mapping.sales_phone,
        customers_count: countBySalesRepId[mapping.sales_id] || 0,
    }));

    res.render('team_leader_dashboard', {
        title: 'Team Leader Dashboard',
        teamNumber: req.user && req.user.user_role ? req.user.user_role.team_number : null,
        teamSize: salesReps.length,
        totalTeamCustomers: customerCounts.reduce((total, item) => total + item.count, 0),
        totalTeamContracts: 0,
        salesReps,
        ownCustomers: await customerModel.findBySalesRep(teamLeaderId),
        user: req.user,
        showBackButton: false,
    });
});

module.exports = router;
