import { editorialEvents } from '../shared/editorial-events.ts';
import { connect, transaction } from '../shared/db.ts';

const login = await fetch('http://auth:3001/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'organizador@example.test', password: 'demo-entradasya' }),
  signal: AbortSignal.timeout(5000),
});
if (!login.ok) throw new Error('No se pudo obtener el organizador de demostracion.');
const { user } = await login.json();
const pool = connect();
try {
  await transaction(pool, async db => {
    for (const event of editorialEvents) {
      const result = await db.query(`INSERT INTO events (id,organizer_id,name,date,venue,image_url,description,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'published') ON CONFLICT (id) DO NOTHING`,
        [event.id, user.id, event.name, event.date, event.venue,
          `${process.env.WEB_BASE_URL}/eventos-demo/${event.image}`, event.description]);
      if (!result.rowCount) continue;
      for (const [index, name] of ['General', 'Preferencia'].entries()) {
        await db.query('INSERT INTO sectors (event_id,name,unit_price_minor,capacity) VALUES ($1,$2,$3,$4)',
          [event.id, name, event.prices[index], index === 0 ? 250 : 80]);
      }
    }
  });
  console.log('Nueve eventos de demostracion disponibles; seed repetible.');
} finally { await pool.end(); }
