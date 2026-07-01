const express = require('express');
const { ensureAuthenticated, ensureOwner, ensureOwnerOrTeamLeader } = require('../utils/auth');
const router = express.Router();
const userModel = require('../models/user');
const userRoleModel = require('../models/userRole');
const customerModel = require('../models/customer');
const salesTeamMappingModel = require('../models/salesTeamMapping');
const permissionGrantModel = require('../models/permissionGrant');
const { query } = require('../models/index');

async function buildOwnerDashboardData() {
    const pendingApprovals = await userRoleModel.findPendingRoles();
    const approvedUsers = await userRoleModel.findApprovedUsers();
    const teamLeaders = approvedUsers.filter((item) => item.role === 'team_leader');
    const salesReps = approvedUsers.filter((item) => item.role === 'sales');
    const totalCustomers = await customerModel.countAll();
    const totalContracts = await customerModel.countByStage('contract_signed');

    const salesMappings = await salesTeamMappingModel.findAllSalesToLeaderMappings();
    const salesRepIds = salesReps.map((rep) => rep.user_id);
    const salesCustomerCounts = await customerModel.countBySalesRepIds(salesRepIds);
    const customerCountMap = new Map(salesCustomerCounts.map((row) => [row.sales_rep_id, row.count]));

    const leaderStats = teamLeaders.map((leader) => {
        const assignedSales = salesMappings.filter((mapping) => mapping.team_leader_id === leader.user_id);
        const salesList = assignedSales.map((mapping) => {
            const rep = salesReps.find((salesRep) => salesRep.user_id === mapping.sales_id);
            return {
                salesId: mapping.sales_id,
                name: mapping.sales_first_name || mapping.sales_username || (rep && rep.username) || 'Unknown',
                phone: (rep && rep.phone) || '',
                customerCount: customerCountMap.get(mapping.sales_id) || 0,
            };
        });
        return {
            leaderId: leader.user_id,
            name: leader.first_name || leader.username,
            phone: leader.phone,
            teamNumber: leader.team_number,
            salesCount: salesList.length,
            totalCustomers: salesList.reduce((total, item) => total + item.customerCount, 0),
            salesList,
        };
    });

    const salesStats = salesReps.map((rep) => {
        const mapping = salesMappings.find((item) => item.sales_id === rep.user_id);
        const leaderName = mapping ? (mapping.leader_first_name || mapping.leader_username || null) : null;
        return {
            salesId: rep.user_id,
            name: rep.first_name || rep.username,
            phone: rep.phone,
            leaderName,
            customerCount: customerCountMap.get(rep.user_id) || 0,
        };
    });

    return {
        pendingApprovals,
        approvedUsers,
        teamLeaders,
        salesReps,
        totalCustomers,
        totalContracts,
        leaderStats,
        salesStats,
    };
}

function isDangerZone(customer) {
    if (!customer || !customer.stage_start_date) {
        return false;
    }
    const stageStart = new Date(customer.stage_start_date);
    const deadline = new Date(stageStart.getTime() + 14 * 24 * 60 * 60 * 1000);
    return customer.current_stage !== 'contract_signed' && Date.now() > deadline.getTime();
}

async function getApprovedSalesReps() {
    const salesReps = await userRoleModel.findApprovedByRole('sales');
    const teamLeaders = await userRoleModel.findApprovedByRole('team_leader');
    return [...salesReps, ...teamLeaders];
}

async function getApprovedTeamLeaders() {
    return userRoleModel.findApprovedByRole('team_leader');
}

async function buildCustomerStats(customers) {
    const totalCustomers = customers.length;
    const contractsSigned = customers.filter((c) => c.current_stage === 'contract_signed').length;
    const inProgress = totalCustomers - contractsSigned;
    const dangerZone = customers.filter(isDangerZone).length;
    return { totalCustomers, contractsSigned, inProgress, dangerZone };
}

