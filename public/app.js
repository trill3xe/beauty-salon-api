const state = {
  services: [],
  specialists: [],
  token: localStorage.getItem('sonder-token') || '',
  user: JSON.parse(localStorage.getItem('sonder-user') || 'null'),
  authMode: 'login',
  selectedTime: '',
  slotRequestId: 0,
  specialistRequestId: 0,
  serviceRequestId: 0,
  adminAppointmentPage: 1,
  appointmentsRequestId: 0,
  appointmentSearchTimer: null,
  toastTimer: null,
};

const $ = (selector) => document.querySelector(selector);
const serviceGrid = $('#service-grid');
const artistGrid = $('#artist-grid');
const serviceSelect = $('#booking-service');
const specialistSelect = $('#booking-specialist');
const dateInput = $('#booking-date');
const dateOptionsElement = $('#booking-dates');
const timeHeadingElement = $('#booking-time-heading');
const slotsElement = $('#time-slots');
const selectedTimeElement = $('#selected-time');
const bookingSubmitButton = $('.booking-submit');
const authDialog = $('#auth-dialog');
const profileDialog = $('#profile-dialog');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatPrice(value) {
  return new Intl.NumberFormat('ru-KZ').format(value);
}

function formatAppointmentStatus(status) {
  const labels = {
    PENDING: 'Подтверждена',
    CONFIRMED: 'Подтверждена',
    COMPLETED: 'Завершена',
    CANCELLED: 'Отменена',
  };
  return labels[status] || status;
}

function formatDate(value) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function getLocalIsoDateTime(date, time) {
  const [hours, minutes] = time.split(':').map(Number);
  const localDate = new Date(date);
  localDate.setHours(hours, minutes, 0, 0);
  const offset = -localDate.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const offsetHours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const offsetMinutes = String(Math.abs(offset) % 60).padStart(2, '0');
  const localPart = `${date}T${time}:00`;
  return `${localPart}${sign}${offsetHours}:${offsetMinutes}`;
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function updateBookingSubmit() {
  bookingSubmitButton.disabled = !(
    serviceSelect.value &&
    specialistSelect.value &&
    dateInput.value &&
    state.selectedTime
  );
}

function selectBookingDate(dateKey, shouldLoadSlots = true) {
  const selectedButton = [...dateOptionsElement.querySelectorAll('.date-chip')]
    .find((button) => button.dataset.date === dateKey);
  if (!selectedButton) return;

  dateInput.value = dateKey;
  dateOptionsElement.querySelectorAll('.date-chip').forEach((button) => {
    const selected = button === selectedButton;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  timeHeadingElement.textContent = `Ближайшее время для записи — ${selectedButton.dataset.label}`;
  if (shouldLoadSlots) loadSlots();
  else updateBookingSubmit();
}

function renderBookingDates() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dates = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today);
    date.setDate(today.getDate() + offset);
    const label = offset === 0
      ? 'Сегодня'
      : offset === 1
        ? 'Завтра'
        : new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(date).replace(/\.$/, '');
    const shortDate = new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'short',
    }).format(date).replace(/\.$/, '');
    const fullDate = new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
    }).format(date);
    const dateKey = getLocalDateKey(date);

    return `<button class="date-chip" type="button" data-date="${dateKey}" data-label="${escapeHtml(label)}" aria-label="${escapeHtml(`${label}, ${fullDate}`)}" aria-pressed="false">
      <span class="date-chip-day">${escapeHtml(label)}</span>
      <span class="date-chip-date">${escapeHtml(shortDate)}</span>
    </button>`;
  });
  dateOptionsElement.innerHTML = dates.join('');
  selectBookingDate(getLocalDateKey(today), false);
}

function showToast(message, type = 'success') {
  if (authDialog.open) {
    const feedback = $('#auth-feedback');
    feedback.textContent = message;
    feedback.classList.toggle('error', type === 'error');
    feedback.hidden = false;
    return;
  }
  if (profileDialog.open) {
    const feedback = $('#profile-feedback');
    feedback.textContent = message;
    feedback.classList.toggle('error', type === 'error');
    feedback.hidden = false;
    return;
  }

  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('error', type === 'error');
  toast.classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token ?? state.token) headers.Authorization = `Bearer ${options.token ?? state.token}`;

  const response = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.token) logout(false);
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data.data;
}

