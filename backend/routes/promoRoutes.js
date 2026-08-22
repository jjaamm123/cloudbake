const express = require('express');
const router  = express.Router();
const Promo   = require('../models/Promo');
const connectDB = require('../config/db');

// GET /api/promos/validate/:code?cartTotal=1000
router.get('/validate/:code', async (req, res) => {
    try {
        await connectDB();
        const code      = req.params.code.toUpperCase().trim();
        const cartTotal = parseFloat(req.query.cartTotal) || 0;

        const promo = await Promo.findOne({ code });

        if (!promo) {
            return res.json({ valid: false, message: 'Promo code not found' });
        }
        if (!promo.isActive) {
            return res.json({ valid: false, message: 'This promo code is no longer active' });
        }
        if (new Date() > new Date(promo.expirationDate)) {
            return res.json({ valid: false, message: 'This promo code has expired' });
        }
        if (cartTotal < promo.minimumSpend) {
            return res.json({
                valid: false,
                message: `Minimum spend of NPR ${promo.minimumSpend} required`
            });
        }

        res.json({
            valid: true,
            code: promo.code,
            discountPercentage: promo.discountPercentage,
            message: `${promo.discountPercentage}% discount applied!`
        });
    } catch (error) {
        console.error('Promo validation error:', error);
        res.status(500).json({ valid: false, message: 'Server error' });
    }
});

module.exports = router;