router.get('/', ensureOwner, async (req, res) => {
    const { pendingApprovals, teamLeaders, salesReps, totalCustomers, totalContracts } = await buildOwnerDashboardData();

    const query = (req.query.q || '').trim();
    let searchResultsUsers = [];
    let searchResultsCustomers = [];

    if (query) {
        searchResultsUsers = await userRoleModel.searchApprovedUsers(query);
        searchResultsCustomers = await customerModel.search(query);
    }

    res.render('owner_dashboard', {
        pendingApprovals,
        teamLeaders,
        salesReps,
        totalCustomers,
        totalContracts,
        query,
        searchResultsUsers,
        searchResultsCustomers,
        showBackButton: false,
    });
});

router.get('/team-leaders', ensureOwner, async (req, res) => {
    const { teamLeaders, leaderStats } = await buildOwnerDashboardData();
    res.render('owner_team_leaders', {
        title: 'Team Leaders',
        teamLeaders,
        leaderStats,
        showBackButton: false,
    });
});

router.get('/sales-reps', ensureOwner, async (req, res) => {
    const { salesReps, salesStats } = await buildOwnerDashboardData();
    res.render('owner_sales_reps', {
        title: 'Sales Representatives',
        salesReps,
        salesStats,
        showBackButton: false,
    });
});

router.get('/customers-list', ensureOwner, async (req, res) => {
    let customers = await customerModel.findAll();
    const stats = await buildCustomerStats(customers);

    let title = req.__('All Customers');
    let subtitle = req.__('Complete customer records');
    let theme_color = '#0d6efd';

    const stage = req.query.stage;
    const filter = req.query.filter;

    if (stage) {
        customers = customers.filter(c => c.current_stage === stage);
        if (stage === 'phone_call') {
            title = req.__('Phone Call Customers');
            subtitle = req.__('Customers at Phone Call stage');
            theme_color = '#ffc107';
        } else if (stage === 'personal_interview') {
            title = req.__('Personal Interview Customers');
            subtitle = req.__('Customers at Personal Interview stage');
            theme_color = '#17a2b8';
        } else if (stage === 'location_visit') {
            title = req.__('Location Visit Customers');
            subtitle = req.__('Customers at Location Visit stage');
            theme_color = '#3f51b5';
        } else if (stage === 'contract_signed') {
            title = req.__('Contracts Signed');
            subtitle = req.__('Customers who have signed contracts');
            theme_color = '#28a745';
        }
    } else if (filter) {
        if (filter === 'danger_zone') {
            customers = customers.filter(isDangerZone);
            title = req.__('Danger Zone Customers');
            subtitle = req.__('Customers past expected stage timeframe');
            theme_color = '#dc3545';
        } else if (filter === 'in_progress') {
            customers = customers.filter(c => c.current_stage !== 'contract_signed');
            title = req.__('In Progress Customers');
            subtitle = req.__('Customers still moving through the pipeline');
            theme_color = '#0dcaf0';
        }
    }

    res.render('filtered_customers_list', {
        title,
        subtitle,
        theme_color,
        customers,
        ...stats,
        showBackButton: (stage || filter) ? true : false,
    });
});

router.get('/danger-zone', ensureOwner, async (req, res) => {
    res.redirect('/owner/customers-list?filter=danger_zone');
});

router.get('/final-agreement', ensureOwner, async (req, res) => {
    res.redirect('/owner/customers-list?stage=contract_signed');
});

router.get('/in-progress', ensureOwner, async (req, res) => {
    res.redirect('/owner/customers-list?filter=in_progress');
});

router.get('/customers/admin-create', ensureOwner, async (req, res) => {
    const salesReps = await getApprovedSalesReps();
    res.render('admin_create_customer', {
        salesReps,
        ownerId: req.user.id,
        showBackButton: false,
    });
});

router.post('/customers/admin-create', ensureOwner, async (req, res) => {
    const { first_name, last_name, phone, request, customer_type, current_stage, sales_rep } = req.body;
    const sales_rep_id = customer_type === 'special' ? req.user.id : sales_rep;

    if (customer_type !== 'special' && !sales_rep) {
        req.flash('error_msg', req.__ ? req.__('Please choose a sales representative.') : 'Please choose a sales representative.');
        return res.redirect('/owner/customers/admin-create');
    }

    await customerModel.createCustomer({
        first_name,
        last_name,
        phone,
        request,
        customer_type,
        current_stage,
        sales_rep_id,
    });
    req.flash('success_msg', req.__ ? req.__('Customer added successfully.') : 'Customer added successfully.');
    res.redirect('/owner/customers-list');
});

