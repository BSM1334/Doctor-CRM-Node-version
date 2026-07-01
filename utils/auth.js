const ensureAuthenticated = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next();
    }
    req.flash('error_msg', req.__ ? req.__('Please log in to view that resource') : 'Please log in to view that resource');
    res.redirect('/auth/login');
};

const ensureOwner = (req, res, next) => {
    if (req.isAuthenticated() && req.user && req.user.user_role && req.user.user_role.role === 'owner') {
        return next();
    }

    if (req.isAuthenticated() && req.user && req.user.user_role) {
        const role = req.user.user_role.role;
        if (role === 'team_leader') {
            return res.redirect('/team-leader-dashboard');
        }
        if (role === 'sales') {
            return res.redirect('/sales-dashboard');
        }
    }

    req.flash('error_msg', req.__ ? req.__('Owner access required.') : 'Owner access required.');
    return res.redirect('/auth/login');
};

const ensureOwnerOrTeamLeader = (req, res, next) => {
    if (req.isAuthenticated() && req.user && req.user.user_role && ['owner', 'team_leader'].includes(req.user.user_role.role)) {
        return next();
    }
    req.flash('error_msg', req.__ ? req.__('Access denied.') : 'Access denied.');
    if (req.isAuthenticated() && req.user && req.user.user_role && req.user.user_role.role === 'sales') {
        return res.redirect('/sales-dashboard');
    }
    res.redirect('/auth/login');
};

module.exports = {
    ensureAuthenticated,
    ensureOwner,
    ensureOwnerOrTeamLeader,
};
