// routes/adminRoutes.js
const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload');
const { 
    addMenuItem, 
    updateMenuItem, 
    deleteMenuItem, 
    getContactQueries,
    replyToMessage,
    getWholesaleApps,
    approveWholesale,
    createPromo,
    getAllPromos,
    togglePromo,
    sendPromoBlastToAll,
    getAllUsers,
    getAllOrders,
    updateOrderStatus,
    getAnalytics,
    getCustomOrders,
    updateCustomOrderStatus
} = require('../controllers/adminController');

// ─── Analytics ───────────────────────────────────────────────
router.get('/analytics', getAnalytics);

// ─── Wholesale ───────────────────────────────────────────────
router.get('/wholesale', getWholesaleApps);
router.put('/wholesale/:id/approve', approveWholesale);

// ─── Gallery Upload ──────────────────────────────────────────
router.post('/gallery', upload.single('image'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No image provided' });
        }

        const imageUrl = `/uploads/${req.file.filename}`;

        res.status(201).json({ 
            success: true, 
            imageUrl: imageUrl,
            message: 'Image successfully uploaded to gallery!' 
        });

    } catch (error) {
        console.error('Upload Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ─── Menu ────────────────────────────────────────────────────
router.post('/menu', upload.single('image'), addMenuItem);
router.put('/menu/:id', upload.single('image'), updateMenuItem);
router.delete('/menu/:id', deleteMenuItem);

// ─── Messages / Enquiries ───────────────────────────────────
router.get('/messages', getContactQueries);
router.post('/messages/:id/reply', replyToMessage);

// ─── Promos ──────────────────────────────────────────────────
router.post('/promos', createPromo);
router.get('/promos', getAllPromos);
router.put('/promos/:id/toggle', togglePromo);
router.post('/promos/blast', sendPromoBlastToAll);

// ─── Users ───────────────────────────────────────────────────
router.get('/users', getAllUsers);

// ─── Orders (Admin) ──────────────────────────────────────────
router.get('/orders', getAllOrders);
router.put('/orders/:id/status', updateOrderStatus);

// ─── Custom Orders ──────────────────────────────────────
router.get('/custom-orders', getCustomOrders);
router.put('/custom-orders/:id/status', updateCustomOrderStatus);

module.exports = router;