function renderServices() {
  if (!state.services.length) {
    serviceGrid.innerHTML = '<div class="loading-card">Пока нет услуг. Загляни чуть позже.</div>';
    return;
  }
  serviceGrid.innerHTML = state.services.map((service, index) => `
    <article class="service-card">
      <div class="card-meta"><span>${String(index + 1).padStart(2, '0')} / ${escapeHtml(service.category)}</span><span>${service.durationMinutes} МИН</span></div>
      <div>
        <h3>${escapeHtml(service.title)}</h3>
        <p class="description">${escapeHtml(service.description || 'Подробности услуги уточняйте в студии.')}</p>
      </div>
      <div class="card-bottom">
        <span class="price"><strong>${formatPrice(service.price)}</strong> ₸</span>
        <button class="card-book" type="button" data-book-service="${service.id}" aria-label="Записаться на ${escapeHtml(service.title)}">↗</button>
      </div>
    </article>
  `).join('');
  serviceGrid.querySelectorAll('[data-book-service]').forEach((button) => {
    button.addEventListener('click', () => {
      serviceSelect.value = button.dataset.bookService;
      if (!serviceSelect.value) {
        specialistSelect.value = '';
        populateServiceOptions(state.services, button.dataset.bookService);
        populateSpecialistOptions(state.specialists);
      }
      serviceSelect.dispatchEvent(new Event('change', { bubbles: true }));
      $('#booking').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function renderSpecialists() {
  const active = state.specialists.filter((specialist) => specialist.isActive);
  if (!active.length) {
    artistGrid.innerHTML = '<div class="loading-card">Скоро здесь появятся наши специалисты.</div>';
    return;
  }
  artistGrid.innerHTML = active.map((specialist, index) => `
    <article class="artist-card">
      <div class="artist-portrait${specialist.imageUrl ? ' has-image' : ''}" data-index="S—${String(index + 1).padStart(2, '0')}" style="--tone-light:${['#bcb7aa', '#d2c9b8', '#aaa99e', '#c4bbb0'][index % 4]};--tone-dark:${['#292825', '#47413b', '#343633', '#52483f'][index % 4]}">
        ${specialist.imageUrl ? `<img class="artist-portrait-image" src="${escapeHtml(specialist.imageUrl)}" alt="Портрет специалиста ${escapeHtml(specialist.fullName)}" loading="lazy" decoding="async" />` : ''}
      </div>
      <h3>${escapeHtml(specialist.fullName)}</h3>
      <p>${escapeHtml(specialist.specialization)}</p>
      <button class="artist-book" type="button" data-book-specialist="${specialist.id}">ВЫБРАТЬ МАСТЕРА ↗</button>
    </article>
  `).join('');
  artistGrid.querySelectorAll('.artist-portrait-image').forEach((image) => {
    image.addEventListener('error', () => {
      const portrait = image.closest('.artist-portrait');
      image.remove();
      portrait.classList.remove('has-image');
    }, { once: true });
  });
  artistGrid.querySelectorAll('[data-book-specialist]').forEach((button) => {
    button.addEventListener('click', () => {
      const specialistId = button.dataset.bookSpecialist;
      const specialistAvailable = [...specialistSelect.options]
        .some((option) => option.value === specialistId);
      if (serviceSelect.value && !specialistAvailable) {
        serviceSelect.value = '';
        populateServiceOptions(state.services);
        populateSpecialistOptions(state.specialists);
      }
      specialistSelect.value = specialistId;
      enhanceSelect(specialistSelect);
      $('#booking').scrollIntoView({ behavior: 'smooth' });
      if (serviceSelect.value) loadSlots();
      else updateBookingServicesForSpecialist();
    });
  });
}

function syncCustomSelect(select) {
  const control = select.closest('.select-control');
  if (!control) return;
  const trigger = control.querySelector('.select-trigger');
  const value = trigger.querySelector('.select-value');
  const selectedOption = select.selectedOptions[0];
  const isPlaceholder = !select.value;

  trigger.disabled = select.disabled;
  value.textContent = selectedOption?.textContent || 'Выберите значение';
  value.classList.toggle('placeholder', isPlaceholder);
  trigger.setAttribute('aria-expanded', String(!control.querySelector('.select-menu').hidden));
  control.querySelectorAll('.select-option').forEach((optionButton) => {
    const selected = optionButton.dataset.value === select.value;
    optionButton.setAttribute('aria-selected', String(selected));
  });
}

function refreshCustomSelect(select) {
  const control = select.closest('.select-control');
  if (!control) return;
  const menu = control.querySelector('.select-menu');
  menu.replaceChildren();

  [...select.options].filter((option) => option.value !== '').forEach((option) => {
    const item = document.createElement('button');
    item.className = 'select-option';
    item.type = 'button';
    item.setAttribute('role', 'option');
    item.dataset.value = option.value;
    item.textContent = option.textContent;
    item.disabled = option.disabled;
    item.setAttribute('aria-selected', String(option.value === select.value));
    item.addEventListener('click', () => {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      closeCustomSelect(control, true);
    });
    menu.append(item);
  });
  syncCustomSelect(select);
}

function closeCustomSelect(control, returnFocus = false) {
  control.classList.remove('open');
  const menu = control.querySelector('.select-menu');
  menu.hidden = true;
  syncCustomSelect(control.querySelector('select'));
  if (returnFocus) control.querySelector('.select-trigger').focus();
}

function openCustomSelect(control, direction = 1) {
  document.querySelectorAll('.select-control.open').forEach((openControl) => {
    if (openControl !== control) closeCustomSelect(openControl);
  });
  const menu = control.querySelector('.select-menu');
  const options = [...menu.querySelectorAll('.select-option:not(:disabled)')];
  if (!options.length) return;
  control.classList.add('open');
  menu.hidden = false;
  syncCustomSelect(control.querySelector('select'));
  const active = options.find((option) => option.dataset.value === control.querySelector('select').value)
    || options[direction < 0 ? options.length - 1 : 0];
  active.focus();
}

function enhanceSelect(select) {
  if (select.dataset.customSelect === 'true') {
    refreshCustomSelect(select);
    return;
  }

  const id = `custom-${select.id || `select-${Math.random().toString(36).slice(2)}`}`;
  const control = document.createElement('div');
  control.className = 'select-control';
  const trigger = document.createElement('button');
  trigger.className = 'select-trigger';
  trigger.type = 'button';
  trigger.setAttribute('role', 'combobox');
  trigger.id = `${id}-trigger`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', `${id}-listbox`);
  trigger.setAttribute('aria-label', select.getAttribute('aria-label') || 'Выберите значение');
  trigger.innerHTML = '<span class="select-value"></span>';

  const menu = document.createElement('div');
  menu.className = 'select-menu';
  menu.id = `${id}-listbox`;
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', trigger.getAttribute('aria-label'));
  menu.hidden = true;

  select.classList.add('select-native');
  select.setAttribute('aria-hidden', 'true');
  select.tabIndex = -1;
  select.dataset.customSelect = 'true';
  select.parentElement.insertBefore(control, select);
  control.append(select, trigger, menu);

  trigger.addEventListener('click', () => {
    if (control.classList.contains('open')) {
      closeCustomSelect(control);
    } else {
      openCustomSelect(control);
    }
  });
  trigger.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      openCustomSelect(control, event.key === 'ArrowUp' ? -1 : 1);
    }
  });
  menu.addEventListener('keydown', (event) => {
    const options = [...menu.querySelectorAll('.select-option:not(:disabled)')];
    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % options.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'Escape') {
      event.preventDefault();
      closeCustomSelect(control, true);
      return;
    } else {
      return;
    }
    event.preventDefault();
    options[nextIndex]?.focus();
  });
  select.addEventListener('change', () => syncCustomSelect(select));
  select.form?.addEventListener('reset', () => setTimeout(() => refreshCustomSelect(select), 0));
  refreshCustomSelect(select);
}

function populateSpecialistOptions(specialists, selectedId = '') {
  const activeSpecialists = specialists.filter((specialist) => specialist.isActive);
  specialistSelect.innerHTML = '<option value="">Выберите специалиста</option>' + activeSpecialists
    .map((specialist) => `<option value="${specialist.id}">${escapeHtml(specialist.fullName)} — ${escapeHtml(specialist.specialization)}</option>`)
    .join('');
  specialistSelect.value = activeSpecialists.some((specialist) => String(specialist.id) === selectedId)
    ? selectedId
    : '';
  specialistSelect.disabled = activeSpecialists.length === 0;
  enhanceSelect(specialistSelect);
  updateBookingSubmit();
}

function populateServiceOptions(services, selectedId = '') {
  serviceSelect.innerHTML = '<option value="">Выберите услугу</option>' + services.map((service) =>
    `<option value="${service.id}">${escapeHtml(service.title)} — ${formatPrice(service.price)} ₸ / ${service.durationMinutes} мин</option>`
  ).join('');
  serviceSelect.value = services.some((service) => String(service.id) === selectedId)
    ? selectedId
    : '';
  serviceSelect.disabled = services.length === 0;
  enhanceSelect(serviceSelect);
  updateBookingSubmit();
}

function populateBookingSelects() {
  const selectedServiceId = serviceSelect.value;
  const selectedSpecialistId = specialistSelect.value;
  populateServiceOptions(state.services, selectedServiceId);
  populateSpecialistOptions(state.specialists, selectedSpecialistId);
  if (selectedServiceId) updateBookingSpecialists();
  else if (selectedSpecialistId) updateBookingServicesForSpecialist();
}

document.addEventListener('click', (event) => {
  document.querySelectorAll('.select-control.open').forEach((control) => {
    if (!control.contains(event.target)) closeCustomSelect(control);
  });
});

function generateTimeSlots(specialist, service, date, busySlots) {
  const durationMinutes = service.durationMinutes;
  const durationMs = durationMinutes * 60_000;
  const now = new Date();
  const results = [];
  for (let minutes = specialist.workStartHour * 60; minutes + durationMinutes <= specialist.workEndHour * 60; minutes += 30) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const slotDate = new Date(`${date}T${time}:00`);
    if (slotDate <= now) continue;

    const slotEnd = new Date(slotDate.getTime() + durationMs);
    const occupied = busySlots.some((slot) => {
      const start = new Date(slot.appointmentDate);
      const end = new Date(slot.endTime);
      return slotDate < end && slotEnd > start;
    });
    results.push({ time, available: !occupied });
  }
  return results;
}

