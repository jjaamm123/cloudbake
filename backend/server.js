const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '.env') }); 

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const contactRoutes = require('./routes/contactRoutes');
const adminRoutes = require('./routes/adminRoutes');
const promoRoutes = require('./routes/promoRoutes');
const khaltiRoutes = require('./routes/khaltiRoutes');
const statsRoutes = require('./routes/statsRoutes');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

connectDB(); 

const app = express();
app.set('trust proxy', 1);
// FIXED 1: Relaxed Helmet's CSP so it doesn't block Google Fonts and FontAwesome
app.use(helmet({
    contentSecurityPolicy: false,
}));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 250 : 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests from this IP, please try again after 15 minutes'
    }
});
app.use('/api', apiLimiter);

app.use(cors());
app.use(express.json()); 
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/contact', contactRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/promos', promoRoutes);
app.use('/api/khalti', khaltiRoutes);
app.use('/api/stats', statsRoutes);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin-dashboard.html'));
});

// Global Error Handler for Mongoose Validation Errors
app.use((err, req, res, next) => {
    if (err.name === 'ValidationError') {
        const messages = Object.values(err.errors).map(val => val.message);
        return res.status(400).json({ success: false, message: 'Validation Error', errors: messages });
    }
    console.error('Server Error:', err);
    res.status(500).json({ success: false, message: 'Server Error' });
});

// FIXED 3: Guard the app.listen so it only triggers locally, not on Vercel
const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

    // Also listen on port 5500 if free so any Live Server redirect or requests resolve seamlessly
    if (Number(PORT) !== 5500) {
        try {
            const http = require('http');
            const helperServer = http.createServer(app);
            helperServer.listen(5500, () => {
                console.log(`🌐 Also listening on port 5500 (Live Server compatibility helper)`);
            });
            helperServer.on('error', (err) => {
                // If 5500 is in use, ignore cleanly
            });
        } catch (e) {}
    }
}

// Required for Vercel
module.exports = app;
