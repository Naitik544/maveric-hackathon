import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function buildSslConfig() {
  const sslMode = (process.env.MYSQL_SSL_MODE || 'REQUIRED').toUpperCase();
  if (sslMode === 'DISABLED') {
    return undefined;
  }

  const caCert = process.env.MYSQL_SSL_CA
    ? process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n')
    : undefined;

  return {
    rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false',
    ...(caCert ? { ca: caCert } : {}),
  };
}

export async function runMigration() {
  const schemaPath = resolve(__dirname, 'schema.sql');
  const ddl = readFileSync(schemaPath, 'utf8');

  const connectionConfig = process.env.DATABASE_URL
    ? {
        uri: process.env.DATABASE_URL,
        multipleStatements: true,
        ssl: buildSslConfig(),
      }
    : {
        host: process.env.MYSQL_HOST || '127.0.0.1',
        port: Number(process.env.MYSQL_PORT || '3306'),
        user: process.env.MYSQL_USER || 'root',
        password: process.env.MYSQL_PASSWORD || '',
        multipleStatements: true,
        ssl: buildSslConfig(),
      };

  const connection = await mysql.createConnection(connectionConfig);
  try {
    await connection.query(ddl);
    console.log('[SafeBank AI] MySQL schema migration completed successfully.');
  } finally {
    await connection.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  runMigration().catch((err) => {
    console.error('[SafeBank AI] MySQL migration failed:', err.message);
    process.exit(1);
  });
}
