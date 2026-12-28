const API_URL = "https://script.google.com/macros/s/AKfycbw3FLmWeDJ-IjP11ZY3ES9vy-sZ4RKI50CxNoxtIVaPYrrcKU5QxOoz-K05jQd9uwHdTA/exec";

function getLocalToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

let isSavingAttendance = false;

let state = {
  user: JSON.parse(localStorage.getItem('att_user') || 'null'),
  lang: localStorage.getItem('att_lang') || 'en',
  dark: localStorage.getItem('att_dark') === '1',
  students: [],
  attDraft: {},
  history: [],
  serverLocked: {}, // key: `${class_name}::${YYYY-MM-DD}` -> boolean
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  selectedDate: getLocalToday()
};

const i18n = {
  en: {
    appTitle: "Attendance Portal", appSub: "Teacher Workspace",
    username: "Username", password: "Password", loginBtn: "Sign In",
    markAll: "Mark All Present", saveAtt: "Save Attendance",
    alreadySaved: "Already Saved ✓",
    total: "Total", present: "Present", absent: "Absent", excused: "Excused",
    studentsTitle: "Students", addStudent: "+ Add New Student",
    settingsTitle: "Settings", language: "Language", theme: "Appearance",
    logout: "Log Out",
    navAtt: "Take Att", navStudents: "Students", navHistory: "History", navSettings: "Settings",
    studentName: "Name", gender: "Gender", level: "Level", phone: "Phone",
    cancel: "Cancel", save: "Save", notePlaceholder: "Reason for excuse..."
  },
  kh: {
    appTitle: "ប្រព័ន្ធវត្តមាន", appSub: "កន្លែងធ្វើការគ្រូ",
    username: "ឈ្មោះអ្នកប្រើ", password: "ពាក្យសម្ងាត់", loginBtn: "ចូលគណនី",
    markAll: "វត្តមានទាំងអស់", saveAtt: "រក្សាទុកវត្តមាន",
    alreadySaved: "បានរក្សាទុករួចហើយ ✓",
    total: "សរុប", present: "វត្តមាន", absent: "អវត្តមាន", excused: "សុំច្បាប់",
    studentsTitle: "សិស្ស", addStudent: "+ បន្ថែមសិស្សថ្មី",
    settingsTitle: "ការកំណត់", language: "ភាសា", theme: "រូបរាង",
    logout: "ចាកចេញ",
    navAtt: "ស្រង់វត្តមាន", navStudents: "សិស្ស", navHistory: "ប្រវត្តិ", navSettings: "ការកំណត់",
    studentName: "ឈ្មោះ", gender: "ភេទ", level: "កម្រិត", phone: "លេខទូរស័ព្ទ",
    cancel: "បោះបង់", save: "រក្សាទុក", notePlaceholder: "មូលហេតុសុំច្បាប់..."
  }
};

function t(key) { return (i18n[state.lang] && i18n[state.lang][key]) || key; }

function lockKey(dateStr, className = state.user?.class_name || '') {
  return `${String(className).trim()}::${String(dateStr || '').trim().slice(0, 10)}`;
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  const langBtn = document.getElementById('langBtnTop');
  if (langBtn) langBtn.textContent = state.lang === 'en' ? 'KH' : 'EN';
}

function applyTheme() {
  document.body.classList.toggle('dark', state.dark);
  const themeBtn = document.getElementById('themeBtnTop');
  if (themeBtn) themeBtn.textContent = state.dark ? '☀️' : '🌙';
}

function toggleLang() {
  state.lang = state.lang === 'en' ? 'kh' : 'en';
  localStorage.setItem('att_lang', state.lang);
  applyI18n();
  renderAttList();
  renderHistoryDay();
}

function toggleTheme() {
  state.dark = !state.dark;
  localStorage.setItem('att_dark', state.dark ? '1' : '0');
  applyTheme();
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2600);
}

function isDateSaved(dateStr) {
  const key = lockKey(dateStr);
  if (state.serverLocked[key]) return true;
  return state.history.some(h => String(h.date || '').slice(0, 10) === dateStr);
}

async function syncAttendanceLock(dateStr, className = state.user?.class_name) {
  if (!API_URL || !dateStr || !className) return;
  const key = lockKey(dateStr, className);
  try {
    const url = `${API_URL}?action=attendanceStatus&date=${encodeURIComponent(dateStr)}&class_name=${encodeURIComponent(className)}`;
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    if (data && typeof data.alreadySaved === 'boolean') {
      state.serverLocked[key] = data.alreadySaved;
      updateSaveState(dateStr);
    }
  } catch (err) {
    console.error('Failed to sync attendance lock:', err);
  }
}

