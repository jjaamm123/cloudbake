const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { 
    adminLogin,
    getAdminProfile,
    addMenuItem, 
    updateMenuItem, 
    deleteMenuItem, 
    getContactQueries,
    replyToMessage,
    markMessageRead,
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

router.post('/login', adminLogin);

router.use(protect, adminOnly);

router.get('/me', getAdminProfile);
router.get('/analytics', getAnalytics);

router.post('/menu', upload.single('image'), addMenuItem);
router.put('/menu/:id', upload.single('image'), updateMenuItem);
router.delete('/menu/:id', deleteMenuItem);

router.get('/messages', getContactQueries);
router.put('/messages/:id/read', markMessageRead);
router.post('/messages/:id/reply', replyToMessage);

router.post('/promos', createPromo);
router.get('/promos', getAllPromos);
router.put('/promos/:id/toggle', togglePromo);
router.post('/promos/blast', sendPromoBlastToAll);

router.get('/users', getAllUsers);

router.get('/orders', getAllOrders);
router.put('/orders/:id/status', updateOrderStatus);

router.get('/custom-orders', getCustomOrders);
router.put('/custom-orders/:id/status', updateCustomOrderStatus);

module.exports = router;