router.get('/sales-rep/:userId', ensureOwnerOrTeamLeader, async (req, res) => {
    const salesUser = await userModel.findById(req.params.userId);
    if (!salesUser) {
        req.flash('error_msg', req.__ ? req.__('Sales representative not found.') : 'Sales representative not found.');
        return res.redirect('/owner/sales-reps');
    }
    const salesRole = await userRoleModel.findByUserId(req.params.userId);
    const salesMapping = await salesTeamMappingModel.findTeamLeaderForSales(req.params.userId);
    const customers = await customerModel.findBySalesRep(req.params.userId);

    const isOwner = req.user.user_role?.role === 'owner';
    const canEditUserDetails = isOwner || (req.user.permissions || []).includes('edit');
    const canResetPasswordDetails = isOwner || (req.user.permissions || []).includes('reset_password');
    const canDeleteUserDetails = isOwner || (req.user.permissions || []).includes('delete');

    res.render('sales_rep_detail', {
        salesUser,
        salesRole,
        salesMapping,
        customers,
        fromLeader: req.query.from_leader,
        showBackButton: false,
        canEditUserDetails,
        canResetPasswordDetails,
        canDeleteUserDetails,
    });
});

router.get('/team-leader/:userId', ensureOwner, async (req, res) => {
    const leaderUser = await userModel.findById(req.params.userId);
    if (!leaderUser) {
        req.flash('error_msg', req.__ ? req.__('Team leader not found.') : 'Team leader not found.');
        return res.redirect('/owner/team-leaders');
    }
    const leaderRole = await userRoleModel.findByUserId(req.params.userId);
    const salesMembers = await salesTeamMappingModel.findSalesByLeaderId(req.params.userId);
    const salesWithCustomers = await Promise.all(
        salesMembers.map(async (mapping) => {
            const customers = await customerModel.findBySalesRep(mapping.sales_id);
            return {
                user: {
                    id: mapping.sales_id,
                    username: mapping.sales_username,
                    first_name: mapping.sales_first_name,
                    last_name: mapping.sales_last_name,
                },
                customers,
                customerCount: customers.length,
            };
        })
    );
    const leaderOwnCustomers = await customerModel.findBySalesRep(req.params.userId);
    res.render('team_leader_detail', {
        leaderUser,
        leaderRole,
        salesWithCustomers,
        leaderOwnCustomers,
        totalSales: salesMembers.length,
        showBackButton: false,
    });
});

router.get('/create-user', ensureOwnerOrTeamLeader, async (req, res) => {
    const isTeamLeader = req.user.user_role.role === 'team_leader';
    const roleParam = isTeamLeader ? 'sales' : (req.query.role || 'sales');
    res.render('create_user', {
        isTeamLeader,
        roleParam,
        showBackButton: false,
    });
});

router.post('/create-user', ensureOwnerOrTeamLeader, async (req, res) => {
    const isTeamLeader = req.user.user_role.role === 'team_leader';
    const { username, phone, password, confirm_password, role, team_number } = req.body;

    if (!username || !phone || !password || !confirm_password || !role || !team_number) {
        req.flash('error_msg', req.__ ? req.__('Please fill in all required fields.') : 'Please fill in all required fields.');
        return res.redirect(`/owner/create-user?role=${role || 'sales'}`);
    }

    if (password !== confirm_password) {
        req.flash('error_msg', req.__ ? req.__('Passwords do not match.') : 'Passwords do not match.');
        return res.redirect(`/owner/create-user?role=${role || 'sales'}`);
    }

    if (isTeamLeader && role !== 'sales') {
        req.flash('error_msg', req.__ ? req.__('Team leaders can only create sales representatives.') : 'Team leaders can only create sales representatives.');
        return res.redirect(`/owner/create-user?role=sales`);
    }

    const existingUser = await userModel.findByUsername(username);
    if (existingUser) {
        req.flash('error_msg', req.__ ? req.__('Username already exists.') : 'Username already exists.');
        return res.redirect(`/owner/create-user?role=${role || 'sales'}`);
    }

    const newUser = await userModel.createUser({
        username,
        password,
        first_name: '',
        last_name: '',
        email: '',
        is_superuser: 0,
        is_staff: 0,
        is_active: 1,
    });

    await userRoleModel.createUserRole({
        user_id: newUser.id,
        phone,
        team_number: team_number || null,
        role,
        is_approved: 1,
    });

    if (isTeamLeader && role === 'sales') {
        await salesTeamMappingModel.assignSalesToLeader(newUser.id, req.user.id);
    }

    req.flash('success_msg', req.__ ? req.__('User created successfully.') : 'User created successfully.');
    if (isTeamLeader) {
        return res.redirect('/team-leader-dashboard');
    }
    if (role === 'team_leader') {
        return res.redirect('/owner/team-leaders');
    }
    return res.redirect('/owner/sales-reps');
});

