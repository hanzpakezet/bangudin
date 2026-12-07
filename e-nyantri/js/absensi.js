// js/absensi.js
let ABSEN_SANTRI = [];
let ABSEN_ASATIDZ = [];
let ABSEN_MAP = {}; // { santri_id: { status, catatan } }
let ABSEN_DATE = '';
let ABSEN_HALAQOH = 'all';

function getTodayLocal() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

async function renderAbsensi() {
  const container = document.getElementById('pageContent');
  container.innerHTML = `<div class="text-center py-5 text-secondary small">Memuat data absensi...</div>`;

  if (!ABSEN_DATE) ABSEN_DATE = getTodayLocal();
  if (SESSION.role === 'asatidz') ABSEN_HALAQOH = SESSION.asatidz_id;

  const santriQuery = db
    .from('santri')
    .select('id, nama_lengkap, jenis_kelamin, halaqoh_no, asatidz_id')
    .eq('event_id', CURRENT_EVENT.id)
    .order('nama_lengkap', { ascending: true });

  if (SESSION.role === 'asatidz') {
    santriQuery.eq('asatidz_id', SESSION.asatidz_id);
  }

  const [resSantri, resAsatidz] = await Promise.all([
    santriQuery,
    db.from('asatidz').select('id, nama, halaqoh_no').eq('event_id', CURRENT_EVENT.id).order('halaqoh_no', { ascending: true })
  ]);

  if (resSantri.error) {
    console.error(resSantri.error);
    return Swal.fire('Error', 'Gagal memuat daftar santri.', 'error');
  }

  ABSEN_SANTRI = resSantri.data || [];
  ABSEN_ASATIDZ = resAsatidz.data || [];

  container.innerHTML = `
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Absensi Harian</h5>
        <p class="text-secondary small mb-0">Ketuk status H / I / S / A — data otomatis tersimpan ke database.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        ${SESSION.role !== 'viewer' ? `
          <button class="btn btn-brand btn-sm rounded-3" onclick="markAllHadir()">
            <i class="bi bi-check-all me-1"></i> Hadir Semua
          </button>
        ` : ''}
        ${(SESSION.role === 'admin' || SESSION.role === 'viewer') ? `
          <button class="btn btn-outline-success btn-sm rounded-3" onclick="exportAbsensiExcel()">
            <i class="bi bi-file-earmark-excel me-1"></i> Export Rekap
          </button>
        ` : ''}
      </div>
    </div>

    <!-- Filter Tanggal & Halaqoh -->
    <div class="card card-modern p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-6 col-md-3">
          <label class="form-label small fw-semibold mb-1">Tanggal</label>
          <input type="date" id="absenDateInput" class="form-control form-control-sm" value="${ABSEN_DATE}" onchange="onAbsenDateChange()">
        </div>
        ${(SESSION.role === 'admin' || SESSION.role === 'viewer') ? `
          <div class="col-6 col-md-4">
            <label class="form-label small fw-semibold mb-1">Filter Halaqoh</label>
            <select id="absenHalaqohFilter" class="form-select form-select-sm" onchange="onAbsenHalaqohChange()">
              <option value="all">Semua Halaqoh</option>
              ${ABSEN_ASATIDZ.map(a => `
                <option value="${a.id}" ${ABSEN_HALAQOH === a.id ? 'selected' : ''}>
                  H-${a.halaqoh_no || '-'} · ${a.nama}
                </option>
              `).join('')}
            </select>
          </div>
        ` : `
          <div class="col-6 col-md-4">
            <label class="form-label small fw-semibold mb-1">Halaqoh Anda</label>
            <input type="text" class="form-control form-control-sm bg-light" value="H-${SESSION.halaqoh_no || '-'} · ${SESSION.name}" readonly>
          </div>
        `}
        <div class="col-12 col-md-5">
          <label class="form-label small fw-semibold mb-1">Cari Nama Santri</label>
          <input type="text" id="absenSearchInput" class="form-control form-control-sm" placeholder="Ketik nama santri..." oninput="renderAbsensiList()">
        </div>
      </div>

      <!-- Ringkasan Kehadiran -->
      <div class="d-flex flex-wrap gap-2 mt-3 pt-2 border-top small" id="absenSummary"></div>
    </div>

    <!-- Daftar Santri (Ramah HP) -->
    <div id="absenListContainer" class="d-flex flex-column gap-2"></div>
  `;

  await loadAttendanceForDate();
}

