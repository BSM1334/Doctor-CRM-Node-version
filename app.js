const path = require('path');
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const passport = require('passport');
const dotenv = require('dotenv');
const cookieParser = require('cookie-parser');
const i18n = require('i18n');
const { ensureAuthenticated } = require('./utils/auth');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 3000;

require('./config/passport')(passport);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(cookieParser());

// i18n configuration for EJS templates
i18n.configure({
    locales: ['en', 'ar'],
    directory: path.join(__dirname, 'locales'),
    defaultLocale: 'en',
    cookie: 'locale',
    queryParameter: 'lang',
    skipUserLocales: true,
    autoReload: true,
    updateFiles: true,
    objectNotation: true
});

app.use(i18n.init);
app.use(session({
    secret: process.env.SESSION_SECRET || 'secret123',
    resave: false,
    saveUninitialized: false,
}));
app.use(passport.initialize());
app.use(passport.session());
app.use(flash());

app.use((req, res, next) => {
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error');
    // expose user and i18n helper to templates
    res.locals.user = req.user || null;
    res.locals.__ = function (key, ...args) {
        return req.__ ? req.__.call(req, key, ...args) : i18n.__.call(i18n, key, ...args);
    };

    const selectedLocale = req.query.lang || req.cookies?.locale || 'en';
    i18n.setLocale(req, selectedLocale);
    res.locals.currentLocale = selectedLocale;
    res.locals.isRTL = res.locals.currentLocale === 'ar';
    res.cookie('locale', res.locals.currentLocale, {
        maxAge: 365 * 24 * 60 * 60 * 1000,
        httpOnly: false,
    });
    res.locals.whatsappLink = function (phone) {
        if (!phone) return null;
        const digits = String(phone).replace(/\D/g, '');
        return digits ? 'https://wa.me/' + digits : null;
    };
    next();
});

app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const originalRender = res.render.bind(res);

    res.render = function (view, locals, callback) {
        if (typeof locals === 'function') {
            callback = locals;
            locals = {};
        }

        const layoutDisabled = locals && locals.layout === false;
        if (view === 'layout' || layoutDisabled) {
            return originalRender(view, locals || {}, callback);
        }

        const renderOptions = { ...res.locals, ...(locals || {}) };
        const renderCallback = callback || ((err, html) => {
            if (err) {
                return res.status(500).send(err.message || err);
            }
            res.send(html);
        });

        originalRender(view, renderOptions, (err, html) => {
            if (err) {
                return renderCallback(err);
            }

            const layoutOptions = {
                ...renderOptions,
                title: renderOptions.title || 'CRM Node App',
                body: html,
            };

            originalRender('layout', layoutOptions, (layoutErr, layoutHtml) => {
                if (layoutErr) {
                    return renderCallback(layoutErr);
                }
                renderCallback(null, layoutHtml);
            });
        });
    };

    next();
});

app.use('/', require('./routes/index'));
app.use('/', require('./routes/dashboards'));
app.use('/auth', require('./routes/authRoutes'));
app.use('/customers', require('./routes/customers'));
app.use('/owner', require('./routes/owner'));
app.get('/profile', ensureAuthenticated, (req, res) => {
    const role = req.user.user_role?.role;
    const backDestination = role === 'team_leader' ? '/team-leader-dashboard' : role === 'sales' ? '/sales-dashboard' : role === 'owner' ? '/owner' : '/';

    res.render('profile', {
        title: 'Profile',
        backDestination,
        showBackButton: false,
    });
});

app.use((req, res) => {
    res.status(404).render('404', { title: '404 Not Found' });
});

app.listen(PORT, () => {
    console.log(`Server started on http://localhost:${PORT}`);
});
