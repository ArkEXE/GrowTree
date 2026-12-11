'use client';

import type { State } from '@/domain/model';
import { download } from '@/shared/ui';
import { exportFarms } from '@/storage/transfers';

export type ImportKind = 'restore' | 'catalog' | 'farms' | 'quotes';

export function Settings({
  state,
  storageReady,
  load,
}: {
  state: State;
  storageReady: boolean;
  load: (file: File | undefined, kind: ImportKind) => Promise<void>;
}) {
  return (
    <section className="panel stack">
      <h2>Backups & transfers</h2>
      <p>
        GrowTree saves this workspace to your browser profile on this site. Export a JSON backup before
        clearing site data or moving to another browser or device.
      </p>
      <div className="actions">
        <button
          className="btn primary"
          disabled={!storageReady}
          onClick={() => download('growtree-backup.json', JSON.stringify(state, null, 2))}
        >
          Export full backup
        </button>
        <button
          className="btn"
          onClick={() => download('growtree-farms.csv', exportFarms(state), 'text/csv')}
        >
          Export farms CSV
        </button>
        <button
          className="btn"
          onClick={() => download('growtree-catalog.json', JSON.stringify(state.items, null, 2))}
        >
          Export catalog
        </button>
      </div>
      <div className="form-grid">
        {(
          [
            ['Restore workspace backup', 'restore'],
            ['Import farm CSV', 'farms'],
            ['Merge versioned catalog JSON', 'catalog'],
          ] as const
        ).map(([label, kind]) => (
          <label key={kind}>
            {label}
            <input
              type="file"
              accept={kind === 'farms' ? '.csv' : '.json'}
              onChange={(e) => {
                void load(e.target.files?.[0], kind);
                e.target.value = '';
              }}
            />
          </label>
        ))}
      </div>
      <p>
        Restore accepts backups from both the browser and the previous SQLite app. Use the exported CSV
        headers for bulk registration. Catalog imports merge by stable record ID.
      </p>
    </section>
  );
}
