const express = require('express');

const createHttpHandlers = ({ config, db }) => {
    const handlePing = (req, res) => {
        return res.send('OK');
    };

    const handleDeepPing = (req, res) => {
        if (!db) {
            return res.send('OK');
        }
        return db
            .query('SELECT 1')
            .then(() => res.send('OK'))
            .catch((err) => {
                config.logger.error(`[deep-ping] db check failed: ${err.message}`);
                return res.status(503).send('Database unavailable');
            });
    };

    return {
        handlePing,
        handleDeepPing,
    };
};

const createPingService = ({ config, db }) => {
    const handlers = createHttpHandlers({ config, db });

    const router = express.Router();
    router.get('/ping', handlers.handlePing);
    router.get('/deep-ping', handlers.handleDeepPing);

    return {
        router,
    };
};

module.exports = createPingService;
