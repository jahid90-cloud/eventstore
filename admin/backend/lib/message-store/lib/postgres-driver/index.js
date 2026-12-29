const createRead = require('./read');
const createWrite = require('./write');
const createPostgresClient = require('./clients/postgres-client');

const createApi = ({ connectionString, db }) => {
    const pgClient = db || createPostgresClient({ connectionString });

    const read = createRead({ db: pgClient });
    const write = createWrite({ db: pgClient });

    return {
        write: write.writeMessage,
        delete: write.deleteMessageById,
        read: read.read,
        readLast: read.readLastMessage,
        readById: read.readById,
        readByType: read.readByType,
        readByEntityId: read.readByEntityId,
        readByMetadataAttribute: read.readByMetadataAttribute,
        project: read.project,
    };
};

module.exports = createApi;
