// js/app.js
let SESSION = null;
let CURRENT_EVENT = null;
let ACTIVE_PAGE = 'dashboard';

// Daftar Menu (otomatis disaring sesuai role Admin / Asatidz)
const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard',          icon: 'bi-grid-1x2',       roles: ['admin', 'asatidz', 'viewer'] },
  { id: 'santri',    label: 'Data Santri',        icon: 'bi-people',         roles: ['admin'] },
  { id: 'asatidz',   label: 'Asatidz & Halaqoh',  icon: 'bi-person-badge',   roles: ['admin'] },
  { id: 'absensi',   label: 'Absensi Harian',     icon: 'bi-calendar-check', roles: ['admin', 'asatidz','viewer'] },
  { id: 'imtihan',   label: 'Imtihan & Cetak PDF',icon: 'bi-award',          roles: ['admin', 'asatidz','viewer'] },
  { id: 'settings',  label: 'Pengaturan Event',   icon: 'bi-gear',           roles: ['admin'] }
];

// Cek apakah sudah login
async function initApp() {
  const raw = localStorage.getItem('nyantri_session');
  if (!raw) {
    window.location.href = 'index.html';
    return;
  }
  SESSION = JSON.parse(raw);

  try {
    CURRENT_EVENT = await getActiveEvent();
    document.getElementById('sidebarEventTitle').textContent = CURRENT_EVENT.title;
    document.getElementById('sidebarRole').textContent = SESSION.role === 'admin'
      ? 'Administrator'
      : `Asatidz · Halaqoh ${SESSION.halaqoh_no || '-'}`;
    document.getElementById('userBadge').innerHTML = `<i class="bi bi-person-circle me-1"></i> ${SESSION.name}`;

    renderMenus();
    navigateTo('dashboard');
  } catch (err) {
    console.error(err);
    Swal.fire('Error', 'Gagal memuat data event dari Supabase.', 'error');
  }
}

function renderMenus() {
  const allowed = MENU_ITEMS.filter(m => m.roles.includes(SESSION.role));
  const html = allowed.map(m => `
    <a href="#" class="menu-link ${ACTIVE_PAGE === m.id ? 'active' : ''}"
       onclick="navigateTo('${m.id}'); return false;">
      <i class="bi ${m.icon}"></i>
      <span>${m.label}</span>
    </a>
  `).join('');

  document.getElementById('desktopMenu').innerHTML = html;
  document.getElementById('mobileMenu').innerHTML = html;
}

function navigateTo(pageId) {
  ACTIVE_PAGE = pageId;
  const item = MENU_ITEMS.find(m => m.id === pageId);
  document.getElementById('pageTitle').textContent = item ? item.label : 'Dashboard';
  renderMenus();

  // Tutup sidebar mobile otomatis setelah klik menu
  const offcanvasEl = document.getElementById('mobileSidebar');
  const bsOffcanvas = bootstrap.Offcanvas.getInstance(offcanvasEl);
  if (bsOffcanvas) bsOffcanvas.hide();

  // Panggil halaman sesuai menu
  if (pageId === 'dashboard') return renderDashboard();
  if (pageId === 'santri' && typeof renderSantri === 'function') return renderSantri();
  if (pageId === 'asatidz' && typeof renderAsatidz === 'function') return renderAsatidz();
  if (pageId === 'absensi' && typeof renderAbsensi === 'function') return renderAbsensi();
  if (pageId === 'imtihan' && typeof renderImtihan === 'function') return renderImtihan();
  if (pageId === 'settings' && typeof renderSettings === 'function') return renderSettings();

  // Jika modul belum dibuat
  document.getElementById('pageContent').innerHTML = `
    <div class="card card-modern p-5 text-center">
      <i class="bi bi-tools text-success fs-1 mb-2"></i>
      <h5 class="fw-bold">Halaman "${item.label}" Siap Dibuat</h5>
      <p class="text-secondary small mb-0">Kita akan mengisi modul ini di tahap berikutnya.</p>
    </div>
  `;
}

