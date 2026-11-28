const state = {
  services: [],
  specialists: [],
  token: localStorage.getItem('sonder-token') || '',
  user: JSON.parse(localStorage.getItem('sonder-user') || 'null'),
  authMode: 'login',
  selectedTime: '',
  toastTimer: null,
};

const $ = (selector) => document.querySelector(selector);
const serviceGrid = $('#service-grid');
const artistGrid = $('#artist-grid');
const serviceSelect = $('#booking-service');
const specialistSelect = $('#booking-specialist');
const dateInput = $('#booking-date');
const slotsElement = $('#time-slots');
const authDialog = $('#auth-dialog');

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
    PENDING: 'Ожидает подтверждения',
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

function showToast(message, type = 'success') {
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
      $('#booking').scrollIntoView({ behavior: 'smooth' });
      loadSlots();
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
      specialistSelect.value = button.dataset.bookSpecialist;
      $('#booking').scrollIntoView({ behavior: 'smooth' });
      loadSlots();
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

function populateBookingSelects() {
  serviceSelect.innerHTML = '<option value="">Выберите услугу</option>' + state.services.map((service) =>
    `<option value="${service.id}">${escapeHtml(service.title)} — ${formatPrice(service.price)} ₸ / ${service.durationMinutes} мин</option>`
  ).join('');
  specialistSelect.innerHTML = '<option value="">Выберите специалиста</option>' + state.specialists
    .filter((specialist) => specialist.isActive)
    .map((specialist) => `<option value="${specialist.id}">${escapeHtml(specialist.fullName)} — ${escapeHtml(specialist.specialization)}</option>`)
    .join('');
  enhanceSelect(serviceSelect);
  enhanceSelect(specialistSelect);
}

document.addEventListener('click', (event) => {
  document.querySelectorAll('.select-control.open').forEach((control) => {
    if (!control.contains(event.target)) closeCustomSelect(control);
  });
});

function generateTimeSlots(specialist, service, date, busySlots) {
  const durationMs = service.durationMinutes * 60_000;
  const results = [];
  for (let minutes = specialist.workStartHour * 60; minutes + service.durationMinutes <= specialist.workEndHour * 60; minutes += 30) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const slotDate = new Date(`${date}T${time}:00`);
    const slotEnd = new Date(slotDate.getTime() + durationMs);
    const occupied = busySlots.some((slot) => {
      const start = new Date(slot.appointmentDate);
      const end = new Date(slot.endTime);
      return slotDate < end && slotEnd > start;
    });
    if (!occupied && slotDate > new Date()) results.push(time);
  }
  return results;
}

async function loadSlots() {
  state.selectedTime = '';
  const specialistId = specialistSelect.value;
  const serviceId = serviceSelect.value;
  const date = dateInput.value;
  if (!specialistId || !serviceId || !date) {
    slotsElement.textContent = 'Выберите услугу, специалиста и дату.';
    return;
  }
  slotsElement.textContent = 'Проверяем расписание…';
  try {
    const [schedule, specialist] = await Promise.all([
      api(`/specialists/${specialistId}/schedule?date=${encodeURIComponent(date)}`, { token: '' }),
      Promise.resolve(state.specialists.find((item) => String(item.id) === specialistId)),
    ]);
    const service = state.services.find((item) => String(item.id) === serviceId);
    const slots = generateTimeSlots(specialist, service, date, schedule.busySlots || []);
    if (!slots.length) {
      slotsElement.textContent = 'На эту дату нет свободного времени. Попробуй другую.';
      return;
    }
    slotsElement.innerHTML = slots.map((time) => `<button class="time-chip" type="button" data-time="${time}">${time}</button>`).join('');
    slotsElement.querySelectorAll('[data-time]').forEach((button) => {
      button.addEventListener('click', () => {
        state.selectedTime = button.dataset.time;
        slotsElement.querySelectorAll('.time-chip').forEach((chip) => chip.classList.toggle('selected', chip === button));
      });
    });
  } catch (error) {
    slotsElement.textContent = error.message;
  }
}

function openAuth(mode = 'login') {
  setAuthMode(mode);
  authDialog.showModal();
}

function setAuthMode(mode) {
  state.authMode = mode;
  const register = mode === 'register';
  $('#auth-eyebrow').textContent = register ? 'РЕГИСТРАЦИЯ' : 'ЛИЧНЫЙ КАБИНЕТ';
  $('#auth-title').innerHTML = register ? 'Создать<br /><em>аккаунт.</em>' : 'Вход в<br /><em>аккаунт.</em>';
  $('#auth-submit').textContent = register ? 'СОЗДАТЬ АККАУНТ ↗' : 'ВОЙТИ ↗';
  $('#register-name-wrap').hidden = !register;
  $('#auth-name').required = register;
  $('#auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-switch').innerHTML = register
    ? 'Уже есть аккаунт? <span>Войти</span>'
    : 'Нет аккаунта? <span>Зарегистрироваться</span>';
}

