const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const User = require('./models/user');

dotenv.config({ path: path.join(__dirname, '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
const ADMIN_EMAIL = (process.argv[2] || 'admin@cloudbake.com').trim().toLowerCase();
const ADMIN_PASSWORD = process.argv[3] || 'admin123';
const ADMIN_NAME = process.env.ADMIN_NAME || 'CloudBake Admin';

async function setAdminCredentials() {
    if (!MONGO_URI) {
        console.error('Error: MONGODB_URI is not set.');
        process.exit(1);
    }

    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.error('Usage: node set_admin.js <email> <password>');
        process.exit(1);
    }

    try {
        await mongoose.connect(MONGO_URI);
        console.log('Connected to MongoDB');

        let admin = await User.findOne({ email: ADMIN_EMAIL });

        if (!admin) {
            admin = new User({
                name: ADMIN_NAME,
                email: ADMIN_EMAIL,
                password: ADMIN_PASSWORD,
                role: 'admin'
            });
            await admin.save();
            console.log(`Created admin user: ${ADMIN_EMAIL}`);
        } else {
            admin.password = ADMIN_PASSWORD;
            admin.role = 'admin';
            await admin.save();
            console.log(`Updated admin credentials for: ${ADMIN_EMAIL}`);
        }

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Failed to set admin credentials:', error.message);
        process.exit(1);
    }
}

setAdminCredentials();
