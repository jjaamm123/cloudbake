const express = require('express');
const router = express.Router();
const {
    getAllProducts,
    searchProducts,
    getPersonalizedRecommendations,
    getRecentReviews,
    getProductReviews,
    checkCanReview,
    addOrUpdateReview
} = require('../controllers/productController');
const { protect } = require('../middleware/authMiddleware');

// @desc    Personalized "Just For You" product recommendations
// @route   GET /api/products/recommendations/personalized
// @access  Public (supports optional token for personalization)
router.get('/recommendations/personalized', getPersonalizedRecommendations);

// @desc    AI-powered semantic product search (with regex fallback)
// @route   GET /api/products/search?q=...
// @access  Public
router.get('/search', searchProducts);

// @desc    Fetch recent verified customer reviews for homepage
// @route   GET /api/products/reviews/recent
// @access  Public
router.get('/reviews/recent', getRecentReviews);

// @desc    Fetch all reviews for a product
// @route   GET /api/products/:id/reviews
// @access  Public
router.get('/:id/reviews', getProductReviews);

// @desc    Check whether customer is eligible to review a product
// @route   GET /api/products/:id/can-review
// @access  Protected
router.get('/:id/can-review', protect, checkCanReview);

// @desc    Submit or update a review (verified purchasers only)
// @route   POST /api/products/:id/reviews
// @access  Protected
router.post('/:id/reviews', protect, addOrUpdateReview);

// @desc    Fetch all products
// @route   GET /api/products
// @access  Public
router.get('/', getAllProducts);

module.exports = router;