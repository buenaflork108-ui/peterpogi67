// Usage:
//   npm run test:api
//   npm run test:api -- https://your-app.onrender.com 1234      (URL, then staff PIN)
const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const PIN = process.argv[3] || process.env.ADMIN_PIN || '1234';
let passed = 0;
let failed = 0;

async function check(label, method, path, body, expected, test, headers = {}) {
  const options = { method, headers: { ...headers } };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(BASE + path, options);
  const json = await res.json().catch(() => null);
  const ok = res.status === expected && (!test || test(json));
  ok ? passed++ : failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${res.status}  ${method} ${path.slice(0, 60)}  - ${label}`);
  if (!ok) console.log('      expected', expected, 'got', JSON.stringify(json));
  return json;
}

const staff = { 'x-admin-pin': PIN };

function nextWorkday(daysAhead) {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  d.setUTCDate(d.getUTCDate() + daysAhead);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function nextSunday() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 0);
  return d.toISOString().slice(0, 10);
}

(async () => {
  console.log('Testing', BASE, '\n');
  await check('health', 'GET', '/api/health', undefined, 200);

  const styles = await check('list hairstyles', 'GET', '/api/hairstyles', undefined, 200,
    (j) => j.data.length > 0 && j.data.every((s) => s.photo));
  const style = styles.data.find((s) => s.duration === 1);
  const stylist = styles.stylists[0];
  const date = nextWorkday(7);

  const slots = await check('open slots', 'GET',
    `/api/slots?date=${date}&stylist=${encodeURIComponent(stylist)}&hairstyleId=${style.id}`, undefined, 200,
    (j) => j.slots.length === 9);
  const open = slots.slots.find((s) => s.available);

  const booking = {
    hairstyleId: style.id, stylist, date, time: open.time,
    customer: 'Test Customer', mobile: '09171234567', notes: 'API test',
  };
  const created = await check('create booking', 'POST', '/api/bookings', booking, 201,
    (j) => j.data.id.startsWith('MH-') && j.data.price === style.price && !('mobile' in j.data));

  await check('same slot again', 'POST', '/api/bookings', booking, 409);
  await check('missing fields', 'POST', '/api/bookings', {}, 400, (j) => j.errors.length >= 5);
  await check('bad mobile number', 'POST', '/api/bookings', { ...booking, mobile: '12345' }, 400,
    (j) => j.error.startsWith('Mobile number'));
  await check('sunday', 'POST', '/api/bookings', { ...booking, date: nextSunday() }, 400,
    (j) => j.error === 'The salon is closed on Sundays');
  await check('past date', 'POST', '/api/bookings', { ...booking, date: '2020-01-06' }, 400);
  await check('unknown hairstyle', 'POST', '/api/bookings', { ...booking, hairstyleId: 'nope', time: '17:00' }, 404);

  await check('bookings without PIN', 'GET', `/api/bookings?date=${date}`, undefined, 401);
  await check('bookings with PIN', 'GET', `/api/bookings?date=${date}`, undefined, 200,
    (j) => j.data.some((b) => b.id === created.data.id), staff);
  await check('one booking', 'GET', `/api/bookings/${created.data.id}`, undefined, 200,
    (j) => j.data.mobile === '09171234567', staff);
  await check('unknown booking', 'GET', '/api/bookings/MH-XXXXX', undefined, 404, null, staff);
  await check('cancel booking', 'POST', `/api/bookings/${created.data.id}/status`, { status: 'cancelled' }, 200,
    (j) => j.data.status === 'cancelled', staff);
  await check('bad status', 'POST', `/api/bookings/${created.data.id}/status`, { status: 'maybe' }, 400, null, staff);

  await check('add hairstyle', 'POST', '/api/hairstyles', {
    name: 'Test Style ' + Date.now(), category: 'Men', price: 180, duration: 1,
    photo: style.photo,
  }, 201, (j) => j.data.id, staff);
  await check('invalid hairstyle', 'POST', '/api/hairstyles', { name: '', price: -1 }, 400,
    (j) => j.errors.length === 5, staff);
  await check('invalid JSON', 'POST', '/api/bookings', '{"customer":', 400);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Could not run tests:', err.message);
  process.exit(1);
});