async function onAbsenDateChange() {
  ABSEN_DATE = document.getElementById('absenDateInput').value;
  await loadAttendanceForDate();
}

function onAbsenHalaqohChange() {
  ABSEN_HALAQOH = document.getElementById('absenHalaqohFilter').value;
  renderAbsensiList();
}

async function loadAttendanceForDate() {
  const listEl = document.getElementById('absenListContainer');
  listEl.innerHTML = `<div class="text-center py-4 text-secondary small">Mengambil data absensi tanggal ${ABSEN_DATE}...</div>`;

  const { data, error } = await db
    .from('attendance')
    .select('santri_id, status, catatan')
    .eq('event_id', CURRENT_EVENT.id)
    .eq('tanggal', ABSEN_DATE);

  if (error) {
    console.error(error);
    return Swal.fire('Error', 'Gagal memuat absensi.', 'error');
  }

  ABSEN_MAP = {};
  (data || []).forEach(row => {
    ABSEN_MAP[row.santri_id] = { status: row.status, catatan: row.catatan || '' };
  });

  renderAbsensiList();
}

function getFilteredAbsenSantri() {
  const q = (document.getElementById('absenSearchInput')?.value || '').toLowerCase();
  return ABSEN_SANTRI.filter(s => {
    const matchH = SESSION.role === 'asatidz' || ABSEN_HALAQOH === 'all' || s.asatidz_id === ABSEN_HALAQOH;
    const matchQ = (s.nama_lengkap || '').toLowerCase().includes(q);
    return matchH && matchQ;
  });
}

