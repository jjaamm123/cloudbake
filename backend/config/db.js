const mongoose = require('mongoose');

// ─── Serverless connection cache ───────────────────────────────────────────────
//
// On Vercel, every request can land in a fresh Lambda (cold start).  A naïve
// mongoose.connect() call at module-load time races against the first incoming
// query: if the Promise hasn't resolved yet, Mongoose buffers the query for
// 10 000 ms and then throws MongooseError: buffering timed out.
//
// The fix is to cache the *Promise* (not just readyState) in a module-level
// variable.  Because Node module state survives across requests within the same
// Lambda execution context, subsequent warm invocations short-circuit instantly.
// Concurrent cold-start requests all get the *same* in-flight Promise, so
// mongoose.connect() is called exactly once regardless of concurrency.
// ──────────────────────────────────────────────────────────────────────────────

let connectionPromise = null;

const connectDB = async () => {
    // Already fully connected — return synchronously.
    if (mongoose.connection.readyState === 1) {
        return;
    }

    // A connection attempt is already in-flight — reuse its Promise.
    // This is the critical guard that prevents the cold-start race condition.
    if (connectionPromise) {
        return connectionPromise;
    }

    // First call in this Lambda instance — initiate the connection.
    connectionPromise = mongoose
        .connect(process.env.MONGODB_URI, {
            // Disable Mongoose's internal query buffering.
            // Without this, queries silently queue for up to 10 s before failing.
            // With this set, an attempted query on a disconnected client throws
            // immediately, making problems fast and diagnosable.
            bufferCommands: false,
        })
        .then((conn) => {
            console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
        })
        .catch((error) => {
            // Reset the cache so the next request retries instead of reusing a
            // rejected Promise forever.
            connectionPromise = null;
            console.error(`❌ MongoDB connection error: ${error.message}`);
            throw error; // Re-throw so the controller can return a 503.
        });

    return connectionPromise;
};

module.exports = connectDB;