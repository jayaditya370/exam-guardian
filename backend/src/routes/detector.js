const express = require('express');
const { verifyFrame } = require('../controllers/detectorController');

const router = express.Router();

// Public endpoint for frontend face verification during login
router.post('/verify', verifyFrame);

module.exports = router;