router.get('/edit-user/:userId', ensureOwnerOrTeamLeader, async (req, res) => {
    const userToEdit = await userModel.findById(req.params.userId);
    const userRole = await userRoleModel.findByUserId(req.params.userId);
    if (!userToEdit || !userRole) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        if (req.user.user_role.role === 'team_leader') {
            return res.redirect('/team-leader-dashboard');
        }
        return res.redirect('/owner');
    }

    if (req.user.user_role.role === 'team_leader' && userRole.role !== 'sales') {
        req.flash('error_msg', req.__ ? req.__('Access denied.') : 'Access denied.');
        return res.redirect('/team-leader-dashboard');
    }

    let selectedLeaderId = null;
    let teamLeaders = [];
    if (userRole.role === 'sales') {
        const mapping = await salesTeamMappingModel.findTeamLeaderForSales(req.params.userId);
        selectedLeaderId = mapping ? mapping.leader_id : null;
        teamLeaders = await getApprovedTeamLeaders();
    }

    res.render('edit_user', {
        userToEdit,
        userRole,
        role: userRole.role,
        teamLeaders,
        selectedLeaderId,
        showBackButton: false,
    });
});

router.post('/edit-user/:userId', ensureOwnerOrTeamLeader, async (req, res) => {
    const userId = req.params.userId;
    const { username, phone, team_number, team_leader } = req.body;
    const userToEdit = await userModel.findById(userId);
    const userRole = await userRoleModel.findByUserId(userId);

    if (!userToEdit || !userRole) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        if (req.user.user_role.role === 'team_leader') {
            return res.redirect('/team-leader-dashboard');
        }
        return res.redirect('/owner');
    }

    if (req.user.user_role.role === 'team_leader' && userRole.role !== 'sales') {
        req.flash('error_msg', req.__ ? req.__('Access denied.') : 'Access denied.');
        return res.redirect('/team-leader-dashboard');
    }

    await userModel.updateUser(userId, { username, first_name: userToEdit.first_name, last_name: userToEdit.last_name, email: userToEdit.email });
    const roleData = { phone };
    if (userRole.role === 'team_leader') {
        roleData.team_number = team_number || null;
    }
    await userRoleModel.updateUserRole(userId, roleData);

    if (userRole.role === 'sales') {
        if (team_leader) {
            await salesTeamMappingModel.assignSalesToLeader(userId, team_leader);
        } else {
            await salesTeamMappingModel.deleteSalesMappingBySalesId(userId);
        }
    }

    req.flash('success_msg', req.__ ? req.__('User updated successfully.') : 'User updated successfully.');
    if (req.user.user_role.role === 'team_leader') {
        return res.redirect('/team-leader-dashboard');
    }
    if (userRole.role === 'team_leader') {
        return res.redirect('/owner/team-leaders');
    }
    return res.redirect('/owner/sales-reps');
});

