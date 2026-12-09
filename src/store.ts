import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { initialState, stateSchema, withBundledCatalog,type State } from './model';

let database: DatabaseSync | undefined;
function db(){
  if(database) return database;
  const path=resolve(process.env.GROWTREE_DB || '.data/growtree.sqlite');
  mkdirSync(dirname(path),{recursive:true});
  const connection=new DatabaseSync(path);
  connection.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL)');
  connection.prepare('INSERT OR IGNORE INTO workspace VALUES (1, 0, ?)').run(JSON.stringify(initialState));
  database=connection;
  return connection;
}
export function readState():State{
  const row=db().prepare('SELECT payload FROM workspace WHERE id=1').get();
  return withBundledCatalog(stateSchema.parse(JSON.parse(String(row?.payload))));
}
export class Conflict extends Error {}
export function saveState(revision:number,update:(current:State)=>State){
  const connection=db();
  connection.exec('BEGIN IMMEDIATE');
  try {
    const current=readState();
    if(current.revision!==revision) throw new Conflict('Workspace changed. Reload and retry.');
    const next=withBundledCatalog(stateSchema.parse({...update(current),revision:revision+1}));
    connection.prepare('UPDATE workspace SET revision=?, payload=? WHERE id=1').run(next.revision,JSON.stringify(next));
    connection.exec('COMMIT');
    return next;
  } catch(error){connection.exec('ROLLBACK');throw error}
}
