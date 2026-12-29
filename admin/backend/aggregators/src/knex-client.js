const path = require('path');
const Bluebird = require('bluebird');
const knex = require('knex');

const createKnexClient = ({
    connectionString,
    migrationsTableName,
    isDevelopment,
}) => {
    if (isDevelopment) {
        connectionString = JSON.parse(connectionString);
    }

    const client = knex(connectionString);
    const migrationOptions = {
        tableName: migrationsTableName || 'knex_migrations',
        directory: path.join(__dirname, '..', 'migrations'),
    };

    const migrateWithRetry = (attemptsLeft = 20) => {
        return Bluebird.resolve(client.migrate.latest(migrationOptions))
            .then(() => client)
            .catch((err) => {
                if (attemptsLeft <= 1) {
                    throw err;
                }
                console.warn(
                    `[knex-client] migration retry (${attemptsLeft - 1} left): ${err.message}`
                );
                return Bluebird.delay(2000).then(() =>
                    migrateWithRetry(attemptsLeft - 1)
                );
            });
    };

    return migrateWithRetry();
};

module.exports = createKnexClient;