router.get('/delete-user/:userId', ensureAuthenticated, async (req, res) => {
    const userId = Number(req.params.userId);
    const userToDelete = await userModel.findById(userId);
    if (!userToDelete) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        if (req.user.user_role.role === 'team_leader') {
            return res.redirect('/team-leader-dashboard');
        }
        return res.redirect('/owner');
    }

    const userRole = await userRoleModel.findByUserId(userId);
    const isSelfDelete = Number(req.user.id) === userId;
    const canManageDelete = req.user.user_role.role === 'owner' || (req.user.user_role.role === 'team_leader' && userRole && userRole.role === 'sales') || isSelfDelete;

    if (!canManageDelete) {
        req.flash('error_msg', req.__ ? req.__('Access denied.') : 'Access denied.');
        return res.redirect('/owner');
    }

    res.render('delete_user', {
        userToDelete,
        nextPage: req.query.next || (req.user.user_role.role === 'team_leader' ? 'team_leader' : 'owner'),
        showBackButton: false,
    });
});

router.post('/delete-user/:userId', ensureAuthenticated, async (req, res) => {
    const userId = Number(req.params.userId);
    const userToDelete = await userModel.findById(userId);
    if (!userToDelete) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        if (req.user.user_role.role === 'team_leader') {
            return res.redirect('/team-leader-dashboard');
        }
        return res.redirect('/owner');
    }

    const userRole = await userRoleModel.findByUserId(userId);
    const isSelfDelete = Number(req.user.id) === userId;
    const canManageDelete = req.user.user_role.role === 'owner' || (req.user.user_role.role === 'team_leader' && userRole && userRole.role === 'sales') || isSelfDelete;

    if (!canManageDelete) {
        req.flash('error_msg', req.__ ? req.__('Access denied.') : 'Access denied.');
        return res.redirect('/owner');
    }

    const ownerRoles = await userRoleModel.findApprovedByRole('owner');
    const fallbackOwnerId = ownerRoles && ownerRoles.length ? ownerRoles[0].user_id : null;

    if (fallbackOwnerId) {
        await customerModel.reassignSalesRep(userId, fallbackOwnerId);
        await query('UPDATE webapp_monthlysalesstatistics SET sales_rep_id = ? WHERE sales_rep_id = ?', [fallbackOwnerId, userId]);
    }

    await permissionGrantModel.deletePermissionsForUser(userId);
    await userRoleModel.rejectUserRole(userId);
    await salesTeamMappingModel.unassignSalesFromLeader(userId);
    await salesTeamMappingModel.deleteSalesMappingBySalesId(userId);
    await userModel.deleteUser(userId);

    req.flash('success_msg', req.__ ? req.__('User deleted successfully.') : 'User deleted successfully.');

    if (isSelfDelete) {
        return req.logout(() => {
            return res.redirect('/auth/login');
        });
    }

    const nextPage = req.body.next || req.query.next || 'owner';
    if (nextPage === 'team_leader') {
        return res.redirect('/team-leader-dashboard');
    }
    if (nextPage === 'sales') {
        return res.redirect('/sales-dashboard');
    }
    if (nextPage === 'team_leader_detail') {
        return res.redirect('/owner/team-leaders');
    }
    if (nextPage === 'sales_rep_detail') {
        return res.redirect('/owner/sales-reps');
    }
    return res.redirect('/owner');
});

router.get('/manage-permissions/:userId', ensureOwner, async (req, res) => {
    const targetUser = await userModel.findById(req.params.userId);
    if (!targetUser) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        return res.redirect('/owner');
    }

    const targetRole = await userRoleModel.findByUserId(req.params.userId);
    if (!targetRole || !['sales', 'team_leader'].includes(targetRole.role)) {
        req.flash('error_msg', req.__ ? req.__('Permissions can only be managed for sales representatives and team leaders.') : 'Permissions can only be managed for sales representatives and team leaders.');
        return res.redirect('/owner');
    }

    const currentPermissions = (await permissionGrantModel.findPermissionsForUser(req.params.userId)).map((item) => item.permission);
    const allPermissions = targetRole.role === 'sales' ? ['edit', 'delete'] : ['edit', 'reset_password', 'delete'];
    res.render('manage_permissions', {
        targetUser,
        targetRole,
        allPermissions,
        currentPermissions,
        showBackButton: false,
    });
});

