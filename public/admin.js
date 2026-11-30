const $ = (id) => document.getElementById(id);
const STATUSES = ['booked', 'done', 'cancelled', 'no-show'];
let pin = '';

const peso = (n) => '₱' + Number(n).toLocaleString('en-PH');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function todayPH() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function shiftDay(date, days) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function timeRange(time, duration) {
  const fmt = (h) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
  const h = Number(time.slice(0, 2));
  return `${fmt(h)} - ${fmt(h + duration)}`;
}

async function api(path, data, method) {
  const options = { method: method || (data ? 'POST' : 'GET'), headers: { 'x-admin-pin': pin } };
  if (data) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const res = await fetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showPinForm('Wrong PIN');
  }
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function showPinForm(error = '') {
  $('staff').hidden = true;
  $('pinForm').hidden = false;
  $('pinMsg').textContent = error;
  $('pin').focus();
}

async function getBookings() {
  const day = $('day').value;
  const res = await api('/api/bookings?date=' + day);
  $('daySummary').textContent = `${res.summary.active} appointment(s), expected ${peso(res.summary.expected)} (excluding cancelled)`;

  $('bookingRows').innerHTML = res.data.length
    ? res.data.map((b, i) => `
      <tr class="${b.status === 'cancelled' ? 'cancelled' : ''}" style="--i:${i}">
        <td>${timeRange(b.time, b.duration)}</td>
        <td>${esc(b.id)}</td>
        <td>${esc(b.customer)}</td>
        <td>${esc(b.mobile)}</td>
        <td>${esc(b.hairstyle)}</td>
        <td>${esc(b.stylist)}</td>
        <td class="num">${b.price ? peso(b.price) : 'At salon'}</td>
        <td>
          ${b.hasPhoto ? `<button type="button" class="plain" data-photo="${esc(b.id)}">View photo</button>` : ''}
          ${b.notes ? `<span class="note">${esc(b.notes)}</span>` : ''}
          ${!b.hasPhoto && !b.notes ? '<span class="muted">-</span>' : ''}
        </td>
        <td>
          <select data-status="${esc(b.id)}">
            ${STATUSES.map((s) => `<option ${s === b.status ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="9" class="muted">No appointments on this day</td></tr>';
}

async function getHairstyles() {
  const res = await fetch('/api/hairstyles').then((r) => r.json());
  if (!$('styleCategory').options.length) {
    $('styleCategory').innerHTML = res.categories.map((c) => `<option>${c}</option>`).join('');
  }
  $('styleRows').innerHTML = res.data.map((s, i) => `
    <tr style="--i:${i}">
      <td>${s.photo ? `<img class="thumb" src="${esc(s.photo)}" alt="" loading="lazy">` : '<span class="thumb thumb-empty"></span>'}</td>
      <td>${esc(s.name)}</td>
      <td>${esc(s.category)}</td>
      <td class="num">${s.custom ? 'At salon' : peso(s.price)}</td>
      <td class="num">${s.duration}</td>
    </tr>`).join('');
}

const initials = (name) => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const xIcon = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

async function getBarbers() {
  const res = await api('/api/stylists');
  $('barberList').innerHTML = res.data.map((b, i) => `
    <li style="--i:${i}">
      <span class="avatar">${esc(initials(b.name))}</span>
      <span>${esc(b.name)}</span>
      <button type="button" class="plain remove" data-remove="${esc(b.id)}" data-name="${esc(b.name)}" aria-label="Remove ${esc(b.name)}">${xIcon}</button>
    </li>`).join('');
}

async function getStatus() {
  const h = await fetch('/api/health').then((r) => r.json()).catch(() => null);
  $('dbStatus').textContent = h
    ? (h.database.engine === 'Cloud database' ? 'Online · Database connected' : 'Local test mode')
    : 'Server not reachable';
}

async function openStaff() {
  $('pinForm').hidden = true;
  $('staff').hidden = false;
  await Promise.all([getBookings(), getHairstyles(), getBarbers()]);
}

$('pinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  try {
    await openStaff();
    $('pin').value = '';
  } catch (err) {
    if (!$('pinForm').hidden) return;
    $('pinMsg').textContent = err.message;
  }
});

$('day').addEventListener('change', getBookings);
$('prevDay').addEventListener('click', () => { $('day').value = shiftDay($('day').value, -1); getBookings(); });
$('nextDay').addEventListener('click', () => { $('day').value = shiftDay($('day').value, 1); getBookings(); });
$('today').addEventListener('click', () => { $('day').value = todayPH(); getBookings(); });

$('bookingRows').addEventListener('change', async (e) => {
  const select = e.target.closest('select[data-status]');
  if (!select) return;
  try {
    await api(`/api/bookings/${select.dataset.status}/status`, { status: select.value });
    await getBookings();
  } catch (err) {
    alert(err.message);
  }
});

$('bookingRows').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-photo]');
  if (!btn) return;
  try {
    const res = await api('/api/bookings/' + btn.dataset.photo);
    $('dialogImg').src = res.data.photo;
    $('dialogNotes').textContent = `${res.data.customer} - ${res.data.hairstyle}` + (res.data.notes ? `. Notes: ${res.data.notes}` : '');
    $('photoDialog').showModal();
  } catch (err) {
    alert(err.message);
  }
});

$('barberForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const msg = $('barberMsg');
  try {
    const res = await api('/api/stylists', { name: form.name.value });
    msg.className = 'msg ok';
    msg.textContent = `Added ${res.data.name}`;
    form.reset();
    await getBarbers();
  } catch (err) {
    msg.className = 'msg err';
    msg.textContent = err.message;
  }
});

$('barberList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-remove]');
  if (!btn) return;
  if (!confirm(`Remove ${btn.dataset.name}? Their existing bookings stay, but customers can no longer pick them.`)) return;
  const msg = $('barberMsg');
  try {
    await api('/api/stylists/' + btn.dataset.remove, null, 'DELETE');
    msg.className = 'msg ok';
    msg.textContent = `Removed ${btn.dataset.name}`;
    await getBarbers();
  } catch (err) {
    msg.className = 'msg err';
    msg.textContent = err.message;
  }
});

$('styleForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const msg = $('styleMsg');
  try {
    const res = await api('/api/hairstyles', Object.fromEntries(new FormData(form)));
    msg.className = 'msg ok';
    msg.textContent = `Added ${res.data.name}`;
    form.reset();
    await getHairstyles();
  } catch (err) {
    msg.className = 'msg err';
    msg.textContent = err.message;
  }
});

$('day').value = todayPH();
getStatus();

// The PIN is asked every time the staff page opens; it is never saved in the browser.
showPinForm();

// If the browser restores this page from its back/forward cache, lock it again.
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  pin = '';
  $('pin').value = '';
  showPinForm();
});
