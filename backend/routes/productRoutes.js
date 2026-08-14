const express = require('express');
const router = express.Router();
const { getAllProducts, searchProducts } = require('../controllers/productController');

// @desc    AI-powered semantic product search (with regex fallback)
// @route   GET /api/products/search?q=...
// @access  Public
// IMPORTANT: Must be defined BEFORE the '/' route so Express matches it first
router.get('/search', searchProducts);

// @desc    Fetch all products
// @route   GET /api/products
// @access  Public
router.get('/', getAllProducts);

module.exports = router;