async function loadSlots() {
  const requestId = ++state.slotRequestId;
  state.selectedTime = '';
  selectedTimeElement.hidden = true;
  selectedTimeElement.textContent = '';
  updateBookingSubmit();
  const specialistId = specialistSelect.value;
  const serviceId = serviceSelect.value;
  const date = dateInput.value;
  if (!serviceId || !specialistId || !date) {
    slotsElement.textContent = !serviceId
      ? 'Выберите услугу, специалиста и дату.'
      : !specialistId
        ? 'Выберите специалиста и дату.'
        : 'Выберите дату, чтобы увидеть свободное время.';
    return;
  }
  slotsElement.textContent = 'Проверяем расписание…';
  try {
    const [schedule, specialist] = await Promise.all([
      api(`/specialists/${specialistId}/schedule?date=${encodeURIComponent(date)}`, { token: '' }),
      Promise.resolve(state.specialists.find((item) => String(item.id) === specialistId)),
    ]);
    if (requestId !== state.slotRequestId) return;

    const service = state.services.find((item) => String(item.id) === serviceId);
    if (!specialist || !service) {
      throw new Error('Не удалось определить специалиста или услугу.');
    }

    const slots = generateTimeSlots(specialist, service, date, schedule.busySlots || []);
    if (!slots.length) {
      slotsElement.textContent = 'На эту дату нет свободного времени. Попробуй другую.';
      return;
    }
    const allOccupied = slots.every((slot) => !slot.available);
    slotsElement.innerHTML = slots.map((slot) => `
      <button
        class="time-chip"
        type="button"
        data-time="${slot.time}"
        aria-pressed="false"
        ${slot.available ? '' : `disabled aria-label="${slot.time}, время занято" title="Время занято"`}
      >${slot.time}</button>
    `).join('') + (allOccupied
      ? '<span class="time-slots-note">Все интервалы на эту дату заняты.</span>'
      : '');
    slotsElement.querySelectorAll('[data-time]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        state.selectedTime = button.dataset.time;
        selectedTimeElement.textContent = `Выбрано время: ${state.selectedTime}`;
        selectedTimeElement.hidden = false;
        updateBookingSubmit();
        slotsElement.querySelectorAll('.time-chip').forEach((chip) => {
          const selected = chip === button;
          chip.classList.toggle('selected', selected);
          chip.setAttribute('aria-pressed', String(selected));
        });
      });
    });
  } catch (error) {
    if (requestId === state.slotRequestId) {
      slotsElement.textContent = error.message;
    }
  }
}

