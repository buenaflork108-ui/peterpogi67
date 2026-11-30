const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const seed = require('./seed');
const { DEFAULT_STYLISTS } = require('./schedule');

// Firestore is used when a service account key is available (env var or serviceAccountKey.json).
// Without one, data is kept in memory so the app can still be run locally.
let firestore = null;
let projectId = null;
const mem = { hairstyles: [], bookings: [], stylists: [] };

function loadKey() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    // Accept the JSON as-is or base64 encoded (easier to paste into some dashboards).
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    return JSON.parse(text);
  }
  const file = path.join(__dirname, '..', 'serviceAccountKey.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  return null;
}

async function connect() {
  const key = loadKey();
  if (key) {
    initializeApp({ credential: cert(key) });
    firestore = getFirestore();
    projectId = key.project_id;
    await firestore.collection('hairstyles').limit(1).get();
    console.log('Connected to Firestore, project:', projectId);
  } else {
    console.warn('No Firebase key found, using in-memory data (resets on restart)');
  }

  // First run: add the starting barbers. Removed barbers stay in the database (inactive), so this only runs once.
  const anyStylist = firestore
    ? !(await firestore.collection('stylists').limit(1).get()).empty
    : mem.stylists.length > 0;
  if (!anyStylist) {
    for (const name of DEFAULT_STYLISTS) await addStylist(name);
    console.log('Added starting barbers');
  }

  if ((await getHairstyles()).length === 0) {
    await seed({ addHairstyle, createBooking });
    console.log('Loaded sample hairstyles and bookings');
  } else {
    const added = await seed.addMissingStyles({ findHairstyleByName, addHairstyle });
    if (added) console.log(`Added ${added} missing hairstyle(s)`);
  }
}

function status() {
  return firestore
    ? { engine: 'Cloud database', connected: true }
    : { engine: 'Local memory', connected: true };
}

const validId = (id) => typeof id === 'string' && id.length > 0 && id.length < 100 && !id.includes('/');
const withId = (doc) => (doc.exists ? { id: doc.id, ...doc.data() } : null);

function newRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (const b of crypto.randomBytes(5)) code += chars[b % chars.length];
  return 'MH-' + code;
}

async function getHairstyles() {
  let list;
  if (firestore) {
    const snap = await firestore.collection('hairstyles').get();
    list = snap.docs.map(withId);
  } else {
    list = [...mem.hairstyles];
  }
  return list.sort((a, b) => a.category.localeCompare(b.category) || a.price - b.price);
}

async function getHairstyle(id) {
  if (!validId(id)) return null;
  if (firestore) return withId(await firestore.collection('hairstyles').doc(id).get());
  return mem.hairstyles.find((h) => h.id === id) || null;
}

async function findHairstyleByName(name) {
  const all = await getHairstyles();
  return all.find((h) => h.name.toLowerCase() === name.toLowerCase()) || null;
}

async function addHairstyle(data) {
  const item = { ...data, createdAt: new Date().toISOString() };
  if (firestore) {
    const ref = await firestore.collection('hairstyles').add(item);
    return { id: ref.id, ...item };
  }
  const saved = { id: crypto.randomBytes(10).toString('hex'), ...item };
  mem.hairstyles.push(saved);
  return saved;
}

async function getBookings({ date, stylist } = {}) {
  let list;
  if (firestore) {
    let query = firestore.collection('bookings');
    if (date) query = query.where('date', '==', date);
    if (stylist) query = query.where('stylist', '==', stylist);
    if (!date && !stylist) query = query.orderBy('createdAt', 'desc').limit(100);
    const snap = await query.get();
    list = snap.docs.map(withId);
  } else {
    list = mem.bookings.filter((b) => (!date || b.date === date) && (!stylist || b.stylist === stylist));
  }
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

async function getBooking(id) {
  if (!validId(id)) return null;
  if (firestore) return withId(await firestore.collection('bookings').doc(id).get());
  return mem.bookings.find((b) => b.id === id) || null;
}

// Saves the booking only if isFree(existing bookings of that stylist on that date) returns true.
// In Firestore this runs in a transaction so two customers can't take the same slot.
// Returns null if the slot was taken.
async function createBooking(data, isFree = () => true) {
  const booking = { ...data, status: 'booked', createdAt: new Date().toISOString() };

  if (!firestore) {
    const existing = mem.bookings.filter((b) => b.date === data.date && b.stylist === data.stylist);
    if (!isFree(existing)) return null;
    const saved = { id: newRef(), ...booking };
    mem.bookings.push(saved);
    return saved;
  }

  const col = firestore.collection('bookings');
  return firestore.runTransaction(async (tx) => {
    const snap = await tx.get(col.where('date', '==', data.date).where('stylist', '==', data.stylist));
    if (!isFree(snap.docs.map(withId))) return null;
    const ref = col.doc(newRef());
    tx.create(ref, booking);
    return { id: ref.id, ...booking };
  });
}

async function setStatus(id, value) {
  if (!validId(id)) return null;
  if (firestore) {
    const ref = firestore.collection('bookings').doc(id);
    if (!(await ref.get()).exists) return null;
    await ref.update({ status: value, updatedAt: new Date().toISOString() });
    return withId(await ref.get());
  }
  const booking = mem.bookings.find((b) => b.id === id);
  if (!booking) return null;
  booking.status = value;
  booking.updatedAt = new Date().toISOString();
  return booking;
}

// ---------- Barbers (stored in the "stylists" collection) ----------

async function getStylists() {
  let list;
  if (firestore) {
    const snap = await firestore.collection('stylists').where('active', '==', true).get();
    list = snap.docs.map(withId);
  } else {
    list = mem.stylists.filter((s) => s.active);
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

async function addStylist(name) {
  const item = { name, active: true, createdAt: new Date().toISOString() };
  if (firestore) {
    const ref = await firestore.collection('stylists').add(item);
    return { id: ref.id, ...item };
  }
  const saved = { id: crypto.randomBytes(10).toString('hex'), ...item };
  mem.stylists.push(saved);
  return saved;
}

// Marks a barber inactive instead of deleting, so their past bookings still make sense.
async function removeStylist(id) {
  if (!validId(id)) return null;
  if (firestore) {
    const ref = firestore.collection('stylists').doc(id);
    const doc = await ref.get();
    if (!doc.exists || !doc.data().active) return null;
    await ref.update({ active: false, removedAt: new Date().toISOString() });
    return { id, ...doc.data(), active: false };
  }
  const s = mem.stylists.find((x) => x.id === id && x.active);
  if (!s) return null;
  s.active = false;
  return s;
}

module.exports = {
  getStylists, addStylist, removeStylist,
  connect, status, getHairstyles, getHairstyle, findHairstyleByName, addHairstyle,
  getBookings, getBooking, createBooking, setStatus,
};
