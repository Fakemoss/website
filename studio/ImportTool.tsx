// Outil à usage unique : charge les textes du site dans Sanity, sans jamais écraser un contenu existant.
import { useEffect, useState } from 'react';
import { useClient } from 'sanity';
import { documents } from './documents';

export function ImportTool() {
  const client = useClient({ apiVersion: '2026-12-01' });
  const [missing, setMissing] = useState<string[] | null>(null);
  const [message, setMessage] = useState('Vérification…');

  const check = async () => {
    const found = await client.fetch<string[]>('*[_id in $ids]._id', { ids: documents.map((d) => d._id) });
    const rest = documents.map((d) => d._id).filter((id) => !found.includes(id));
    setMissing(rest);
    setMessage(rest.length ? `${rest.length} contenus à charger.` : 'Tous les textes sont déjà dans Sanity.');
  };
  const fail = (e: unknown) => setMessage(`Erreur : ${e instanceof Error ? e.message : String(e)}`);

  useEffect(() => { check().catch(fail); }, []);

  const load = async () => {
    setMissing(null);
    setMessage('Chargement…');
    try {
      const transaction = client.transaction();
      documents.filter((d) => missing?.includes(d._id)).forEach((d) => transaction.createIfNotExists(d));
      await transaction.commit();
      await check();
    } catch (e) { fail(e); }
  };

  return (
    <div style={{ padding: 32, fontFamily: 'inherit', color: 'var(--card-fg-color)' }}>
      <h1 style={{ fontSize: 22, margin: '0 0 12px' }}>Charger les textes du site</h1>
      <p role="status" style={{ margin: '0 0 20px' }}>{message}</p>
      {!!missing?.length && <button type="button" onClick={load} style={{ font: 'inherit', padding: '12px 18px', cursor: 'pointer' }}>Charger les textes</button>}
    </div>
  );
}