async function updateBookingSpecialists() {
  const requestId = ++state.specialistRequestId;
  state.serviceRequestId += 1;
  state.slotRequestId += 1;
  state.selectedTime = '';
  selectedTimeElement.hidden = true;
  selectedTimeElement.textContent = '';
  updateBookingSubmit();
  const serviceId = serviceSelect.value;
  const selectedSpecialistId = specialistSelect.value;

  if (!serviceId) {
    populateSpecialistOptions(state.specialists, selectedSpecialistId);
    slotsElement.textContent = 'Выберите услугу, специалиста и дату.';
    return;
  }

  specialistSelect.disabled = true;
  specialistSelect.innerHTML = '<option value="">Загружаем специалистов…</option>';
  enhanceSelect(specialistSelect);
  slotsElement.textContent = 'Подбираем специалистов…';

  try {
    const specialists = await api(`/specialists?serviceId=${encodeURIComponent(serviceId)}`, { token: '' });
    if (requestId !== state.specialistRequestId || serviceSelect.value !== serviceId) return;

    populateSpecialistOptions(specialists, selectedSpecialistId);
    if (!specialists.length) {
      slotsElement.textContent = 'Для этой услуги пока нет доступных специалистов.';
      return;
    }

    if (specialistSelect.value && dateInput.value) {
      await loadSlots();
    } else {
      slotsElement.textContent = specialistSelect.value
        ? 'Выберите дату, чтобы увидеть свободное время.'
        : 'Выберите специалиста и дату.';
    }
  } catch (error) {
    if (requestId !== state.specialistRequestId) return;
    populateSpecialistOptions([]);
    slotsElement.textContent = `Не удалось загрузить специалистов: ${error.message}`;
  }
}

