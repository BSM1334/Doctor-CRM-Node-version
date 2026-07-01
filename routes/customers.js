const express = require('express');
const { ensureAuthenticated } = require('../utils/auth');
const router = express.Router();
const customerModel = require('../models/customer');
const salesTeamMappingModel = require('../models/salesTeamMapping');
const permissionGrantModel = require('../models/permissionGrant');
const userRoleModel = require('../models/userRole');

function hasPermission(user, permission) {
    return user.permissions?.includes(permission) || false;
}

async function isSalesRepForCustomer(user, customer) {
    return customer.sales_rep_id === user.id;
}

async function isTeamLeaderOfCustomer(user, customer) {
    if (!user.user_role || user.user_role.role !== 'team_leader') {
        return false;
    }
    const mapping = await salesTeamMappingModel.findTeamLeaderForSales(customer.sales_rep_id);
    return mapping && mapping.team_leader_id === user.id;
}

async function canAccessCustomer(user, customer) {
    if (!user || !customer) return false;
    if (user.user_role?.role === 'owner') return true;
    if (await isSalesRepForCustomer(user, customer)) return true;
    if (await isTeamLeaderOfCustomer(user, customer)) return true;
    return false;
}

async function canEditCustomer(user, customer) {
    if (user.user_role?.role === 'owner') return true;
    if (await isSalesRepForCustomer(user, customer)) return true;
    if (await isTeamLeaderOfCustomer(user, customer)) return true;
    return hasPermission(user, 'edit');
}

async function canDeleteCustomer(user, customer) {
    if (user.user_role?.role === 'owner') return true;
    if (await isSalesRepForCustomer(user, customer)) return true;
    if (await isTeamLeaderOfCustomer(user, customer)) return true;
    return hasPermission(user, 'delete');
}

router.get('/', ensureAuthenticated, async (req, res) => {
    const stage = req.query.stage;
    const filter = req.query.filter;

    if (req.user.user_role?.role === 'owner') {
        let dest = '/owner/customers-list';
        if (stage) dest += `?stage=${stage}`;
        else if (filter) dest += `?filter=${filter}`;
        return res.redirect(dest);
    }

    let customers = await customerModel.findBySalesRep(req.user.id);

    let title = req.__('Customers');

    if (stage) {
        customers = customers.filter(c => c.current_stage === stage);
        if (stage === 'phone_call') {
            title = req.__('Phone Call Customers');
        } else if (stage === 'personal_interview') {
            title = req.__('Personal Interview Customers');
        } else if (stage === 'location_visit') {
            title = req.__('Location Visit Customers');
        } else if (stage === 'contract_signed') {
            title = req.__('Contracts Signed');
        }
    } else if (filter) {
        if (filter === 'danger_zone') {
            customers = customers.filter(c => c.is_danger);
            title = req.__('Danger Zone Customers');
        } else if (filter === 'in_progress') {
            customers = customers.filter(c => c.current_stage !== 'contract_signed');
            title = req.__('In Progress Customers');
        }
    }

    res.render('customers_list', {
        customers,
        title,
        showBackButton: true
    });
});

router.get('/create', ensureAuthenticated, async (req, res) => {
    const role = req.user.user_role?.role;
    let salesReps = [];

    if (role === 'team_leader') {
        const teamMembers = await salesTeamMappingModel.findSalesByLeaderId(req.user.id);
        salesReps = [
            {
                user_id: req.user.id,
                first_name: req.user.first_name || req.user.username,
                username: req.user.username,
                phone: req.user.phone || '',
                role: 'team_leader',
            },
            ...teamMembers
                .filter((member) => member.sales_id && member.sales_id !== req.user.id)
                .map((member) => ({
                    user_id: member.sales_id,
                    first_name: member.sales_first_name || member.sales_username,
                    username: member.sales_username,
                    phone: member.sales_phone || '',
                    role: 'sales',
                })),
        ];
    }

    const backDestination = role === 'team_leader' ? '/team-leader-dashboard' : role === 'sales' ? '/sales-dashboard' : '/customers';

    res.render('create_customer', {
        salesReps,
        isTeamLeader: role === 'team_leader',
        backDestination,
    });
});

