import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const source = resolve(process.argv[2] || process.env.GROWTREE_DB || '.data/growtree.sqlite');
const destination = resolve(process.argv[3] || '.data/growtree-backup-legacy.json');

try {
  const database = new DatabaseSync(source, { readOnly: true });
  try {
    const row = database.prepare('SELECT payload FROM workspace WHERE id=1').get();
    if (!row) throw new Error('The database has no saved GrowTree workspace.');
    const data = JSON.parse(row.payload);
    if (data.version !== 1) throw new Error('The legacy workspace format is unsupported.');
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    console.log('Backup written to ' + destination);
  } finally {
    database.close();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
