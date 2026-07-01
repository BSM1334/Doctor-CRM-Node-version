const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
    res.render('index', { showBackButton: false });
});

module.exports = router;
