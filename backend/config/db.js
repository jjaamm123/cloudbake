const mongoose = require('mongoose');

// Reuse the in-flight connection promise across warm serverless invocations.
let connectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = mongoose
        .connect(process.env.MONGODB_URI, {
            bufferCommands: false,
        })
        .then((conn) => {
            console.log(`MongoDB Connected: ${conn.connection.host}`);
        })
        .catch((error) => {
            connectionPromise = null;
            console.error(`MongoDB connection error: ${error.message}`);
            throw error;
        });

    return connectionPromise;
};

module.exports = connectDB;