async function updateBookingServicesForSpecialist() {
  const requestId = ++state.serviceRequestId;
  state.specialistRequestId += 1;
  state.slotRequestId += 1;
  state.selectedTime = '';
  selectedTimeElement.hidden = true;
  selectedTimeElement.textContent = '';
  updateBookingSubmit();
  const specialistId = specialistSelect.value;
  const selectedServiceId = serviceSelect.value;

  if (!specialistId) {
    populateServiceOptions(state.services, selectedServiceId);
    if (serviceSelect.value) {
      await updateBookingSpecialists();
    } else {
      slotsElement.textContent = 'Выберите услугу и специалиста.';
    }
    return;
  }

  serviceSelect.disabled = true;
  serviceSelect.innerHTML = '<option value="">Подбираем услуги…</option>';
  enhanceSelect(serviceSelect);
  slotsElement.textContent = 'Подбираем услуги для выбранного мастера…';

  try {
    const services = await api(
      `/services?specialistId=${encodeURIComponent(specialistId)}`,
      { token: '' }
    );
    if (requestId !== state.serviceRequestId || specialistSelect.value !== specialistId) return;

    populateServiceOptions(services, selectedServiceId);
    if (!services.length) {
      slotsElement.textContent = 'Для выбранного мастера пока нет доступных услуг.';
      return;
    }

    if (serviceSelect.value) {
      await updateBookingSpecialists();
    } else {
      slotsElement.textContent = 'Выберите услугу для выбранного мастера.';
    }
  } catch (error) {
    if (requestId !== state.serviceRequestId) return;
    populateServiceOptions([]);
    slotsElement.textContent = `Не удалось загрузить услуги: ${error.message}`;
  }
}

function openAuth(mode = 'login') {
  setAuthMode(mode);
  authDialog.showModal();
}

function setAuthMode(mode) {
  state.authMode = mode;
  const feedback = $('#auth-feedback');
  feedback.textContent = '';
  feedback.hidden = true;
  feedback.classList.remove('error');
  const register = mode === 'register';
  $('#auth-eyebrow').textContent = register ? 'РЕГИСТРАЦИЯ' : 'ЛИЧНЫЙ КАБИНЕТ';
  $('#auth-title').innerHTML = register ? 'Создать<br /><em>аккаунт.</em>' : 'Вход в<br /><em>аккаунт.</em>';
  $('#auth-submit').textContent = register ? 'СОЗДАТЬ АККАУНТ ↗' : 'ВОЙТИ ↗';
  $('#register-name-wrap').hidden = !register;
  $('#auth-name').required = register;
  $('#register-phone-wrap').hidden = !register;
  $('#auth-phone').required = register;
  $('#auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-switch').innerHTML = register
    ? 'Уже есть аккаунт? <span>Войти</span>'
    : 'Нет аккаунта? <span>Зарегистрироваться</span>';
}

