const express = require('express');
const passport = require('passport');
const { ensureAuthenticated } = require('../utils/auth');
const userModel = require('../models/user');
const router = express.Router();

router.get('/login', (req, res) => {
    res.render('login', { showBackButton: false });
});

router.post('/login', (req, res, next) => {
    passport.authenticate('local', (err, user, info) => {
        if (err) {
            return next(err);
        }
        if (!user) {
            const msg = info?.message || req.__ ? req.__('Login failed') : 'Login failed';
            req.flash('error_msg', msg);
            return res.redirect('/auth/login');
        }
        req.logIn(user, (loginErr) => {
            if (loginErr) {
                return next(loginErr);
            }
            const role = user.user_role && user.user_role.role;
            if (role === 'owner') {
                return res.redirect('/owner');
            }
            if (role === 'team_leader') {
                return res.redirect('/team-leader-dashboard');
            }
            return res.redirect('/sales-dashboard');
        });
    })(req, res, next);
});

router.get('/register', (req, res) => {
    const showBackButton = req.query.from === 'team_leader';
    res.render('register', { showBackButton });
});

router.post('/register', async (req, res) => {
    const { username, password, confirm_password, phone, role, team_number } = req.body;
    if (!username || !password || !confirm_password || !phone || !role) {
        req.flash('error_msg', req.__ ? req.__('Please fill in all required fields.') : 'Please fill in all required fields.');
        return res.redirect('/auth/register');
    }
    if (password !== confirm_password) {
        req.flash('error_msg', req.__ ? req.__('Passwords do not match.') : 'Passwords do not match.');
        return res.redirect('/auth/register');
    }

    const userModel = require('../models/user');
    const roleModel = require('../models/userRole');

    const existingUser = await userModel.findByUsername(username);
    if (existingUser) {
        req.flash('error_msg', req.__ ? req.__('Username already exists.') : 'Username already exists.');
        return res.redirect('/auth/register');
    }

    const newUser = await userModel.createUser({ username, password, first_name: '', last_name: '', email: '', is_superuser: 0, is_staff: 0, is_active: 1 });
    await roleModel.createUserRole({
        user_id: newUser.id,
        phone,
        team_number: role === 'team_leader' ? team_number : null,
        role,
        is_approved: role === 'sales' ? 0 : 0,
    });

    req.flash('success_msg', req.__ ? req.__('Account created! Please wait for owner approval.') : 'Account created! Please wait for owner approval.');
    res.redirect('/auth/login');
});

router.get('/logout', (req, res) => {
    req.logout(() => {
        req.flash('success_msg', req.__ ? req.__('You are logged out') : 'You are logged out');
        res.redirect('/auth/login');
    });
});

router.get('/change-password', ensureAuthenticated, (req, res) => {
    res.render('change_password');
});

router.post('/change-password', ensureAuthenticated, async (req, res) => {
    const { current_password, new_password1, new_password2 } = req.body;

    if (!current_password || !new_password1 || !new_password2) {
        req.flash('error_msg', req.__ ? req.__('Please fill in all password fields.') : 'Please fill in all password fields.');
        return res.redirect('/auth/change-password');
    }

    if (new_password1 !== new_password2) {
        req.flash('error_msg', req.__ ? req.__('New passwords do not match.') : 'New passwords do not match.');
        return res.redirect('/auth/change-password');
    }

    if (new_password1.length < 8) {
        req.flash('error_msg', req.__ ? req.__('Password must be at least 8 characters long.') : 'Password must be at least 8 characters long.');
        return res.redirect('/auth/change-password');
    }

    const isValid = await userModel.validatePassword(req.user, current_password);
    if (!isValid) {
        req.flash('error_msg', req.__ ? req.__('Current password is incorrect.') : 'Current password is incorrect.');
        return res.redirect('/auth/change-password');
    }

    const isSameAsCurrent = await userModel.validatePassword(req.user, new_password1);
    if (isSameAsCurrent) {
        req.flash('error_msg', req.__ ? req.__('New password cannot be the same as the current password.') : 'New password cannot be the same as the current password.');
        return res.redirect('/auth/change-password');
    }

    await userModel.setPassword(req.user.id, new_password1);
    req.logout(() => {
        req.flash('success_msg', req.__ ? req.__('Password changed successfully! Please log in again.') : 'Password changed successfully! Please log in again.');
        res.redirect('/auth/login');
    });
});

module.exports = router;
