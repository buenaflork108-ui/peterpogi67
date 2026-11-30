const express = require('express');
const db = require('./db');
const { STYLISTS, checkDate, isFree, slotsFor, hourOf, CLOSE, nowPH } = require('./schedule');

const router = express.Router();
const CATEGORIES = ['K-Pop', 'Women', 'Men', 'Color', 'Treatment'];
const STATUSES = ['booked', 'done', 'cancelled', 'no-show'];
const MAX_PHOTO_LENGTH = 700000; // about 500 KB of JPEG, keeps each Firestore document under 1 MB

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
const text = (v) => (typeof v === 'string' ? v.trim() : '');

function badRequest(res, errors) {
  return res.status(400).json({ error: errors[0], errors });
}

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function requirePin(req, res, next) {
  const pin = process.env.ADMIN_PIN || '1234';
  if (req.get('x-admin-pin') !== pin) return res.status(401).json({ error: 'Wrong or missing staff PIN' });
  next();
}

// Hides customer contact details and the uploaded photo from public responses.
function publicBooking(b) {
  return {
    id: b.id, hairstyle: b.hairstyle, stylist: b.stylist, date: b.date, time: b.time,
    duration: b.duration, price: b.price, customer: b.customer, status: b.status,
  };
}

router.get('/hairstyles', wrap(async (_req, res) => {
  const data = await db.getHairstyles();
  res.status(200).json({ count: data.length, categories: CATEGORIES, stylists: STYLISTS, data });
}));

router.get('/hairstyles/:id', wrap(async (req, res) => {
  const style = await db.getHairstyle(req.params.id);
  if (!style) return res.status(404).json({ error: 'Hairstyle not found' });
  res.status(200).json({ data: style });
}));

router.post('/hairstyles', requirePin, wrap(async (req, res) => {
  const body = req.body || {};
  const errors = [];
  const name = text(body.name);
  const price = Number(body.price);
  const duration = Number(body.duration);
  const photo = text(body.photo);

  if (!name) errors.push('Name is required');
  else if (name.length > 50) errors.push('Name is too long (max 50 characters)');
  if (!CATEGORIES.includes(body.category)) errors.push('Pick a valid category');
  if (isBlank(body.price)) errors.push('Price is required');
  else if (!Number.isFinite(price) || price <= 0) errors.push('Price must be greater than 0');
  if (isBlank(body.duration)) errors.push('Duration is required');
  else if (!Number.isInteger(duration) || duration < 1 || duration > 4) errors.push('Duration must be 1 to 4 hours');
  if (!photo) errors.push('Photo URL is required');
  else if (!/^https:\/\/\S+$/.test(photo)) errors.push('Photo URL must start with https://');
  if (errors.length) return badRequest(res, errors);

  if (await db.findHairstyleByName(name)) {
    return res.status(409).json({ error: `${name} is already on the list` });
  }

  const saved = await db.addHairstyle({
    name,
    category: body.category,
    price: Math.round(price),
    duration,
    photo,
    description: text(body.description).slice(0, 120),
    credit: text(body.credit).slice(0, 80),
  });
  res.status(201).json({ data: saved });
}));

router.get('/slots', wrap(async (req, res) => {
  const { date, stylist, hairstyleId } = req.query;
  const dateError = checkDate(date);
  if (dateError) return badRequest(res, [dateError]);
  if (!STYLISTS.includes(stylist)) return badRequest(res, ['Pick a stylist']);

  let duration = 1;
  if (hairstyleId) {
    const style = await db.getHairstyle(String(hairstyleId));
    if (!style) return res.status(404).json({ error: 'Hairstyle not found' });
    duration = style.duration;
  }
  const bookings = await db.getBookings({ date, stylist });
  res.status(200).json({ date, stylist, duration, slots: slotsFor(date, duration, bookings) });
}));

router.post('/bookings', wrap(async (req, res) => {
  const body = req.body || {};
  const errors = [];
  const customer = text(body.customer);
  const mobile = text(body.mobile).replace(/[\s-]/g, '');
  const photo = text(body.photo);

  if (isBlank(body.hairstyleId)) errors.push('Choose a hairstyle');
  if (!STYLISTS.includes(body.stylist)) errors.push('Pick a stylist');
  const dateError = checkDate(body.date);
  if (dateError) errors.push(dateError);
  if (!/^\d{2}:00$/.test(text(body.time))) errors.push('Pick a time');
  if (!customer) errors.push('Name is required');
  else if (customer.length > 60) errors.push('Name is too long (max 60 characters)');
  if (!mobile) errors.push('Mobile number is required');
  else if (!/^(09|\+639)\d{9}$/.test(mobile)) errors.push('Mobile number should look like 09171234567');
  if (photo && !/^data:image\/(jpeg|png|webp);base64,/.test(photo)) errors.push('Reference photo must be a JPG, PNG or WEBP image');
  else if (photo.length > MAX_PHOTO_LENGTH) errors.push('Reference photo is too large');
  if (errors.length) return badRequest(res, errors);

  const style = await db.getHairstyle(String(body.hairstyleId));
  if (!style) return res.status(404).json({ error: 'Hairstyle not found' });

  const start = hourOf(body.time);
  const now = nowPH();
  if (start < 9 || start + style.duration > CLOSE) {
    return badRequest(res, [`${style.name} takes ${style.duration} hour(s) and must finish by 6:00 PM`]);
  }
  if (body.date === now.date && start <= now.hour) {
    return badRequest(res, ['That time has already passed']);
  }

  const booking = await db.createBooking({
    customer,
    mobile,
    stylist: body.stylist,
    date: body.date,
    time: body.time,
    hairstyleId: style.id,
    hairstyle: style.name,
    price: style.price,
    duration: style.duration,
    notes: text(body.notes).slice(0, 300),
    photo,
  }, (existing) => isFree(existing, body.time, style.duration));

  if (!booking) {
    return res.status(409).json({ error: `${body.stylist} is already booked at that time. Pick another slot.` });
  }
  res.status(201).json({ data: publicBooking(booking) });
}));

router.get('/bookings', requirePin, wrap(async (req, res) => {
  const { date } = req.query;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return badRequest(res, ['Date must be in YYYY-MM-DD format']);
  const list = await db.getBookings({ date });
  const data = list.map(({ photo, ...b }) => ({ ...b, hasPhoto: Boolean(photo) }));
  const active = data.filter((b) => b.status !== 'cancelled');
  res.status(200).json({
    count: data.length,
    summary: { active: active.length, expected: active.reduce((sum, b) => sum + b.price, 0) },
    data,
  });
}));

router.get('/bookings/:id', requirePin, wrap(async (req, res) => {
  const booking = await db.getBooking(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  res.status(200).json({ data: booking });
}));

router.post('/bookings/:id/status', requirePin, wrap(async (req, res) => {
  const value = req.body && req.body.status;
  if (!STATUSES.includes(value)) return badRequest(res, [`Status must be one of: ${STATUSES.join(', ')}`]);
  const booking = await db.setStatus(req.params.id, value);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const { photo, ...rest } = booking;
  res.status(200).json({ data: { ...rest, hasPhoto: Boolean(photo) } });
}));

module.exports = router;