async function openProfile() {
  if (!state.token) {
    openAuth('login');
    return;
  }

  const feedback = $('#profile-feedback');
  feedback.hidden = true;
  feedback.textContent = '';
  feedback.classList.remove('error');

  try {
    const profile = await api('/users/me');
    state.user = profile;
    localStorage.setItem('sonder-user', JSON.stringify(profile));
    $('#profile-name').value = profile.name || '';
    $('#profile-phone').value = profile.phone || '';
    $('#profile-email').value = profile.email || '';
    $('#profile-email-password').value = '';
    profileDialog.showModal();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function showBookingConfirmation({ service, specialist, appointmentDate, notes }) {
  $('#booking-confirm-service').textContent = service?.title || 'Услуга';
  $('#booking-confirm-specialist').textContent = specialist?.fullName || 'Специалист';
  $('#booking-confirm-datetime').textContent = formatDate(appointmentDate);
  $('#booking-confirm-price').textContent = service ? `${formatPrice(service.price)} ₸` : 'Уточните в салоне';

  const notesWrap = $('#booking-confirm-notes-wrap');
  notesWrap.hidden = !notes;
  $('#booking-confirm-notes').textContent = notes || '';
  $('#booking-confirm-feedback').hidden = true;
  $('#booking-confirm-feedback').textContent = '';
  $('#booking-confirm-dialog').showModal();
}

function updateHeader() {
  const button = $('#account-button');
  const isAdmin = state.user?.role === 'ADMIN';
  $('#appointments-nav').hidden = !state.user;
  $('#appointments-nav').textContent = isAdmin ? 'Записи клиентов' : 'Мои записи';
  $('#appointments-eyebrow').textContent = isAdmin ? 'ЗАПИСИ КЛИЕНТОВ' : 'ЛИЧНЫЙ КАБИНЕТ';
  $('#appointments-title').innerHTML = isAdmin ? 'Записи<br /><em>клиентов.</em>' : 'Мои<br /><em>записи.</em>';
  $('#client-list-controls').hidden = !isAdmin;
  $('#client-list-summary').hidden = !isAdmin;
  $('#client-pagination').hidden = !isAdmin;
  $('#admin-nav').hidden = !isAdmin;
  $('#my-appointments').hidden = !state.user;
  if (!state.user) {
    button.textContent = 'Войти ↗';
    button.onclick = () => openAuth('login');
    $('#admin-panel').hidden = true;
    return;
  }
  button.textContent = `${state.user.name.split(' ')[0]} · Выйти`;
  button.onclick = () => openProfile();
  $('#admin-panel').hidden = !isAdmin;
  loadAppointments().catch((error) => showToast(error.message, 'error'));
  if (isAdmin) loadAdminData().catch((error) => showToast(error.message, 'error'));
}

function logout(showMessage = true) {
  state.token = '';
  state.user = null;
  localStorage.removeItem('sonder-token');
  localStorage.removeItem('sonder-user');
  updateHeader();
  if (showMessage) showToast('Ты вышел(ла) из аккаунта.');
}

async function loadAppointments() {
  const container = $('#appointments-list');
  const isAdmin = state.user?.role === 'ADMIN';
  const requestId = ++state.appointmentsRequestId;
  let appointments;
  let pagination;

  if (isAdmin) {
    const params = new URLSearchParams({
      page: String(state.adminAppointmentPage),
      limit: '20',
      category: $('#client-category').value,
    });
    const search = $('#client-search').value.trim();
    const specialistId = $('#client-specialist').value;
    const serviceId = $('#client-service').value;
    if (search) params.set('search', search);
    if (specialistId) params.set('specialistId', specialistId);
    if (serviceId) params.set('serviceId', serviceId);

    const result = await api(`/appointments?${params.toString()}`);
    if (requestId !== state.appointmentsRequestId) return;
    appointments = result.items;
    pagination = result.pagination;
    $('#client-list-summary').textContent = `Найдено записей: ${pagination.total}`;
    $('#client-pagination').hidden = pagination.pages <= 1;
    $('#client-page-label').textContent = `${pagination.page} / ${Math.max(pagination.pages, 1)}`;
    $('#client-page-prev').disabled = pagination.page <= 1;
    $('#client-page-next').disabled = pagination.page >= pagination.pages;
  } else {
    appointments = await api('/appointments');
    if (requestId !== state.appointmentsRequestId) return;
  }

  if (!appointments.length) {
    container.innerHTML = `<div class="loading-card">${isAdmin ? 'По заданным фильтрам записей не найдено.' : 'Записей нет.'}</div>`;
    return;
  }
  container.innerHTML = appointments.map((item) => {
    const canCancel =
      !isAdmin &&
      !['CANCELLED', 'COMPLETED'].includes(item.status) &&
      new Date(item.appointmentDate) > new Date();
    const clientDetails = isAdmin ? `
      <div class="appointment-client">
        <span class="appointment-client-label">КЛИЕНТ</span>
        <strong>${escapeHtml(item.user?.name || 'Имя не указано')}</strong>
        <div class="appointment-client-contact">
          ${item.user?.email
            ? `<a href="mailto:${escapeHtml(item.user.email)}"><span>EMAIL</span>${escapeHtml(item.user.email)}</a>`
            : '<span class="appointment-contact-missing">Email не указан</span>'}
          ${item.user?.phone
            ? `<a href="tel:${escapeHtml(item.user.phone)}"><span>ТЕЛЕФОН</span>${escapeHtml(item.user.phone)}</a>`
            : '<span class="appointment-contact-missing">Телефон не указан</span>'}
        </div>
      </div>
    ` : '';
    return `
      <article class="appointment-row${isAdmin ? ' admin-appointment-row' : ''}">
        <div class="appointment-main">
          <h3>${escapeHtml(item.service?.title || 'Запись в студию')}</h3>
          <p>${escapeHtml(item.specialist?.fullName || '')} · ${formatDate(item.appointmentDate)}</p>
        </div>
        ${clientDetails}
        <span class="appointment-status">${escapeHtml(formatAppointmentStatus(item.status))}</span>
        ${canCancel ? `<button class="cancel-appointment" type="button" data-cancel-appointment="${item.id}">ОТМЕНИТЬ ЗАПИСЬ</button>` : ''}
      </article>
    `;
  }).join('');
  container.querySelectorAll('[data-cancel-appointment]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await api(`/appointments/${button.dataset.cancelAppointment}`, { method: 'PATCH', body: { status: 'CANCELLED' } });
        showToast('Запись отменена.');
        await loadAppointments();
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  });
}

async function loadAdminData() {
  const [services, specialists] = await Promise.all([
    api('/services'),
    api('/specialists'),
  ]);
  const selectedSpecialist = $('#client-specialist').value;
  const selectedService = $('#client-service').value;
  $('#client-specialist').innerHTML = '<option value="">Все специалисты</option>' + specialists.map((specialist) =>
    `<option value="${specialist.id}">${escapeHtml(specialist.fullName)}</option>`
  ).join('');
  $('#client-service').innerHTML = '<option value="">Все услуги</option>' + services.map((service) =>
    `<option value="${service.id}">${escapeHtml(service.title)}</option>`
  ).join('');
  $('#client-specialist').value = selectedSpecialist;
  $('#client-service').value = selectedService;
  $('#admin-service-count').textContent = `(${services.length})`;
  $('#admin-specialist-count').textContent = `(${specialists.length})`;
  $('#admin-services').innerHTML = services.map((service) => `
    <div class="admin-list-row">
      <span>${escapeHtml(service.title)}<small>${formatPrice(service.price)} ₸ · ${service.durationMinutes} мин</small></span>
      <button type="button" data-edit-service="${service.id}">ЦЕНА</button>
      <button type="button" data-delete-service="${service.id}">УДАЛИТЬ</button>
    </div>
  `).join('') || '<p>Услуг пока нет.</p>';
  $('#admin-specialists').innerHTML = specialists.map((specialist) => `
    <div class="admin-list-row">
      <span>${escapeHtml(specialist.fullName)}<small>${escapeHtml(specialist.specialization)} · ${specialist.isActive ? 'активен' : 'неактивен'}</small></span>
      <button type="button" data-toggle-specialist="${specialist.id}" data-active="${specialist.isActive}">${specialist.isActive ? 'ОТКЛЮЧИТЬ' : 'ВКЛЮЧИТЬ'}</button>
    </div>
  `).join('') || '<p>Специалистов пока нет.</p>';
  $('#admin-services').querySelectorAll('[data-delete-service]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('Удалить эту услугу?')) return;
      try {
        await api(`/services/${button.dataset.deleteService}`, { method: 'DELETE' });
        await refreshCatalog();
        await loadAdminData();
        showToast('Услуга удалена.');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
    $('#admin-specialists').querySelectorAll('[data-toggle-specialist]').forEach((button) => {
      button.addEventListener('click', async () => {
        const specialist = specialists.find((item) => String(item.id) === button.dataset.toggleSpecialist);
        try {
          await api(`/specialists/${specialist.id}`, {
            method: 'PATCH',
            body: { isActive: !specialist.isActive },
          });
          await refreshCatalog();
          await loadAdminData();
          showToast(specialist.isActive ? 'Специалист временно отключён.' : 'Специалист снова активен.');
        } catch (error) {
          showToast(error.message, 'error');
        }
      });
    });
    $('#admin-services').querySelectorAll('[data-edit-service]').forEach((button) => {
      button.addEventListener('click', async () => {
        const service = services.find((item) => String(item.id) === button.dataset.editService);
        const enteredPrice = prompt(`Новая цена для «${service.title}»`, service.price);
        if (enteredPrice === null) return;
        const price = Number(enteredPrice);
        if (!Number.isInteger(price) || price <= 0) {
          showToast('Цена должна быть положительным целым числом.', 'error');
          return;
        }
        try {
          await api(`/services/${service.id}`, { method: 'PATCH', body: { price } });
          await refreshCatalog();
          await loadAdminData();
          showToast('Цена услуги обновлена.');
        } catch (error) {
          showToast(error.message, 'error');
        }
      });
    });
  });
}

async function refreshCatalog() {
  const [services, specialists] = await Promise.all([
    api('/services', { token: '' }),
    api('/specialists', { token: '' }),
  ]);
  state.services = services;
  state.specialists = specialists;
  renderServices();
  renderSpecialists();
  populateBookingSelects();
}

$('#auth-switch').addEventListener('click', () => setAuthMode(state.authMode === 'login' ? 'register' : 'login'));
$('#auth-close').addEventListener('click', () => authDialog.close());
$('#profile-close').addEventListener('click', () => profileDialog.close());
$('#profile-logout').addEventListener('click', () => {
  profileDialog.close();
  logout();
});
$('#booking-confirm-close').addEventListener('click', () => $('#booking-confirm-dialog').close());
$('#menu-button').addEventListener('click', () => $('.main-nav').classList.toggle('open'));
$('.main-nav').querySelectorAll('a').forEach((link) => link.addEventListener('click', () => $('.main-nav').classList.remove('open')));

function reloadAdminAppointments() {
  state.adminAppointmentPage = 1;
  loadAppointments().catch((error) => showToast(error.message, 'error'));
}

$('#client-search').addEventListener('input', () => {
  clearTimeout(state.appointmentSearchTimer);
  state.appointmentSearchTimer = setTimeout(reloadAdminAppointments, 250);
});
['client-category', 'client-specialist', 'client-service'].forEach((id) => {
  $(`#${id}`).addEventListener('change', reloadAdminAppointments);
});
$('#client-filter-reset').addEventListener('click', () => {
  $('#client-search').value = '';
  $('#client-category').value = 'all';
  $('#client-specialist').value = '';
  $('#client-service').value = '';
  reloadAdminAppointments();
});
$('#client-page-prev').addEventListener('click', () => {
  if (state.adminAppointmentPage <= 1) return;
  state.adminAppointmentPage -= 1;
  loadAppointments().catch((error) => showToast(error.message, 'error'));
});
$('#client-page-next').addEventListener('click', () => {
  state.adminAppointmentPage += 1;
  loadAppointments().catch((error) => showToast(error.message, 'error'));
});

serviceSelect.addEventListener('change', updateBookingSpecialists);
specialistSelect.addEventListener('change', () => {
  if (serviceSelect.value) loadSlots();
  else updateBookingServicesForSpecialist();
});
dateOptionsElement.addEventListener('click', (event) => {
  const button = event.target.closest('.date-chip');
  if (button) selectBookingDate(button.dataset.date);
});

$('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const payload = {
    email: String(form.get('email')).trim(),
    password: String(form.get('password')),
  };
  if (state.authMode === 'register') {
    payload.name = String(form.get('name')).trim();
    payload.phone = String(form.get('phone')).trim();
  }
  try {
    const result = await api(`/auth/${state.authMode}`, { method: 'POST', body: payload, token: '' });
    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('sonder-token', state.token);
    localStorage.setItem('sonder-user', JSON.stringify(state.user));
    authDialog.close();
    formElement.reset();
    updateHeader();
    showToast(state.authMode === 'register' ? 'Регистрация прошла успешно.' : 'Вход выполнен.');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = {
    name: String(form.get('name')).trim(),
    phone: String(form.get('phone')).trim(),
  };

  try {
    const result = await api('/users/me', { method: 'PATCH', body: payload });
    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('sonder-token', state.token);
    localStorage.setItem('sonder-user', JSON.stringify(state.user));
    $('#profile-name').value = state.user.name;
    $('#profile-phone').value = state.user.phone || '';
    $('#profile-email').value = state.user.email;
    updateHeader();
    showToast('Профиль обновлён.');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('#profile-email-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = {
    email: String(form.get('email')).trim(),
    password: String(form.get('password')),
  };

  try {
    const result = await api('/users/me/email', { method: 'PATCH', body: payload });
    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('sonder-token', state.token);
    localStorage.setItem('sonder-user', JSON.stringify(state.user));
    $('#profile-email').value = state.user.email;
    $('#profile-email-password').value = '';
    updateHeader();
    showToast('Email обновлён.');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('#booking-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  if (!state.token) {
    openAuth('login');
    showToast('Войдите или зарегистрируйтесь, чтобы записаться.');
    return;
  }
  if (!state.selectedTime) {
    if (!serviceSelect.value || !specialistSelect.value) {
      showToast('Выберите услугу и специалиста.', 'error');
      return;
    }
    showToast('Выберите свободное время.', 'error');
    return;
  }
  const payload = {
    serviceId: Number(serviceSelect.value),
    specialistId: Number(specialistSelect.value),
    appointmentDate: getLocalIsoDateTime(dateInput.value, state.selectedTime),
    notes: $('#booking-notes').value.trim() || undefined,
  };
  const service = state.services.find((item) => item.id === payload.serviceId);
  const specialist = state.specialists.find((item) => item.id === payload.specialistId);
  try {
    await api('/appointments', { method: 'POST', body: payload });
    formElement.reset();
    state.selectedTime = '';
    selectedTimeElement.hidden = true;
    selectedTimeElement.textContent = '';
    selectBookingDate(getLocalDateKey(new Date()), false);
    populateBookingSelects();
    updateBookingSubmit();
    slotsElement.textContent = 'Запись создана. Увидимся в студии!';
    showBookingConfirmation({
      service,
      specialist,
      appointmentDate: payload.appointmentDate,
      notes: payload.notes,
    });
    try {
      await loadAppointments();
    } catch (error) {
      const feedback = $('#booking-confirm-feedback');
      feedback.textContent = `Запись создана, но список записей не удалось обновить: ${error.message}`;
      feedback.hidden = false;
    }
  } catch (error) {
    if (error.message.includes('уже занято')) {
      await loadSlots();
    }
    showToast(error.message, 'error');
  }
});

$('#admin-service-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const values = Object.fromEntries(new FormData(formElement));
  const payload = {
    title: values.title.trim(),
    description: values.description.trim() || undefined,
    price: Number(values.price),
    durationMinutes: Number(values.durationMinutes),
    category: values.category.trim(),
  };
  try {
    await api('/services', { method: 'POST', body: payload });
    formElement.reset();
    await refreshCatalog();
    await loadAdminData();
    showToast('Услуга добавлена.');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('#admin-specialist-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const values = Object.fromEntries(new FormData(formElement));
  const payload = {
    fullName: values.fullName.trim(),
    specialization: values.specialization.trim(),
    imageUrl: values.imageUrl.trim() || null,
    bio: values.bio.trim() || undefined,
    workStartHour: Number(values.workStartHour),
    workEndHour: Number(values.workEndHour),
    isActive: true,
  };
  try {
    await api('/specialists', { method: 'POST', body: payload });
    formElement.reset();
    await refreshCatalog();
    showToast('Специалист добавлен.');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

renderBookingDates();
updateBookingSubmit();
updateHeader();
refreshCatalog().catch((error) => {
  serviceGrid.innerHTML = `<div class="loading-card">Не удалось загрузить каталог: ${escapeHtml(error.message)}. Убедись, что API запущен.</div>`;
  artistGrid.innerHTML = '<div class="loading-card">Список специалистов временно недоступен.</div>';
});
