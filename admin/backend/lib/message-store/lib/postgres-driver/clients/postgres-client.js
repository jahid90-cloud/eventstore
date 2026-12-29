const Bluebird = require('bluebird');
const pg = require('pg');

const createPostgresClient = ({ connectionString }) => {
    const pool = new pg.Pool({
        connectionString,
        Promise: Bluebird,
        max: 5,
        idleTimeoutMillis: 30000,
        options: '-c search_path=message_store,public',
    });

    pool.on('error', (err) => {
        console.error('[message-store pg pool] unexpected error:', err.message);
    });

    const query = (sql, values = []) => {
        return pool.query(sql, values);
    };

    const stop = () => pool.end();

    return {
        query,
        stop,
    };
};

module.exports = createPostgresClient;
