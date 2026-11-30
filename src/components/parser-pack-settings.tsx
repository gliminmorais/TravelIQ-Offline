'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { installedParserPacks, loadParserPack, saveParserPacks } from '@/lib/pdf/parser-packs';
import { Card } from './ui';

export function ParserPackSettings() {
  const [packs, setPacks] = useState(installedParserPacks);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  async function install(file: File) {
    setBusy(true);
    try {
      const pack = await loadParserPack(file);
      const next = [pack, ...installedParserPacks().filter((item) => item.id !== pack.id)];
      saveParserPacks(next);
      setPacks(next);
      toast.success('Parser pack installed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not install the parser pack.');
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = '';
    }
  }

  function remove(id: string) {
    try {
      const next = installedParserPacks().filter((pack) => pack.id !== id);
      saveParserPacks(next);
      setPacks(next);
      toast.success('Parser pack removed');
    } catch {
      toast.error('Could not remove the parser pack.');
    }
  }

  return (
    <Card title="Parser packs" subtitle="Add ticket formats to this PC">
      <div className="setting-row">
        <div>
          <strong>Ticket PDF formats</strong>
          <small>Installed packs are used automatically when you import a matching ticket.</small>
        </div>
        <input
          ref={picker}
          hidden
          type="file"
          accept=".zip,application/zip"
          aria-label="Parser pack ZIP"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void install(file);
          }}
        />
        <button type="button" disabled={busy} onClick={() => picker.current?.click()}>
          Import parser pack
        </button>
      </div>
      {packs.map((pack) => (
        <div className="setting-row" key={pack.id}>
          <strong>{pack.name}</strong>
          <button
            type="button"
            disabled={busy}
            onClick={() => remove(pack.id)}
            aria-label={'Remove ' + pack.name}
          >
            Remove
          </button>
        </div>
      ))}
    </Card>
  );
}
