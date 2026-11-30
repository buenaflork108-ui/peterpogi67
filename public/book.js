const $ = (id) => document.getElementById(id);
const state = { styles: [], category: '', styleId: '', time: '', photo: '' };

const peso = (n) => '₱' + Number(n).toLocaleString('en-PH');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hours = (n) => (n === 1 ? '1 hr' : `${n} hrs`);

// Today's date in Philippine time, as YYYY-MM-DD.
function todayPH() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function formatDate(date) {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

async function api(path, data) {
  const options = data
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
    : {};
  const res = await fetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

const selectedStyle = () => state.styles.find((s) => s.id === state.styleId);

async function getHairstyles() {
  const res = await api('/api/hairstyles');
  // K-Pop first, featured looks at the front of their group, then by price.
  const order = (c) => res.categories.indexOf(c);
  state.styles = res.data.sort((a, b) => order(a.category) - order(b.category)
    || (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.price - b.price);
  $('tabs').innerHTML = ['', ...res.categories]
    .map((c) => `<button type="button" data-cat="${c}" class="${c === state.category ? 'on' : ''}">${c || 'All'}</button>`)
    .join('');
  $('stylist').innerHTML = res.stylists.map((s) => `<option>${esc(s)}</option>`).join('');
  renderStyles();
}

function renderStyles() {
  const list = state.styles.filter((s) => !state.category || s.category === state.category);
  $('styles').innerHTML = list.length
    ? list.map((s, i) => `
      <button type="button" class="style ${s.id === state.styleId ? 'on' : ''}" data-id="${s.id}" style="--i:${i}">
        <span class="img-wrap">
          <img src="${esc(s.photo)}" alt="${esc(s.name)}" loading="lazy">
          ${s.category === 'K-Pop' ? '<span class="tag">K-Pop</span>' : ''}
          <span class="check"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>
        </span>
        <span class="style-info">
          <span class="style-name">${esc(s.name)}</span>
          <span class="style-meta">${peso(s.price)} &middot; ${hours(s.duration)}</span>
          ${s.description ? `<span class="style-desc">${esc(s.description)}</span>` : ''}
          ${s.credit ? `<span class="credit">Photo: ${esc(s.credit)}</span>` : ''}
        </span>
      </button>`).join('')
    : '<p class="muted">No hairstyles in this category</p>';
}

async function getSlots() {
  state.time = '';
  const style = selectedStyle();
  const date = $('date').value;
  if (!style) {
    $('slotNote').textContent = 'Choose a hairstyle first to see open times.';
    $('slots').innerHTML = '';
    return updateSummary();
  }
  if (!date) {
    $('slotNote').textContent = 'Pick a date.';
    $('slots').innerHTML = '';
    return updateSummary();
  }

  const params = new URLSearchParams({ date, stylist: $('stylist').value, hairstyleId: style.id });
  try {
    const res = await api('/api/slots?' + params);
    const open = res.slots.filter((s) => s.available).length;
    $('slotNote').textContent = open
      ? `${style.name} takes ${hours(style.duration)}. Crossed-out times are taken.`
      : 'No open times for this stylist on this day. Try another date or stylist.';
    $('slots').innerHTML = res.slots
      .map((s, i) => `<button type="button" data-time="${s.time}" style="--i:${i}" ${s.available ? '' : 'disabled'}>${s.label}</button>`)
      .join('');
  } catch (err) {
    $('slotNote').textContent = err.message;
    $('slots').innerHTML = '';
  }
  updateSummary();
}

// Sets a summary value and gives it a little bounce when it changes.
function setSum(id, value) {
  const el = $(id);
  if (el.textContent === value) return;
  el.textContent = value;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

function updateSummary() {
  const style = selectedStyle();
  const date = $('date').value;
  setSum('sumStyle', style ? style.name : '-');
  setSum('sumStylist', $('stylist').value || '-');
  setSum('sumDate', date ? formatDate(date) : '-');
  setSum('sumTime', state.time
    ? $('slots').querySelector(`[data-time="${state.time}"]`).textContent
    : '-');
  setSum('sumPrice', style ? peso(style.price) : '-');
}

// Shrinks the photo before upload so it fits in one database record.
function resizePhoto(file, maxSize = 700) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error("Couldn't read that image"));
    img.src = URL.createObjectURL(file);
  });
}

$('tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  state.category = btn.dataset.cat;
  $('tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
  renderStyles();
});

$('styles').addEventListener('click', (e) => {
  const btn = e.target.closest('.style');
  if (!btn) return;
  state.styleId = btn.dataset.id;
  $('styles').querySelectorAll('.style').forEach((b) => b.classList.toggle('on', b === btn));
  getSlots();
});

$('slots').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || btn.disabled) return;
  state.time = btn.dataset.time;
  $('slots').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
  updateSummary();
});

$('date').addEventListener('change', getSlots);
$('stylist').addEventListener('change', getSlots);

$('photoInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    $('msg').className = 'msg err';
    $('msg').textContent = 'Photo is too large (max 15 MB)';
    e.target.value = '';
    return;
  }
  try {
    state.photo = await resizePhoto(file);
    $('previewImg').src = state.photo;
    $('preview').hidden = false;
  } catch (err) {
    $('msg').className = 'msg err';
    $('msg').textContent = err.message;
  }
});

$('removePhoto').addEventListener('click', () => {
  state.photo = '';
  $('photoInput').value = '';
  $('preview').hidden = true;
});

$('bookBtn').addEventListener('click', async () => {
  const msg = $('msg');
  const form = $('details');
  if (!state.styleId) return showError('Choose a hairstyle');
  if (!state.time) return showError('Pick a time');

  const btn = $('bookBtn');
  btn.disabled = true;
  msg.className = 'msg';
  msg.textContent = 'Saving...';
  try {
    const res = await api('/api/bookings', {
      hairstyleId: state.styleId,
      stylist: $('stylist').value,
      date: $('date').value,
      time: state.time,
      customer: form.customer.value,
      mobile: form.mobile.value,
      notes: form.notes.value,
      photo: state.photo,
    });
    showConfirmation(res.data);
  } catch (err) {
    showError(err.message);
    if (err.message.includes('already booked')) getSlots();
  } finally {
    btn.disabled = false;
  }

  function showError(text) {
    msg.className = 'msg err';
    msg.textContent = text;
  }
});

function showConfirmation(b) {
  $('summary').innerHTML = `
    <svg class="done-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg>
    <h2>You're booked!</h2>
    <p class="small muted">Reference number</p>
    <p class="ref">${esc(b.id)}</p>
    <dl>
      <dt>Name</dt><dd>${esc(b.customer)}</dd>
      <dt>Hairstyle</dt><dd>${esc(b.hairstyle)}</dd>
      <dt>Stylist</dt><dd>${esc(b.stylist)}</dd>
      <dt>Date</dt><dd>${formatDate(b.date)}</dd>
      <dt>Time</dt><dd>${$('sumTime').textContent}</dd>
      <dt>Price</dt><dd>${peso(b.price)}</dd>
    </dl>
    <p class="small muted">Please arrive 10 minutes early. Show this reference number at the counter.</p>
    <button type="button" onclick="location.reload()">Book Another</button>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('date').min = todayPH();
$('date').value = todayPH();
getHairstyles().then(updateSummary).catch((err) => {
  $('styles').innerHTML = `<p class="msg err">Could not load hairstyles: ${esc(err.message)}</p>`;
});