function updateHeader() {
  const button = $('#account-button');
  const isAdmin = state.user?.role === 'ADMIN';
  $('#appointments-nav').hidden = !state.user;
  $('#appointments-nav').textContent = isAdmin ? 'Записи клиентов' : 'Мои записи';
  $('#appointments-eyebrow').textContent = isAdmin ? 'ЗАПИСИ КЛИЕНТОВ' : 'ЛИЧНЫЙ КАБИНЕТ';
  $('#appointments-title').innerHTML = isAdmin ? 'Записи<br /><em>клиентов.</em>' : 'Мои<br /><em>записи.</em>';
  $('#admin-nav').hidden = !isAdmin;
  if (!state.user) {
    button.textContent = 'Войти ↗';
    button.onclick = () => openAuth('login');
    $('#my-appointments').hidden = true;
    $('#admin-panel').hidden = true;
    return;
  }
  button.textContent = `${state.user.name.split(' ')[0]} · Выйти`;
  button.onclick = () => logout();
  $('#my-appointments').hidden = false;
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
  const appointments = await api('/appointments');
  if (!appointments.length) {
    container.innerHTML = '<div class="loading-card">Записей пока нет.</div>';
    return;
  }
  container.innerHTML = appointments.map((item) => `
    <article class="appointment-row">
      <div>
        <h3>${escapeHtml(item.service?.title || 'Запись в студию')}</h3>
        <p>${escapeHtml(item.specialist?.fullName || '')} · ${formatDate(item.appointmentDate)}</p>
      </div>
      <span class="appointment-status">${escapeHtml(formatAppointmentStatus(item.status))}</span>
      ${item.status !== 'CANCELLED' && item.status !== 'COMPLETED' ? `<button class="cancel-appointment" type="button" data-cancel-appointment="${item.id}">ОТМЕНИТЬ</button>` : ''}
    </article>
  `).join('');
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
  const [services, specialists, appointments] = await Promise.all([
    api('/services'),
    api('/specialists'),
    api('/appointments'),
  ]);
  $('#admin-service-count').textContent = `(${services.length})`;
  $('#admin-specialist-count').textContent = `(${specialists.length})`;
  $('#admin-appointment-count').textContent = `(${appointments.length})`;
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
      <button type="button" data-edit-specialist-image="${specialist.id}">${specialist.imageUrl ? 'ФОТО' : 'ДОБАВИТЬ ФОТО'}</button>
      <button type="button" data-toggle-specialist="${specialist.id}" data-active="${specialist.isActive}">${specialist.isActive ? 'ОТКЛЮЧИТЬ' : 'ВКЛЮЧИТЬ'}</button>
    </div>
  `).join('') || '<p>Специалистов пока нет.</p>';
  $('#admin-appointments').innerHTML = appointments.map((appointment) => `
    <div class="admin-list-row">
      <span>${escapeHtml(appointment.user?.name || 'Клиент')} · ${escapeHtml(appointment.service?.title || 'Услуга')}<small>${formatDate(appointment.appointmentDate)} · ${escapeHtml(formatAppointmentStatus(appointment.status))}</small></span>
      <select aria-label="Изменить статус записи ${appointment.id}" data-update-appointment="${appointment.id}">
        ${['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map((status) => `<option value="${status}" ${status === appointment.status ? 'selected' : ''}>${escapeHtml(formatAppointmentStatus(status))}</option>`).join('')}
      </select>
    </div>
  `).join('') || '<p>Записей пока нет.</p>';
  $('#admin-appointments').querySelectorAll('[data-update-appointment]').forEach(enhanceSelect);
  $('#admin-specialists').querySelectorAll('[data-edit-specialist-image]').forEach((button) => {
    button.addEventListener('click', async () => {
      const specialist = specialists.find((item) => String(item.id) === button.dataset.editSpecialistImage);
      const enteredUrl = prompt(
        `Ссылка на фото специалиста ${specialist.fullName}. Оставьте поле пустым, чтобы удалить фото.`,
        specialist.imageUrl || ''
      );
      if (enteredUrl === null) return;

      const imageUrl = enteredUrl.trim();
      try {
        await api(`/specialists/${specialist.id}`, {
          method: 'PATCH',
          body: { imageUrl: imageUrl || null },
        });
        await refreshCatalog();
        await loadAdminData();
        showToast(imageUrl ? 'Фото специалиста обновлено.' : 'Фото специалиста удалено.');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  });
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
  $('#admin-appointments').querySelectorAll('[data-update-appointment]').forEach((select) => {
    select.addEventListener('change', async () => {
      try {
        await api(`/appointments/${select.dataset.updateAppointment}`, { method: 'PATCH', body: { status: select.value } });
        await loadAdminData();
        showToast('Статус записи обновлён.');
      } catch (error) {
        showToast(error.message, 'error');
      }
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
$('#menu-button').addEventListener('click', () => $('.main-nav').classList.toggle('open'));
$('.main-nav').querySelectorAll('a').forEach((link) => link.addEventListener('click', () => $('.main-nav').classList.remove('open')));
[serviceSelect, specialistSelect, dateInput].forEach((element) => element.addEventListener('change', loadSlots));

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
  try {
    await api('/appointments', { method: 'POST', body: payload });
    formElement.reset();
    state.selectedTime = '';
    slotsElement.textContent = 'Запись создана. Увидимся в студии!';
    await loadAppointments();
    showToast('Запись создана. Увидимся совсем скоро.');
    $('#my-appointments').scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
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

dateInput.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
updateHeader();
refreshCatalog().catch((error) => {
  serviceGrid.innerHTML = `<div class="loading-card">Не удалось загрузить каталог: ${escapeHtml(error.message)}. Убедись, что API запущен.</div>`;
  artistGrid.innerHTML = '<div class="loading-card">Список специалистов временно недоступен.</div>';
});
