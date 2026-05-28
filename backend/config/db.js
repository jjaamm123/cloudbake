const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        // VERCEL FIX: Check if we are already connected before trying again
        if (mongoose.connection.readyState >= 1) {
            console.log('✅ MongoDB Already Connected (Serverless Cache)');
            return;
        }
        
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`❌ Error: ${error.message}`);
        // VERCEL FIX: Removed process.exit(1) so the server doesn't commit suicide!
    }
};

module.exports = connectDB;