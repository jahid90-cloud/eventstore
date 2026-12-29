const crypto = require('crypto');

const tokensEqual = (expected, actual) => {
    if (!expected || !actual) {
        return false;
    }
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(actual, 'utf8');
    if (a.length !== b.length) {
        return false;
    }
    return crypto.timingSafeEqual(a, b);
};

const extractToken = (req) => {
    const apiKey = req.header('x-evs-api-key');
    if (apiKey) {
        return apiKey.trim();
    }
    const auth = req.header('authorization') || '';
    if (auth.toLowerCase().startsWith('bearer ')) {
        return auth.slice(7).trim();
    }
    return '';
};

const createRejectUnknownClientsMiddleware = ({ config }) => {
    const rejectUnknownClients = (req, res, next) => {
        if (!req.context.evs_clientId || req.context.evs_clientId === 'unknown') {
            return res.sendStatus(401);
        }
        const expectedToken = config.env.apiToken;
        if (!expectedToken || !tokensEqual(expectedToken, extractToken(req))) {
            return res.sendStatus(401);
        }
        return next();
    };

    config.logger.debug('Created reject unknown http clients');

    return rejectUnknownClients;
};

module.exports = createRejectUnknownClientsMiddleware;