router.post('/manage-permissions/:userId', ensureOwner, async (req, res) => {
    const userId = req.params.userId;
    const targetRole = await userRoleModel.findByUserId(userId);
    if (!targetRole || !['sales', 'team_leader'].includes(targetRole.role)) {
        req.flash('error_msg', req.__ ? req.__('Permissions can only be managed for sales representatives and team leaders.') : 'Permissions can only be managed for sales representatives and team leaders.');
        return res.redirect('/owner');
    }

    const selected = Array.isArray(req.body.permissions) ? req.body.permissions : (req.body.permissions ? [req.body.permissions] : []);

    await permissionGrantModel.deletePermissionsForUser(userId);
    for (const perm of selected) {
        if (['edit', 'reset_password', 'delete'].includes(perm)) {
            await permissionGrantModel.grantPermission(userId, perm);
        }
    }

    req.flash('success_msg', req.__ ? req.__('Permissions updated successfully.') : 'Permissions updated successfully.');
    return res.redirect(`/owner/manage-permissions/${userId}`);
});

router.get('/reset-password/:userId', ensureOwnerOrTeamLeader, async (req, res) => {
    const userId = req.params.userId;
    const targetUser = await userModel.findById(userId);
    if (!targetUser) {
        req.flash('error_msg', req.__ ? req.__('User not found.') : 'User not found.');
        return res.redirect('/owner');
    }

    const allowed = req.user.user_role.role === 'owner' || (req.user.permissions || []).includes('reset_password');
    if (!allowed) {
        req.flash('error_msg', req.__ ? req.__('Permission denied.') : 'Permission denied.');
        return res.redirect('/owner');
    }

    const newPassword = Math.random().toString(36).slice(-10) + 'Aa1!';
    await userModel.setPassword(userId, newPassword);

    res.render('password_reset_complete', {
        userToReset: targetUser,
        newPassword,
        showBackButton: false,
    });
});

router.get('/assign-sales/:salesId/to/:leaderId', ensureOwner, async (req, res) => {
    await salesTeamMappingModel.assignSalesToLeader(req.params.salesId, req.params.leaderId);
    req.flash('success_msg', req.__ ? req.__('Sales representative assigned successfully.') : 'Sales representative assigned successfully.');
    res.redirect('/owner');
});

router.get('/promote-user/:userId', ensureOwner, async (req, res) => {
    const userRole = await userRoleModel.findByUserId(req.params.userId);
    if (!userRole || userRole.role !== 'sales') {
        req.flash('error_msg', req.__ ? req.__('Only sales representatives can be promoted.') : 'Only sales representatives can be promoted.');
        return res.redirect('/owner');
    }
    await userRoleModel.updateUserRole(req.params.userId, { role: 'team_leader', team_number: null });
    await salesTeamMappingModel.deleteSalesMappingBySalesId(req.params.userId);
    req.flash('success_msg', req.__ ? req.__('User promoted to team leader.') : 'User promoted to team leader.');
    res.redirect('/owner/team-leaders');
});

router.get('/downgrade-user/:userId', ensureOwner, async (req, res) => {
    const userRole = await userRoleModel.findByUserId(req.params.userId);
    if (!userRole || userRole.role !== 'team_leader') {
        req.flash('error_msg', req.__ ? req.__('Only team leaders can be downgraded.') : 'Only team leaders can be downgraded.');
        return res.redirect('/owner');
    }
    await userRoleModel.updateUserRole(req.params.userId, { role: 'sales' });
    await salesTeamMappingModel.unassignSalesFromLeader(req.params.userId);
    req.flash('success_msg', req.__ ? req.__('User downgraded to sales representative.') : 'User downgraded to sales representative.');
    res.redirect('/owner/sales-reps');
});

router.post('/approve/:userId', ensureOwner, async (req, res) => {
    await userRoleModel.approveUserRole(req.params.userId);
    req.flash('success_msg', req.__ ? req.__('User approved successfully.') : 'User approved successfully.');
    res.redirect('/owner');
});

router.get('/reject/:userId', ensureOwner, async (req, res) => {
    await userRoleModel.rejectUserRole(req.params.userId);
    req.flash('success_msg', req.__ ? req.__('User rejected successfully.') : 'User rejected successfully.');
    res.redirect('/owner');
});

module.exports = router;
