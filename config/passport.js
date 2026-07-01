const LocalStrategy = require('passport-local').Strategy;
const userModel = require('../models/user');
const userRoleModel = require('../models/userRole');
const permissionGrantModel = require('../models/permissionGrant');

module.exports = function (passport) {
    passport.use(new LocalStrategy(async (username, password, done) => {
        try {
            const user = await userModel.findByUsername(username);
            if (!user) {
                return done(null, false, { message: 'Incorrect username or password.' });
            }
            const isValid = await userModel.validatePassword(user, password);
            if (!isValid) {
                return done(null, false, { message: 'Incorrect username or password.' });
            }
            const role = await userRoleModel.findByUserId(user.id);
            if (!role) {
                return done(null, false, { message: 'User role not found.' });
            }
            if (!role.is_approved) {
                return done(null, false, { message: 'Account pending owner approval.' });
            }
            user.user_role = role;
            const perms = await permissionGrantModel.findPermissionsForUser(user.id);
            user.permissions = perms.map((item) => item.permission);
            return done(null, user);
        } catch (err) {
            return done(err);
        }
    }));

    passport.serializeUser((user, done) => {
        done(null, user.id);
    });

    passport.deserializeUser(async (id, done) => {
        try {
            const user = await userModel.findById(id);
            if (!user) return done(null, false);
            const role = await userRoleModel.findByUserId(user.id);
            user.user_role = role || null;
            const perms = await permissionGrantModel.findPermissionsForUser(user.id);
            user.permissions = perms.map((item) => item.permission);
            done(null, user);
        } catch (err) {
            done(err);
        }
    });
};
