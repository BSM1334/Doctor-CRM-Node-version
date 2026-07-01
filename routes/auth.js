const express = require('express');
const passport = require('passport');
const router = express.Router();

router.get('/login', (req, res) => {
    res.render('login');
});

router.post('/login', passport.authenticate('local', {
    successRedirect: '/customers',
    failureRedirect: '/auth/login',
    failureFlash: true,
}));

router.get('/register', (req, res) => {
    res.render('register');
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

    const newUser = await userModel.createUser({ username, password });
    await roleModel.createUserRole({
        user_id: newUser.id,
        phone,
        team_number: role === 'team_leader' ? team_number : null,
        role,
        is_approved: 0,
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

module.exports = router;