function renderAbsensiList() {
  const list = getFilteredAbsenSantri();
  const listEl = document.getElementById('absenListContainer');
  const sumEl = document.getElementById('absenSummary');

  // Hitung ringkasan
  let cH = 0, cI = 0, cS = 0, cA = 0, cBelum = 0;
  list.forEach(s => {
    const st = ABSEN_MAP[s.id]?.status;
    if (st === 'H') cH++;
    else if (st === 'I') cI++;
    else if (st === 'S') cS++;
    else if (st === 'A') cA++;
    else cBelum++;
  });

  sumEl.innerHTML = `
    <span class="badge bg-secondary-subtle text-dark rounded-pill px-3 py-2">Total: ${list.length}</span>
    <span class="badge bg-success-subtle text-success rounded-pill px-3 py-2">Hadir: ${cH}</span>
    <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-2">Izin: ${cI}</span>
    <span class="badge bg-warning-subtle text-warning-emphasis rounded-pill px-3 py-2">Sakit: ${cS}</span>
    <span class="badge bg-danger-subtle text-danger rounded-pill px-3 py-2">Alpa: ${cA}</span>
    <span class="badge bg-light text-secondary border rounded-pill px-3 py-2">Belum: ${cBelum}</span>
  `;

  if (list.length === 0) {
    listEl.innerHTML = `
      <div class="card card-modern p-4 text-center text-secondary small">
        Tidak ada santri untuk ditampilkan. Pastikan santri sudah ditambahkan dan dibagi Halaqoh.
      </div>
    `;
    return;
  }

  const statuses = [
    { code: 'H', label: 'H', activeClass: 'btn-success', outlineClass: 'btn-outline-success' },
    { code: 'I', label: 'I', activeClass: 'btn-primary', outlineClass: 'btn-outline-primary' },
    { code: 'S', label: 'S', activeClass: 'btn-warning text-dark', outlineClass: 'btn-outline-warning text-dark' },
    { code: 'A', label: 'A', activeClass: 'btn-danger', outlineClass: 'btn-outline-danger' }
  ];

  listEl.innerHTML = list.map((s, idx) => {
    const currentStatus = ABSEN_MAP[s.id]?.status || '';
    const isLaki = (s.jenis_kelamin || '').toLowerCase().includes('laki');

    let statusHtml = '';
    if (SESSION.role === 'viewer') {
      const badgeMap = {
        H: '<span class="badge bg-success px-3 py-2">Hadir</span>',
        I: '<span class="badge bg-primary px-3 py-2">Izin</span>',
        S: '<span class="badge bg-warning text-dark px-3 py-2">Sakit</span>',
        A: '<span class="badge bg-danger px-3 py-2">Alpa</span>'
      };
      statusHtml = badgeMap[currentStatus] || '<span class="badge bg-light text-secondary border px-3 py-2">Belum diabsen</span>';
    } else {
      statusHtml = statuses.map(st => {
        const isActive = currentStatus === st.code;
        return `
          <button type="button"
                  class="btn btn-sm fw-bold ${isActive ? st.activeClass : st.outlineClass}"
                  style="min-width: 38px;"
                  onclick="setAbsenStatus('${s.id}', '${st.code}')">
            ${st.label}
          </button>
        `;
      }).join('');
    }

    return `
      <div class="card card-modern px-3 py-2">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex align-items-center gap-2">
            <span class="text-secondary small fw-semibold" style="min-width: 24px;">${idx + 1}.</span>
            <div>
              <div class="fw-semibold small">${s.nama_lengkap}</div>
              <div class="text-secondary" style="font-size: 0.72rem;">
                Halaqoh ${s.halaqoh_no || '-'} · ${isLaki ? 'Laki-laki' : 'Perempuan'}
              </div>
            </div>
          </div>
          <div class="d-flex gap-1">
            ${statusHtml}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function setAbsenStatus(santriId, status) {
  if (SESSION.role === 'viewer') return;
  // Update tampilan langsung agar terasa instan
  ABSEN_MAP[santriId] = { status, catatan: ABSEN_MAP[santriId]?.catatan || '' };
  renderAbsensiList();

  const payload = {
    event_id: CURRENT_EVENT.id,
    santri_id: santriId,
    tanggal: ABSEN_DATE,
    status
  };

  const { error } = await db
    .from('attendance')
    .upsert(payload, { onConflict: 'santri_id,tanggal' });

  if (error) {
    console.error(error);
    Swal.fire('Gagal Menyimpan', error.message, 'error');
  }
}

async function markAllHadir() {
  if (SESSION.role === 'viewer') return;
  const list = getFilteredAbsenSantri();
  if (list.length === 0) return;

  const confirm = await Swal.fire({
    title: 'Tandai Hadir Semua?',
    text: `${list.length} santri pada tanggal ${ABSEN_DATE} akan ditandai Hadir (H).`,
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Ya, Hadir Semua',
    cancelButtonText: 'Batal'
  });
  if (!confirm.isConfirmed) return;

  const rows = list.map(s => ({
    event_id: CURRENT_EVENT.id,
    santri_id: s.id,
    tanggal: ABSEN_DATE,
    status: 'H'
  }));

  const { error } = await db
    .from('attendance')
    .upsert(rows, { onConflict: 'santri_id,tanggal' });

  if (error) return Swal.fire('Gagal', error.message, 'error');

  list.forEach(s => { ABSEN_MAP[s.id] = { status: 'H', catatan: '' }; });
  renderAbsensiList();
  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Semua ditandai Hadir', showConfirmButton: false, timer: 1500 });
}

// Export Rekap Seluruh Tanggal ke Excel (.xlsx)
async function exportAbsensiExcel() {
  Swal.fire({ title: 'Menyiapkan Rekap Excel...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const { data: allAbsen, error } = await db
      .from('attendance')
      .select('santri_id, tanggal, status')
      .eq('event_id', CURRENT_EVENT.id)
      .order('tanggal', { ascending: true });

    if (error) throw error;

    const uniqueDates = [...new Set((allAbsen || []).map(a => a.tanggal))].sort();
    const map = {};
    (allAbsen || []).forEach(a => {
      if (!map[a.santri_id]) map[a.santri_id] = {};
      map[a.santri_id][a.tanggal] = a.status;
    });

    const rows = ABSEN_SANTRI.map((s, i) => {
      const rec = map[s.id] || {};
      const row = {
        'No': i + 1,
        'Nama Santri': s.nama_lengkap,
        'Halaqoh': s.halaqoh_no || '-'
      };
      let totalH = 0, totalI = 0, totalS = 0, totalA = 0;
      uniqueDates.forEach(d => {
        const st = rec[d] || '-';
        row[d] = st;
        if (st === 'H') totalH++;
        if (st === 'I') totalI++;
        if (st === 'S') totalS++;
        if (st === 'A') totalA++;
      });
      row['Total H'] = totalH;
      row['Total I'] = totalI;
      row['Total S'] = totalS;
      row['Total A'] = totalA;
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');
    XLSX.writeFile(wb, `Rekap_Absensi_${CURRENT_EVENT.title.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
    Swal.close();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal Export', err.message, 'error');
  }
}