router.post('/create', ensureAuthenticated, async (req, res) => {
    const daysInStage = req.body.days_in_stage ? parseInt(req.body.days_in_stage, 10) : 0;
    const stageStartDate = new Date(Date.now() - daysInStage * 24 * 60 * 60 * 1000);
    const role = req.user.user_role?.role;
    const salesRepId = role === 'team_leader' ? Number(req.body.sales_rep_id || req.user.id) : req.user.id;

    const customerData = {
        first_name: req.body.first_name,
        last_name: req.body.last_name,
        phone: req.body.phone,
        request: req.body.request,
        customer_type: 'standard',
        current_stage: req.body.current_stage,
        stage_start_date: stageStartDate,
        sales_rep_id: salesRepId,
    };
    await customerModel.createCustomer(customerData);
    req.flash('success_msg', req.__ ? req.__('Customer added successfully.') : 'Customer added successfully.');
    if (role === 'owner') return res.redirect('/owner/customers-list');
    if (role === 'team_leader') return res.redirect('/team-leader-dashboard');
    return res.redirect('/sales-dashboard');
});

router.get('/:id', ensureAuthenticated, async (req, res) => {
    const customer = await customerModel.findById(req.params.id);
    if (!customer || !(await canAccessCustomer(req.user, customer))) {
        req.flash('error_msg', req.__ ? req.__('Customer not found or access denied.') : 'Customer not found or access denied.');
        return res.redirect('/customers');
    }

    const userPermissions = req.user.permissions || [];
    const role = req.user.user_role?.role;
    const isOwner = role === 'owner';
    const canEditCustomerDetails = isOwner || userPermissions.includes('edit');
    const canDeleteCustomerDetails = isOwner || userPermissions.includes('delete');
    const backDestination = role === 'team_leader' ? '/team-leader-dashboard' : role === 'sales' ? '/sales-dashboard' : '/customers';

    res.render('view_customer', {
        customer,
        canEditCustomerDetails,
        canDeleteCustomerDetails,
        backDestination,
    });
});

router.get('/:id/update', ensureAuthenticated, async (req, res) => {
    const customer = await customerModel.findById(req.params.id);
    if (!customer || !(await canEditCustomer(req.user, customer))) {
        req.flash('error_msg', 'Customer not found or access denied.');
        return res.redirect('/customers');
    }

    const salesReps = await userRoleModel.findApprovedByRole('sales');
    const teamLeaders = await userRoleModel.findApprovedByRole('team_leader');

    res.render('update_customer', {
        customer,
        salesReps: [...salesReps, ...teamLeaders],
    });
});

router.post('/:id/update', ensureAuthenticated, async (req, res) => {
    const customer = await customerModel.findById(req.params.id);
    if (!customer || !(await canEditCustomer(req.user, customer))) {
        req.flash('error_msg', req.__ ? req.__('Customer not found or access denied.') : 'Customer not found or access denied.');
        return res.redirect('/customers');
    }

    const salesRepId = req.body.sales_rep_id ? Number(req.body.sales_rep_id) : null;
    const finalSalesRepId = req.body.customer_type === 'special' ? req.user.id : salesRepId;

    const daysInStage = req.body.days_in_stage ? parseInt(req.body.days_in_stage, 10) : 0;
    const stageStartDate = new Date(Date.now() - daysInStage * 24 * 60 * 60 * 1000);

    await customerModel.updateCustomer(req.params.id, {
        first_name: req.body.first_name,
        last_name: req.body.last_name,
        phone: req.body.phone,
        request: req.body.request,
        customer_type: req.body.customer_type,
        current_stage: req.body.current_stage,
        stage_start_date: stageStartDate,
        sales_rep_id: finalSalesRepId,
    });
    req.flash('success_msg', req.__ ? req.__('Customer updated successfully.') : 'Customer updated successfully.');
    res.redirect(`/customers/${req.params.id}`);
});

router.post('/:id/delete', ensureAuthenticated, async (req, res) => {
    const customer = await customerModel.findById(req.params.id);
    if (!customer || !(await canDeleteCustomer(req.user, customer))) {
        req.flash('error_msg', req.__ ? req.__('Customer not found or access denied.') : 'Customer not found or access denied.');
        return res.redirect('/customers');
    }
    await customerModel.deleteCustomer(req.params.id);
    req.flash('success_msg', req.__ ? req.__('Customer deleted successfully.') : 'Customer deleted successfully.');

    const role = req.user.user_role?.role;
    if (role === 'owner') return res.redirect('/owner/customers-list');
    if (role === 'team_leader') return res.redirect('/team-leader-dashboard');
    return res.redirect('/sales-dashboard');
});

module.exports = router;
