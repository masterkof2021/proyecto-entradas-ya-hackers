import { editorialEvents } from '../shared/editorial-events.ts';
import { connect, transaction } from '../shared/db.ts';

// El lanzador obtiene el ID localmente; este seed no necesita contrasenas ni login HTTP.
const organizerId = process.env.SEED_ORGANIZER_ID;
if (!organizerId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizerId)) {
  throw new Error('Falta SEED_ORGANIZER_ID o no es un UUID valido. Ejecuta el seed desde el lanzador Docker.');
}
const pool = connect();
try {
  await transaction(pool, async db => {
    for (const event of editorialEvents) {
      const result = await db.query(`INSERT INTO events (id,organizer_id,name,date,venue,image_url,description,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'published') ON CONFLICT (id) DO NOTHING`,
        [event.id, organizerId, event.name, event.date, event.venue,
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
