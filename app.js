let data = getStore();
let state = {
  destination: '', hotel: '', days: 0, adults: 2, children: 0, rooms: 1,
  city: '', startDate: '', transport: '', experiences: [], childAges: [],
  designed: false, leadKey: '', selectedHotelName: '', selectedRoomName: ''
};

const AUTH_USERS_KEY = 'tdp_users';
const AUTH_SESSION_KEY = 'tdp_current_user';
let currentUser = getCurrentUser();

const imgFallback = 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
const digits = value => String(value || '').replace(/\D/g, '');

function money(n) {
  return `${data.settings?.currency || 'PKR'} ${Number(n || 0).toLocaleString()}`;
}
function active(list) {
  return (list || []).filter(x => x.active !== false);
}
function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
}
function isPhone(v) {
  return digits(v).length >= 10;
}
function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch { return fallback; }
}
function getUsers() { return readJson(AUTH_USERS_KEY, []); }
function setUsers(users) { localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users)); }
function getCurrentUser() { return readJson(AUTH_SESSION_KEY, null); }
function setCurrentUser(user) {
  if (user) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
  else localStorage.removeItem(AUTH_SESSION_KEY);
  currentUser = user;
  renderAuthState();
}
function userSafe(user) {
  return user ? { name: user.name, email: user.email, phone: user.phone } : null;
}
function childAgesFilled() {
  return state.children === 0 || (state.childAges.length === state.children && state.childAges.every(Boolean));
}
function requiredFilled() {
  return Boolean(
    state.startDate && state.city && state.destination &&
    state.days && state.hotel && state.transport &&
    state.adults >= 1 && state.rooms >= 1 && childAgesFilled()
  );
}
function getWhatsappUrl() {
  const phone = digits(data.settings?.whatsapp || '+923703049245') || '923703049245';
  const msg = [
    `Hello ${data.settings?.company || 'Tours De Pakistn'}, I want to plan a trip.`,
    `Name: ${currentUser?.name || '-'}`,
    `Phone: ${currentUser?.phone || '-'}`,
    `Email: ${currentUser?.email || '-'}`, 
    `Trip: ${state.days || '-'} days in ${state.destination || '-'} from ${state.city || '-'}`,
    `Date: ${state.startDate || '-'}`,
    `Guests: ${state.adults} adults${state.children ? `, ${state.children} children (${state.childAges.join(', ')})` : ''}`,
    `Rooms: ${state.rooms}`,
    `Hotel Category: ${state.hotel || '-'}`,
    `Transport: ${state.transport || '-'}`
  ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

// Populate selects — hotel categories always shown, transports always shown
function durationOptions(destination) {
  const rows = active(data.tours || []).filter(t => !destination || t.destination === destination);
  const days = [...new Set(rows.map(t => Number(t.days)).filter(Boolean))].sort((a, b) => a - b);
  return days.length ? days : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
}

function renderDayOptions(destination, selected = '') {
  $('days').innerHTML = '<option value="">Select duration</option>' +
    durationOptions(destination).map(day =>
      `<option value="${day}" ${Number(selected) === day ? 'selected' : ''}>${day} Days</option>`
    ).join('');
}

function initSelects() {
  $('city').innerHTML = '<option value="">Select starting point</option>' +
    active(data.startPoints || []).map(s => `<option>${esc(s.name)}</option>`).join('');

  $('destination').innerHTML = '<option value="">Select destination</option>' +
    active(data.destinations).map(d => `<option>${esc(d.name)}</option>`).join('');

  renderDayOptions('');

  // Hotel categories only. Pricing is shown on actual hotel/room cards to avoid mixed prices.
  $('hotel').innerHTML = '<option value="">Select hotel category</option>' +
    (data.hotelCategories || []).map(h => `<option value="${esc(h.name)}">${esc(h.name)}</option>`).join('');

  $('transport').innerHTML = '<option value="">Select vehicle</option>' +
    active(data.transports).map(t => `<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('');
}

function renderChildAges() {
  const wrap = $('childAges');
  if (!state.children) {
    state.childAges = [];
    wrap.innerHTML = '';
    return;
  }
  state.childAges = state.childAges.slice(0, state.children);
  while (state.childAges.length < state.children) state.childAges.push('');
  wrap.innerHTML = `<label>Child Ages *</label><div>${
    Array.from({ length: state.children }, (_, i) =>
      `<select data-child-age="${i}"><option value="">Age</option>${
        Array.from({ length: 12 }, (_, a) => {
          const age = `${a + 1} yrs`;
          return `<option ${state.childAges[i] === age ? 'selected' : ''}>${age}</option>`;
        }).join('')
      }</select>`
    ).join('')
  }</div>`;
}

function matchingHotels() {
  if (!state.destination || !state.hotel) return [];
  return active(data.hotels || []).filter(h =>
    h.destination === state.destination &&
    h.category === state.hotel
  );
}

function selectedHotel() {
  const hotels = matchingHotels();
  return hotels.find(h => h.name === state.selectedHotelName) || hotels[0] || null;
}

function selectedRoom(hotel = selectedHotel()) {
  const rooms = hotel?.rooms || [];
  return rooms.find(r => r.name === state.selectedRoomName) || rooms[0] || null;
}

function selectedTransport() {
  return active(data.transports || []).find(t => t.name === state.transport) || null;
}

function selectedTour() {
  const tours = active(data.tours || []).filter(t =>
    t.destination === state.destination &&
    Number(t.days) === state.days &&
    (!state.hotel || t.style === state.hotel)
  );
  return tours.find(t => !state.city || t.startPoint === state.city) || tours[0] || null;
}

function renderSelectionPreviews() {
  const hotelWrap = $('hotelPreview');
  const transportWrap = $('transportPreview');
  const hotels = matchingHotels();
  const chosenHotel = selectedHotel();
  const chosenRoom = selectedRoom(chosenHotel);
  const vehicles = active(data.transports || []);
  const vehicle = selectedTransport();

  if (!hotelWrap || !transportWrap) return;

  hotelWrap.innerHTML = hotels.length ? `
    <div class="choiceGrid hotelChoices">
      ${hotels.slice(0, 4).map(h => {
        const room = selectedRoom(h);
        const activeCls = chosenHotel?.id === h.id ? 'active' : '';
        return `<button class="choiceCard ${activeCls}" type="button" data-hotel-choice="${Number(h.id)}">
          <img src="${esc(h.image || imgFallback)}" alt="${esc(h.name)}">
          <span><b>${esc(h.name)}</b><small>${esc(room?.name || 'Best available room')} - ${money(room?.price || h.price)} / night</small></span>
        </button>`;
      }).join('')}
      ${chosenHotel ? `<div class="roomChoiceStrip">
        ${(chosenHotel.rooms || []).slice(0, 6).map(room => `
          <button class="${chosenRoom?.name === room.name ? 'active' : ''}" type="button" data-room-choice="${esc(room.name)}">
            ${esc(room.name)} <small>${money(room.price)}</small>
          </button>
        `).join('') || '<span class="muted">Room details will be confirmed by our team.</span>'}
      </div>` : ''}
    </div>
  ` : '<div class="emptySelect cleanEmpty">Select destination and hotel category to see hotels.</div>';

  const selectedLabel = vehicle
    ? `<span><b>${esc(vehicle.name)}</b><small>${Number(vehicle.seats || 0)} seats - ${money(vehicle.pricePerDay)} / day</small></span>`
    : `<span><b>Select vehicle</b><small>Choose transport for this trip</small></span>`;

  transportWrap.innerHTML = vehicles.length ? `
    <div class="vehicleDropdown" data-vehicle-dropdown>
      <button class="vehicleTrigger ${vehicle ? 'selected' : ''}" type="button" data-vehicle-toggle aria-expanded="false">
        ${selectedLabel}
        <em>v</em>
      </button>
      <div class="vehicleMenu hidden">
        ${vehicles.map(t => {
          const activeCls = vehicle?.name === t.name ? 'active' : '';
          return `<button class="vehicleOption ${activeCls}" type="button" data-transport-choice="${esc(t.name)}">
            <img src="${esc(t.image || imgFallback)}" alt="${esc(t.name)}">
            <span><b>${esc(t.name)}</b><small>${Number(t.seats || 0)} seats - ${money(t.pricePerDay)} / day</small></span>
          </button>`;
        }).join('')}
      </div>
    </div>
  ` : '<div class="emptySelect cleanEmpty">Vehicle options are not available.</div>';
}
function renderExperiences() {
  const places = active(data.activities).filter(a => state.destination && a.destination === state.destination);
  const visiblePlaces = places.slice(0, 12);
  $('expGrid').innerHTML = visiblePlaces.map(a =>
    `<div class="exp placeCard">
      <img src="${esc(a.image || imgFallback)}" alt="${esc(a.name)}">
      <h3>${esc(a.name)}</h3>
    </div>`
  ).join('') || '<p>Places covered will appear after selecting a destination.</p>';
}

function renderItinerary() {
  if (!state.destination || !state.days) { $('itineraryList').innerHTML = ''; return; }
  const dest = data.destinations.find(d => d.name === state.destination);
  const image = dest?.image || imgFallback;
  const hotel = selectedHotel();
  const room = selectedRoom(hotel);
  const tour = selectedTour();
  const selectedStayLine = hotel ? `${hotel.name}${room ? ` - ${room.name}` : ''}` : '';

  const byDestination = (data.itineraries || [])
    .filter(x => String(x.destination).toLowerCase() === String(state.destination).toLowerCase());
  const exactTourRows = tour ? byDestination.filter(x => x.tourTitle === tour.title) : [];
  const sourceRows = exactTourRows.length ? exactTourRows : byDestination;

  const uniqueRows = [];
  const seenDays = new Set();
  sourceRows
    .slice()
    .sort((a, b) => Number(a.day) - Number(b.day) || Number(a.id || 0) - Number(b.id || 0))
    .forEach(row => {
      const day = Number(row.day);
      if (!day || seenDays.has(day)) return;
      seenDays.add(day);
      uniqueRows.push(row);
    });

  const activities = active(data.activities || [])
    .filter(a => String(a.destination).toLowerCase() === String(state.destination).toLowerCase())
    .map(a => a.name);
  const fallbacks = [
    `Departure from ${state.city || 'starting city'} and travel toward ${state.destination}`,
    activities[0] ? `Visit ${activities[0]} and nearby viewpoints` : `Sightseeing in ${state.destination}`,
    activities[1] ? `Explore ${activities[1]} with photography stops` : `Scenic valley excursion`,
    activities[2] ? `Visit ${activities[2]} and local market` : `Culture, food and leisure time`,
    activities[3] ? `Adventure day around ${activities[3]}` : `Nature walk and optional activities`,
    `Return journey to ${state.city || 'starting city'} and end of trip`
  ];

  const plan = [];
  for (let i = 1; i <= state.days; i++) {
    const row = uniqueRows.find(x => Number(x.day) === i);
    if (row) {
      plan.push(row);
    } else {
      const isLast = i === state.days;
      plan.push({
        day: i,
        title: isLast ? `${state.city || 'Return'} Departure` : `${state.destination} Experience`,
        image,
        time1: '09:00 AM',
        activity1: isLast ? fallbacks[fallbacks.length - 1] : fallbacks[Math.min(i - 1, fallbacks.length - 2)],
        time2: isLast ? '' : '02:00 PM',
        activity2: isLast ? '' : (activities[i] ? `Continue to ${activities[i]}` : 'Free time, meals and scenic stops'),
        time3: '',
        activity3: ''
      });
    }
  }

  $('itineraryList').innerHTML = plan.map(row => {
    const day = Number(row.day);
    const lines = [[row.time1, row.activity1], [row.time2, row.activity2], [row.time3, row.activity3]]
      .filter(x => x[1])
      .map(([time, activity]) => {
        const label = String(time || '').toLowerCase() === 'hotel' ? 'Hotel' : (time || 'Plan');
        const text = String(time || '').toLowerCase() === 'hotel' && selectedStayLine ? selectedStayLine : activity;
        return `<li><b>${esc(label)}</b><span>${esc(text)}</span></li>`;
      });
    if (!lines.some(line => line.includes('<b>Hotel</b>')) && selectedStayLine && day < state.days) {
      lines.push(`<li><b>Hotel</b><span>${esc(selectedStayLine)}</span></li>`);
    }
    return `<article class="dayCard">
      <div class="dayPhotoWrap"><img class="photo" src="${esc(row.image || image)}" alt="${esc(row.title || state.destination)}"></div>
      <div class="timeline">
        <span class="dayBadge">Day ${day}</span>
        <h3>${esc(row.title || `${state.destination} Experience`)}</h3>
        <ul>${lines.join('')}</ul>
      </div>
    </article>`;
  }).join('');

  $('changeOptions').innerHTML = `
    <div class="changePanel compact">
      <div><b>Selected stay</b><span>${hotel ? esc(hotel.name) : 'Hotel to be confirmed'}${room ? ` - ${esc(room.name)}` : ''}</span><button type="button" data-edit-trip>Change hotel / room</button></div>
      <div><b>Selected vehicle</b><span>${esc(state.transport || 'Transport to be confirmed')}</span><button type="button" data-edit-trip>Change vehicle</button></div>
    </div>
  `;
}

function updateLinks() {
  const url = getWhatsappUrl();
  if ($('navWhatsapp')) $('navWhatsapp').href = url;
  if ($('whatsappCta')) $('whatsappCta').href = url;
}

function calcPrice() {
  // Priority 1: exact matching tour in data, then adjust by selected real vehicle/hotel/guests.
  const baseTour = selectedTour();
  if (baseTour) {
    const transport = selectedTransport();
    const defaultTransport = active(data.transports || [])[0];
    const vehicleDelta = ((transport?.pricePerDay || defaultTransport?.pricePerDay || 0) - (defaultTransport?.pricePerDay || 0)) * state.days;
    const adultDelta = Math.max(0, state.adults - 1) * 3500 * state.days;
    const childDelta = Math.max(0, state.children) * 2200 * state.days;
    const roomDelta = Math.max(0, state.rooms - 1) * (selectedRoom()?.price || 10000) * state.days;
    return Math.max(0, Number(baseTour.price || 0) + vehicleDelta + adultDelta + childDelta + roomDelta);
  }

  // Priority 2: build from rates
  const category = (data.hotelCategories || []).find(h => h.name === state.hotel);
  const hotelRate = category?.multiplier || 12000;

  // Use cheapest matching real hotel as floor
  const chosenRoom = selectedRoom();
  const matchingHotels = active(data.hotels || []).filter(h => h.category === state.hotel && h.destination === state.destination);
  const hotelFloor = chosenRoom?.price || (matchingHotels.length ? Math.min(...matchingHotels.map(h => h.price)) : hotelRate);
  const effectiveHotelRate = Math.max(hotelFloor, hotelRate);

  const transport = (data.transports || []).find(t => t.name === state.transport);
  const transportRate = transport?.pricePerDay || 8000;

  // Per-person service cost (guide, meals, entry): PKR 4,000/day/person
  const perPersonRate = 4000;
  const totalPersons = state.adults + state.children;

  return ((effectiveHotelRate * state.rooms) + transportRate + (perPersonRate * totalPersons)) * state.days;
}

function update() {
  data = getStore();
  state.startDate     = $('startDate').value;
  state.city          = $('city').value;
  const previousDestination = state.destination;
  const previousHotel = state.hotel;
  state.destination   = $('destination').value;
  if (previousDestination !== state.destination) renderDayOptions(state.destination, $('days').value);
  state.days          = Number($('days').value || 0);
  state.hotel         = $('hotel').value;
  state.transport     = $('transport').value;
  if (previousDestination !== state.destination || previousHotel !== state.hotel) {
    state.selectedHotelName = '';
    state.selectedRoomName = '';
  }

  $('adultsVal').textContent   = state.adults;
  $('childrenVal').textContent = state.children;
  $('roomsVal').textContent    = state.rooms;

  const tags = [state.city, state.destination, state.days ? `${state.days}D` : '', state.hotel, state.transport].filter(Boolean);
  $('summaryTags').innerHTML = tags.length
    ? tags.map(x => `<span>${esc(x)}</span>`).join('')
    : '<span>Fill required fields to continue</span>';

  const valid = requiredFilled();
  $('designBtn').disabled = !valid;
  $('designBtn').textContent = !valid ? 'Complete Trip Details' : 'View Itinerary';
  if ($('availabilityBox')) {
    $('availabilityBox').innerHTML = valid
      ? '<b>Ready</b><span>Preview itinerary now. Booking will ask for sign in.</span>'
      : '<b>Step 1</b><span>Select all trip details to preview.</span>';
    $('availabilityBox').classList.toggle('ready', valid);
  }

  if (valid) {
    const total = calcPrice();
    const destObj = data.destinations.find(d => d.name === state.destination);
    $('previewTitle').textContent = `${state.days} Days ${state.destination} Trip`;
    $('previewMeta').textContent  = `${state.adults} Adult${state.adults > 1 ? 's' : ''}${state.children ? `, ${state.children} Children` : ''} | ${state.rooms} Room${state.rooms > 1 ? 's' : ''} | From ${state.city}`;
    $('price').textContent = money(total);
  }

  renderChildAges();
  renderExperiences();
  renderSelectionPreviews();
  updateLinks();
  if (state.designed) renderItinerary();
}

function toggleExp(id) {
  state.experiences = state.experiences.includes(id)
    ? state.experiences.filter(x => x !== id)
    : [...state.experiences, id];
  update();
}

async function saveLeadOnce() {
  if (!currentUser) return;
  const leadKey = [
    currentUser.email, currentUser.phone,
    state.destination, state.startDate, state.days, state.hotel,
    state.transport, state.adults, state.children, state.rooms
  ].join('|');
  if (state.leadKey === leadKey) return;

  const lead = {
    id: Date.now(),
    name: currentUser.name,
    email: currentUser.email.toLowerCase(),
    phone: currentUser.phone,
    destination: state.destination,
    style: state.hotel,
    days: state.days,
    travelers: state.adults + state.children,
    childAges: state.childAges.join(', '),
    month: state.startDate,
    status: 'New',
    created: new Date().toLocaleString(),
    transport: state.transport,
    city: state.city,
    rooms: state.rooms,
    selectedHotel: selectedHotel()?.name || '',
    selectedRoom: selectedRoom()?.name || '',
    verified: 'Yes',
    source: 'Trip Designer',
    estimatedPrice: calcPrice()
  };

  data.leads = data.leads || [];
  data.leads.unshift(lead);
  setStore(data);
  state.leadKey = leadKey;

  if (typeof syncLeadToSheet === 'function' && sheetsEnabled()) {
    try {
      $('designBtn').textContent = 'Saving to Sheet...';
      await syncLeadToSheet(lead);
      $('designBtn').textContent = 'Saved - View Itinerary';
    } catch (err) {
      $('designBtn').textContent = 'Saved Locally';
      alert('Lead saved locally, Google Sheets sync failed: ' + err.message);
    }
  }
}


function renderAuthState() {
  const btn = $('authOpenBtn');
  const menu = $('accountMenu');
  const dropdown = $('accountDropdown');
  if (!btn) return;
  if (currentUser) {
    const first = (currentUser.name || 'User').trim().split(' ')[0] || 'User';
    btn.classList.add('hidden');
    btn.style.display = 'none';
    menu?.classList.remove('hidden');
    if (menu) menu.style.display = '';
    if ($('accountName')) $('accountName').textContent = first;
    if ($('accountFullName')) $('accountFullName').textContent = currentUser.name || first;
    if ($('accountEmail')) $('accountEmail').textContent = currentUser.email || '';
    if ($('accountAvatar')) $('accountAvatar').textContent = first.charAt(0).toUpperCase();
  } else {
    btn.textContent = 'Sign in';
    btn.classList.add('alt');
    btn.classList.remove('hidden');
    btn.style.display = '';
    menu?.classList.add('hidden');
    if (menu) menu.style.display = 'none';
    dropdown?.classList.add('hidden');
    $('accountTrigger')?.setAttribute('aria-expanded', 'false');
  }
}

function openAuth(tab = 'signin', message = '') {
  const modal = $('authModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  switchAuthTab(tab);
  $('authMsg').textContent = message;
  $('authMsg').className = message ? 'authMsg show' : 'authMsg';
  setTimeout(() => $(tab === 'signup' ? 'signupName' : 'signinEmail')?.focus(), 40);
}
function closeAuth() { $('authModal')?.classList.add('hidden'); }
function switchAuthTab(tab) {
  document.querySelectorAll('[data-auth-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.authTab === tab));
  $('signinForm').classList.toggle('hidden', tab !== 'signin');
  $('signupForm').classList.toggle('hidden', tab !== 'signup');
  $('authTitle').textContent = tab === 'signin' ? 'Welcome back' : 'Create your account';
  $('authSubtitle').textContent = tab === 'signin' ? 'Sign in to save your trip enquiry and continue.' : 'Create an account once, then design trips without entering contact details again.';
  $('authMsg').textContent = '';
  $('authMsg').className = 'authMsg';
}
function showAuthMessage(msg, type = 'error') {
  const el = $('authMsg');
  el.textContent = msg;
  el.className = `authMsg show ${type}`;
}
async function completeAuth(user) {
  setCurrentUser(userSafe(user));
  closeAuth();
  update();
  if (state.designed && requiredFilled()) await bookTrip();
}

$('authOpenBtn')?.addEventListener('click', () => openAuth('signin'));
$('accountTrigger')?.addEventListener('click', e => {
  e.stopPropagation();
  const dd = $('accountDropdown');
  const isOpen = !dd.classList.contains('hidden');
  dd.classList.toggle('hidden', isOpen);
  $('accountTrigger').setAttribute('aria-expanded', String(!isOpen));
});
$('signOutBtn')?.addEventListener('click', () => {
  setCurrentUser(null);
  update();
});
$('accountTripsBtn')?.addEventListener('click', () => {
  $('accountDropdown')?.classList.add('hidden');
  document.getElementById('itinerary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.addEventListener('click', e => {
  if (!$('accountMenu')?.contains(e.target)) {
    $('accountDropdown')?.classList.add('hidden');
    $('accountTrigger')?.setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-auth-close]')) closeAuth();
  const tab = e.target.closest('[data-auth-tab]');
  if (tab) switchAuthTab(tab.dataset.authTab);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAuth(); });
$('signinForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const email = $('signinEmail').value.trim().toLowerCase();
  const password = $('signinPassword').value;
  const user = getUsers().find(u => u.email === email && u.password === password);
  if (!user) return showAuthMessage('Invalid email or password.');
  completeAuth(user);
});
$('signupForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const user = {
    id: Date.now(),
    name: $('signupName').value.trim(),
    email: $('signupEmail').value.trim().toLowerCase(),
    phone: $('signupPhone').value.trim(),
    password: $('signupPassword').value
  };
  if (user.name.length < 2) return showAuthMessage('Please enter your full name.');
  if (!isEmail(user.email)) return showAuthMessage('Please enter a valid email address.');
  if (!isPhone(user.phone)) return showAuthMessage('Please enter a valid WhatsApp number.');
  if (user.password.length < 6) return showAuthMessage('Password must be at least 6 characters.');
  const users = getUsers();
  if (users.some(u => u.email === user.email)) return showAuthMessage('An account with this email already exists. Sign in instead.');
  users.push(user);
  setUsers(users);
  completeAuth(user);
});

document.addEventListener('click', e => {
  const vehicleToggle = e.target.closest('[data-vehicle-toggle]');
  if (vehicleToggle) {
    const dropdown = vehicleToggle.closest('[data-vehicle-dropdown]');
    const menu = dropdown?.querySelector('.vehicleMenu');
    const willOpen = menu?.classList.contains('hidden');
    document.querySelectorAll('.vehicleMenu').forEach(m => m.classList.add('hidden'));
    document.querySelectorAll('[data-vehicle-toggle]').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
    if (menu && willOpen) {
      menu.classList.remove('hidden');
      vehicleToggle.setAttribute('aria-expanded', 'true');
    }
    return;
  }

  const hotelChoice = e.target.closest('[data-hotel-choice]');
  if (hotelChoice) {
    const hotel = active(data.hotels || []).find(h => Number(h.id) === Number(hotelChoice.dataset.hotelChoice));
    if (hotel) {
      state.selectedHotelName = hotel.name;
      state.selectedRoomName = '';
      const open = hotelChoice.closest('details');
      if (open) open.removeAttribute('open');
      update();
    }
    return;
  }

  const roomChoice = e.target.closest('[data-room-choice]');
  if (roomChoice) {
    state.selectedRoomName = roomChoice.dataset.roomChoice;
    const open = roomChoice.closest('details');
    if (open) open.removeAttribute('open');
    update();
    return;
  }

  const transportChoice = e.target.closest('[data-transport-choice]');
  if (transportChoice) {
    $('transport').value = transportChoice.dataset.transportChoice;
    state.transport = transportChoice.dataset.transportChoice;
    const menu = transportChoice.closest('.vehicleMenu');
    if (menu) menu.classList.add('hidden');
    const trigger = transportChoice.closest('[data-vehicle-dropdown]')?.querySelector('[data-vehicle-toggle]');
    if (trigger) trigger.setAttribute('aria-expanded','false');
    update();
    return;
  }

  if (e.target.closest('#editTripBtn') || e.target.closest('#editTripBtn2') || e.target.closest('[data-edit-trip]')) {
    $('tripDesigner').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const btn = e.target.closest('[data-counter]');
  if (!btn) {
    if (!e.target.closest('[data-vehicle-dropdown]')) {
      document.querySelectorAll('.vehicleMenu').forEach(m => m.classList.add('hidden'));
      document.querySelectorAll('[data-vehicle-toggle]').forEach(trigger => trigger.setAttribute('aria-expanded', 'false'));
    }
    return;
  }
  const key = btn.dataset.counter;
  const dir = Number(btn.dataset.dir);
  const min = key === 'adults' || key === 'rooms' ? 1 : 0;
  state[key] = Math.max(min, state[key] + dir);
  state.adults = Math.min(24, Math.max(1, state.adults));
  state.children = Math.min(12, Math.max(0, state.children));
  state.rooms = Math.min(6, Math.max(1, Math.min(state.rooms, state.adults)));
  update();
});

document.addEventListener('change', e => {
  const age = e.target.closest('[data-child-age]');
  if (!age) return;
  state.childAges[Number(age.dataset.childAge)] = age.value;
  update();
});

['startDate','city','destination','days','hotel','transport'].forEach(id => {
  $(id).addEventListener('change', update);
});

async function showDesignedTrip() {
  update();
  if (!requiredFilled()) return;
  state.designed = true;
  ['resultBar','itinerary','experiences','helpCta'].forEach(id => $(id).classList.remove('hidden'));
  renderItinerary();
  $('resultBar').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function bookTrip() {
  update();
  if (!requiredFilled()) return;
  if (!state.designed) await showDesignedTrip();
  if (!currentUser) {
    openAuth('signin', 'Please sign in or create an account to book this trip.');
    return;
  }
  await saveLeadOnce();
  alert('Booking enquiry saved. Our travel expert will contact you shortly.');
}
$('designBtn').addEventListener('click', showDesignedTrip);
$('bookTripBtn')?.addEventListener('click', bookTrip);
$('bookTripBtn2')?.addEventListener('click', bookTrip);

if ($('startDate')) $('startDate').min = new Date().toISOString().slice(0, 10);
initSelects();
renderAuthState();
renderExperiences();
update();
