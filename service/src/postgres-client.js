const Bluebird = require('bluebird');
const pg = require('pg');

const createPostgresClient = ({ config }) => {
    const connectionString = config.env.eventstoreConnectionString;
    const pool = new pg.Pool({
        connectionString,
        Promise: Bluebird,
        max: 10,
        idleTimeoutMillis: 30000,
        options: '-c search_path=public,message_store',
    });

    pool.on('error', (err) => {
        config.logger.error(`[pg pool] unexpected error: ${err.message}`);
    });

    const query = (sql, values = []) => pool.query(sql, values);
    const stop = () => pool.end();

    return {
        query,
        stop,
    };
};

module.exports = createPostgresClient;