// Halaman Dashboard Ringkas
async function renderDashboard() {
  const container = document.getElementById('pageContent');
  container.innerHTML = `<div class="text-center py-5 text-secondary small">Memuat ringkasan...</div>`;

  const today = new Date().toISOString().split('T')[0];

  const [resSantri, resAsatidz, resImtihan, resAbsen] = await Promise.all([
    db.from('santri').select('id, jenis_kelamin', { count: 'exact' }).eq('event_id', CURRENT_EVENT.id),
    db.from('asatidz').select('id', { count: 'exact' }).eq('event_id', CURRENT_EVENT.id),
    db.from('imtihan').select('id', { count: 'exact' }).eq('event_id', CURRENT_EVENT.id),
    db.from('attendance').select('status').eq('event_id', CURRENT_EVENT.id).eq('tanggal', today)
  ]);

  const totalSantri = resSantri.count || 0;
  const totalAsatidz = resAsatidz.count || 0;
  const totalImtihan = resImtihan.count || 0;
  const hadirHariIni = (resAbsen.data || []).filter(a => a.status === 'H').length;

  container.innerHTML = `
    <div class="card card-modern p-4 mb-4" style="background: linear-gradient(135deg, #059669, #047857); color: #fff;">
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
        <div>
          <span class="badge bg-white text-success rounded-pill mb-2">Event Aktif</span>
          <h4 class="fw-bold mb-1">${CURRENT_EVENT.title}</h4>
          <div class="small opacity-75">
            <i class="bi bi-calendar3 me-1"></i> ${CURRENT_EVENT.date_text} &nbsp;·&nbsp;
            <i class="bi bi-geo-alt me-1"></i> ${CURRENT_EVENT.location}
          </div>
        </div>
        ${SESSION.role === 'admin' ? `
          <button onclick="navigateTo('settings')" class="btn btn-light btn-sm fw-semibold rounded-3 align-self-start align-self-md-center">
            <i class="bi bi-pencil-square me-1"></i> Edit Event
          </button>
        ` : ''}
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-6 col-lg-3">
        <div class="card card-modern p-3 h-100">
          <div class="d-flex align-items-center justify-content-between mb-2">
            <span class="text-secondary small fw-medium">Total Santri</span>
            <div class="stat-icon bg-success-subtle text-success"><i class="bi bi-people"></i></div>
          </div>
          <h3 class="fw-bold mb-0">${totalSantri}</h3>
        </div>
      </div>

      <div class="col-6 col-lg-3">
        <div class="card card-modern p-3 h-100">
          <div class="d-flex align-items-center justify-content-between mb-2">
            <span class="text-secondary small fw-medium">Total Asatidz</span>
            <div class="stat-icon bg-primary-subtle text-primary"><i class="bi bi-person-badge"></i></div>
          </div>
          <h3 class="fw-bold mb-0">${totalAsatidz}</h3>
        </div>
      </div>

      <div class="col-6 col-lg-3">
        <div class="card card-modern p-3 h-100">
          <div class="d-flex align-items-center justify-content-between mb-2">
            <span class="text-secondary small fw-medium">Hadir Hari Ini</span>
            <div class="stat-icon bg-info-subtle text-info"><i class="bi bi-calendar-check"></i></div>
          </div>
          <h3 class="fw-bold mb-0">${hadirHariIni}</h3>
        </div>
      </div>

      <div class="col-6 col-lg-3">
        <div class="card card-modern p-3 h-100">
          <div class="d-flex align-items-center justify-content-between mb-2">
            <span class="text-secondary small fw-medium">Nilai Imtihan</span>
            <div class="stat-icon bg-warning-subtle text-warning"><i class="bi bi-award"></i></div>
          </div>
          <h3 class="fw-bold mb-0">${totalImtihan} <span class="fs-6 text-secondary fw-normal">/ ${totalSantri}</span></h3>
        </div>
      </div>
    </div>

    <div class="card card-modern p-4">
      <h6 class="fw-bold mb-3">Langkah Cepat</h6>
      <div class="d-flex flex-wrap gap-2">
        ${SESSION.role === 'admin' ? `
          <button onclick="navigateTo('asatidz')" class="btn btn-outline-success btn-sm rounded-3">
            <i class="bi bi-person-plus me-1"></i> Kelola Asatidz & Kode Akses
          </button>
          <button onclick="navigateTo('santri')" class="btn btn-outline-success btn-sm rounded-3">
            <i class="bi bi-file-earmark-excel me-1"></i> Import / Kelola Santri
          </button>
        ` : ''}
        <button onclick="navigateTo('absensi')" class="btn btn-outline-primary btn-sm rounded-3">
          <i class="bi bi-check2-square me-1"></i> Mulai Absensi
        </button>
        <button onclick="navigateTo('imtihan')" class="btn btn-outline-warning text-dark btn-sm rounded-3">
          <i class="bi bi-file-earmark-pdf me-1"></i> Input Imtihan & Cetak PDF
        </button>
      </div>
    </div>
  `;
}

function logout() {
  localStorage.removeItem('nyantri_session');
  window.location.href = 'index.html';
}

initApp();