function updateSaveState(dateStr) {
  const saved = isDateSaved(dateStr);
  const saveBtn = document.getElementById('saveAttBtn');
  if (saveBtn) {
    saveBtn.disabled = saved || isSavingAttendance;
    saveBtn.dataset.locked = saved ? 'true' : 'false';
    saveBtn.textContent = saved ? t('alreadySaved') : t('saveAtt');
  }
  const summary = document.getElementById('attSummary');
  if (summary) {
    if (saved) {
      const recs = state.history.filter(h => String(h.date || '').slice(0, 10) === dateStr);
      document.getElementById('sumTotal').textContent = recs.length;
      document.getElementById('sumPresent').textContent = recs.filter(r => r.status === 'Present').length;
      document.getElementById('sumAbsent').textContent = recs.filter(r => r.status === 'Absent').length;
      document.getElementById('sumExcused').textContent = recs.filter(r => r.status === 'Excused').length;
      summary.classList.remove('hidden');
    } else {
      summary.classList.add('hidden');
    }
  }
}

async function api(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

async function apiGet(params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${API_URL}?${qs}`);
  return res.json();
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  try {
    const res = await api({
      action: 'login',
      username: document.getElementById('loginUser').value.trim(),
      password: document.getElementById('loginPass').value
    });
    if (!res.ok) return toast(res.message || 'Login failed');
    state.user = res.user;
    localStorage.setItem('att_user', JSON.stringify(res.user));
    initApp();
  } catch {
    toast('Connection error');
  } finally {
    btn.disabled = false;
  }
}

function logout() {
  localStorage.removeItem('att_user');
  state.user = null;
  state.serverLocked = {};
  document.getElementById('appScreen').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
}

function switchTab(tab) {
  ['att', 'students', 'history', 'settings'].forEach(name => {
    document.getElementById(`view-${name}`).classList.toggle('hidden', name !== tab);
    document.getElementById(`nav-${name}`).classList.toggle('active', name === tab);
  });
  if (tab === 'history') {
    renderCalendar();
    renderHistoryDay();
  }
  if (tab === 'att') {
    renderAttList();
    syncAttendanceLock(state.selectedDate, state.user?.class_name);
  }
}

async function loadData() {
  try {
    const className = state.user.class_name;
    const dateStr = (document.getElementById('attDate')?.value) || state.selectedDate || getLocalToday();

    const [stRes, hiRes] = await Promise.all([
      apiGet({ action: 'students', class_name: className }).catch(() => api({ action: 'getStudents', class_name: className })),
      apiGet({ action: 'history', class_name: className }).catch(() => api({ action: 'getHistory', class_name: className }))
    ]);

    if (stRes && stRes.ok) state.students = stRes.students || [];
    if (hiRes && hiRes.ok) state.history = hiRes.history || hiRes.records || [];

    renderAttList();
    renderStudentsList();
    renderCalendar();
    renderHistoryDay();

    await syncAttendanceLock(dateStr, className);
  } catch {
    toast('Failed to load data');
  }
}

function renderAttList() {
  const container = document.getElementById('attList');
  const dateInput = document.getElementById('attDate');
  const dateStr = (dateInput && dateInput.value) || state.selectedDate || getLocalToday();
  if (dateInput && !dateInput.value) dateInput.value = dateStr;
  state.selectedDate = dateStr;

  if (!state.students.length) {
    container.innerHTML = `<div class="empty-state">No students yet. Add them in the Students tab.</div>`;
    updateSaveState(dateStr);
    return;
  }

  const saved = isDateSaved(dateStr);
  const savedRecs = saved ? state.history.filter(h => String(h.date || '').slice(0, 10) === dateStr) : [];

  container.innerHTML = state.students.map((s, i) => {
    const sid = s.id || s.name;
    let entry;
    if (saved) {
      const match = savedRecs.find(r => (r.id && r.id === s.id) || (r.student_name || r.name) === s.name);
      entry = match ? { status: match.status, note: match.note || '' } : { status: 'Present', note: '' };
    } else {
      entry = state.attDraft[sid] || { status: 'Present', note: '' };
      state.attDraft[sid] = entry;
    }

    const dis = saved ? 'disabled' : '';
    return `
      <div class="student-row">
        <div class="student-line">
          <div class="student-info">
            <div class="num-badge">${i + 1}</div>
            <div class="student-name">${escapeHtml(s.name)}</div>
          </div>
          <div class="status-group">
            <button class="status-btn present ${entry.status === 'Present' ? 'active' : ''}" ${dis} onclick="setStatus('${escapeAttr(sid)}','Present')">${t('present')}</button>
            <button class="status-btn absent ${entry.status === 'Absent' ? 'active' : ''}" ${dis} onclick="setStatus('${escapeAttr(sid)}','Absent')">${t('absent')}</button>
            <button class="status-btn excused ${entry.status === 'Excused' ? 'active' : ''}" ${dis} onclick="setStatus('${escapeAttr(sid)}','Excused')">${t('excused')}</button>
          </div>
        </div>
        ${entry.status === 'Excused' ? `<input class="note-input" ${dis} placeholder="${t('notePlaceholder')}" value="${escapeHtml(entry.note || '')}" oninput="setNote('${escapeAttr(sid)}', this.value)" />` : ''}
      </div>
    `;
  }).join('');

  updateSaveState(dateStr);
}

function setStatus(id, status) {
  if (isDateSaved(document.getElementById('attDate').value)) return;
  if (!state.attDraft[id]) state.attDraft[id] = { status, note: '' };
  state.attDraft[id].status = status;
  if (status !== 'Excused') state.attDraft[id].note = '';
  renderAttList();
}

function setNote(id, val) {
  if (isDateSaved(document.getElementById('attDate').value)) return;
  if (!state.attDraft[id]) state.attDraft[id] = { status: 'Excused', note: val };
  else state.attDraft[id].note = val;
}

function markAllPresent() {
  if (isDateSaved(document.getElementById('attDate').value)) {
    return toast(t('alreadySaved'));
  }
  state.students.forEach(s => {
    const sid = s.id || s.name;
    state.attDraft[sid] = { status: 'Present', note: '' };
  });
  renderAttList();
}

async function saveAttendance() {
  if (isSavingAttendance) return;
  if (!state.students.length) return toast('No students to save');
  const date = document.getElementById('attDate').value || getLocalToday();
  if (isDateSaved(date)) return toast(t('alreadySaved'));

  isSavingAttendance = true;
  const btn = document.getElementById('saveAttBtn');
  if (btn) btn.disabled = true;

  const records = state.students.map(s => {
    const sid = s.id || s.name;
    const entry = state.attDraft[sid] || { status: 'Present', note: '' };
    return {
      id: sid,
      name: s.name,
      student_name: s.name,
      status: entry.status,
      note: entry.status === 'Excused' ? entry.note : ''
    };
  });

  try {
    const res = await api({
      action: 'saveAttendance',
      date,
      class_name: state.user.class_name,
      updated_by: state.user.username,
      records
    });

    if (res.code === 'ALREADY_SAVED' || res.alreadySaved) {
      state.serverLocked[lockKey(date)] = true;
      renderAttList();
      return toast(t('alreadySaved'));
    }

    if (!res.ok) {
      updateSaveState(date);
      return toast(res.message || 'Save failed');
    }

    state.serverLocked[lockKey(date)] = true;
    state.history = state.history
      .filter(h => String(h.date || '').slice(0, 10) !== date)
      .concat(records.map(r => ({ ...r, date })));

    renderAttList();
    renderCalendar();
    renderHistoryDay();
    toast('Attendance saved!');
  } catch {
    updateSaveState(date);
    toast('Connection error');
  } finally {
    isSavingAttendance = false;
    updateSaveState(date);
  }
}

function renderStudentsList() {
  const container = document.getElementById('studentsList');
  if (!state.students.length) {
    container.innerHTML = `<div class="empty-state">No students yet. Tap "+ Add New Student".</div>`;
    return;
  }
  container.innerHTML = state.students.map((s, i) => `
    <div class="student-row">
      <div class="student-info" style="width:100%; justify-content:space-between;">
        <div style="display:flex; align-items:center; gap:9px;">
          <div class="num-badge">${i + 1}</div>
          <div>
            <div class="student-name">${escapeHtml(s.name)}</div>
            <div class="student-meta">
              <span>${escapeHtml(s.level || '')}</span>
              ${s.phone ? `<span>· ${escapeHtml(s.phone)}</span>` : ''}
            </div>
          </div>
        </div>
        <span class="pill-btn" style="font-size:11px;">${escapeHtml(s.gender || '')}</span>
      </div>
    </div>
  `).join('');
}

function openAddStudent() { document.getElementById('addStudentModal').classList.remove('hidden'); }
function closeModals() { document.getElementById('addStudentModal').classList.add('hidden'); }

async function handleAddStudent(e) {
  e.preventDefault();
  const btn = document.getElementById('addStBtn');
  btn.disabled = true;
  const studentPayload = {
    name: document.getElementById('stName').value.trim(),
    gender: document.getElementById('stGender').value,
    level: document.getElementById('stLevel').value.trim(),
    phone: document.getElementById('stPhone').value.trim()
  };
  try {
    const res = await api({
      action: 'addStudent',
      class_name: state.user.class_name,
      ...studentPayload
    });
    if (!res.ok) return toast(res.message || 'Failed');
    state.students.push(res.student || studentPayload);
    e.target.reset();
    closeModals();
    renderStudentsList();
    renderAttList();
    toast('Student added!');
  } catch {
    toast('Connection error');
  } finally {
    btn.disabled = false;
  }
}

function shiftMonth(delta) {
  state.calMonth += delta;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  renderCalendar();
}

function renderCalendar() {
  const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  document.getElementById('calTitle').textContent = `${monthNames[state.calMonth]} ${state.calYear}`;
  const grid = document.getElementById('calGrid');
  const dows = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join('');

  const firstDay = new Date(state.calYear, state.calMonth, 1).getDay();
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) html += `<div class="cal-day empty"></div>`;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${state.calYear}-${String(state.calMonth + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const recs = state.history.filter(h => String(h.date || '').slice(0, 10) === dateStr);
    let dot = '';
    if (recs.length) {
      const hasAbsent = recs.some(r => r.status === 'Absent');
      const hasExcused = recs.some(r => r.status === 'Excused');
      dot = `<span class="cal-dot ${hasAbsent ? 'bad' : hasExcused ? 'warn' : ''}"></span>`;
    }
    html += `<button class="cal-day ${state.selectedDate === dateStr ? 'selected' : ''}" onclick="selectDate('${dateStr}')">${d}${dot}</button>`;
  }
  grid.innerHTML = html;
}

function selectDate(dateStr) {
  state.selectedDate = dateStr;
  renderCalendar();
  renderHistoryDay();
}

function renderHistoryDay() {
  document.getElementById('histDayTitle').textContent = state.selectedDate;
  const list = document.getElementById('histDayList');
  const recs = state.history.filter(h => String(h.date || '').slice(0, 10) === state.selectedDate);
  if (!recs.length) {
    list.innerHTML = `<div class="empty-state">No attendance saved for this date.</div>`;
    return;
  }
  list.innerHTML = recs.map((r, i) => {
    const label = r.student_name || r.name || '';
    const statusKey = String(r.status || '').toLowerCase();
    return `
      <div class="student-row">
        <div class="student-line">
          <div class="student-info">
            <div class="num-badge">${i + 1}</div>
            <div>
              <div class="student-name">${escapeHtml(label)}</div>
              ${r.status === 'Excused' && r.note ? `<div class="student-meta">${escapeHtml(r.note)}</div>` : ''}
            </div>
          </div>
          <span class="badge badge-${statusKey}">${t(statusKey)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str || '');
  return div.innerHTML;
}

function escapeAttr(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function initApp() {
  state.selectedDate = getLocalToday();
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('hidden');
  document.getElementById('headerTeacher').textContent = state.user.full_name;
  document.getElementById('headerClass').textContent = state.user.class_name;
  document.getElementById('setTeacherName').textContent = state.user.full_name;
  document.getElementById('setTeacherMeta').textContent = `@${state.user.username} · ${state.user.class_name}`;

  const dateInput = document.getElementById('attDate');
  if (dateInput) {
    dateInput.value = state.selectedDate;
    dateInput.onchange = () => {
      state.selectedDate = dateInput.value || getLocalToday();
      renderAttList();
      syncAttendanceLock(state.selectedDate, state.user?.class_name);
    };
  }

  applyI18n();
  loadData();
}

applyTheme();
applyI18n();
if (state.user) initApp();