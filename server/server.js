const path = require('node:path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { createApp } = require('./app');
const { formatStartupError } = require('./utils/startupError');

async function startServer() {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing from environment variables.');
    const app = createApp();
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected successfully');
    const port = process.env.PORT || 5000;
    return app.listen(port, () => console.log(`PIKO backend running on port ${port}`));
}

if (require.main === module) {
    startServer().catch((error) => {
        console.error('Startup failed:\n' + formatStartupError(error));
        process.exitCode = 1;
    });
}

module.exports = { startServer };
