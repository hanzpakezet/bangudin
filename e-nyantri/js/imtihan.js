// js/imtihan.js
let IMTIHAN_SANTRI = [];
let IMTIHAN_ASATIDZ = [];
let IMTIHAN_MAP = {}; // { santri_id: imtihan_row }

const SIKAP_GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C'];

async function renderImtihan() {
  const container = document.getElementById('pageContent');
  container.innerHTML = `<div class="text-center py-5 text-secondary small">Memuat data Imtihan...</div>`;

  const santriQuery = db
    .from('santri')
    .select('*')
    .eq('event_id', CURRENT_EVENT.id)
    .order('cert_seq', { ascending: true })
    .order('nama_lengkap', { ascending: true });

  if (SESSION.role === 'asatidz') {
    santriQuery.eq('asatidz_id', SESSION.asatidz_id);
  }

  const [resSantri, resAsatidz, resImtihan] = await Promise.all([
    santriQuery,
    db.from('asatidz').select('*').eq('event_id', CURRENT_EVENT.id).order('halaqoh_no', { ascending: true }),
    db.from('imtihan').select('*').eq('event_id', CURRENT_EVENT.id)
  ]);

  if (resSantri.error) {
    console.error(resSantri.error);
    return Swal.fire('Error', 'Gagal mengambil data santri.', 'error');
  }

  IMTIHAN_SANTRI = resSantri.data || [];
  IMTIHAN_ASATIDZ = resAsatidz.data || [];
  IMTIHAN_MAP = {};
  (resImtihan.data || []).forEach(row => {
    IMTIHAN_MAP[row.santri_id] = row;
  });

  const sudahCount = IMTIHAN_SANTRI.filter(s => !!IMTIHAN_MAP[s.id]).length;

  container.innerHTML = `
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Imtihan & Cetak PDF (${sudahCount}/${IMTIHAN_SANTRI.length})</h5>
        <p class="text-secondary small mb-0">Input nilai langsung atau import Excel Google Form, lalu cetak PDF 2 halaman.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        ${SESSION.role === 'admin' ? `
          <input type="file" id="importImtihanFile" class="d-none" accept=".xlsx,.xls,.csv" onchange="handleImportImtihan(event)">
          <button class="btn btn-outline-success btn-sm rounded-3" onclick="document.getElementById('importImtihanFile').click()">
            <i class="bi bi-file-earmark-excel me-1"></i> Import Excel Imtihan
          </button>
        ` : ''}
        ${(SESSION.role === 'admin' || SESSION.role === 'viewer') ? `
          <button class="btn btn-brand btn-sm rounded-3" onclick="downloadAllPDFZip()">
            <i class="bi bi-file-earmark-zip me-1"></i> Download Semua PDF (.ZIP)
          </button>
        ` : ''}
      </div>
    </div>

    <div class="card card-modern p-3">
      <div class="row g-2 mb-3">
        <div class="col-12 col-md-5">
          <div class="input-group input-group-sm">
            <span class="input-group-text bg-light border-end-0"><i class="bi bi-search"></i></span>
            <input type="text" id="searchImtihan" class="form-control border-start-0" placeholder="Cari nama santri..." oninput="renderImtihanTable()">
          </div>
        </div>
        ${(SESSION.role === 'admin' || SESSION.role === 'viewer') ? `
          <div class="col-6 col-md-4">
            <select id="filterImtihanHalaqoh" class="form-select form-select-sm" onchange="renderImtihanTable()">
              <option value="all">Semua Halaqoh</option>
              ${IMTIHAN_ASATIDZ.map(a => `<option value="${a.id}">H-${a.halaqoh_no || '-'} · ${a.nama}</option>`).join('')}
            </select>
          </div>
        ` : ''}
        <div class="col-6 col-md-3">
          <select id="filterImtihanStatus" class="form-select form-select-sm" onchange="renderImtihanTable()">
            <option value="all">Semua Status</option>
            <option value="done">Sudah Dinilai</option>
            <option value="pending">Belum Dinilai</option>
          </select>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th style="width: 60px;">No</th>
              <th>Nama Santri</th>
              <th>Halaqoh</th>
              <th>Cabang</th>
              <th>Status</th>
              <th class="text-end" style="width: 190px;">Aksi</th>
            </tr>
          </thead>
          <tbody id="imtihanTableBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Modal Input / Edit Nilai Imtihan -->
    <div class="modal fade" id="modalImtihan" tabindex="-1">
      <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
        <form class="modal-content border-0 rounded-4 shadow" id="formImtihanData" onsubmit="saveImtihan(event)">
          <div class="modal-header border-bottom">
            <div>
              <h6 class="modal-title fw-bold mb-0" id="modalImtihanTitle">Input Nilai Imtihan</h6>
              <div class="text-secondary small" id="modalImtihanSub">Isi angka (65–95) hanya untuk hafalan yang sudah selesai. Kosongkan jika belum.</div>
            </div>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>

          <div class="modal-body">
            <input type="hidden" id="imtihanSantriId">

            <!-- Bar Pembimbing & Pilihan Cabang -->
            <div class="row g-3 mb-4 p-3 bg-light rounded-3">
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold mb-1">Asatidz Pembimbing (Penandatangan Rapor)</label>
                <select id="imAsatidzSelect" class="form-select form-select-sm">
                  <option value="">-- Pilih Asatidz --</option>
                  ${IMTIHAN_ASATIDZ.map(a => `<option value="${a.id}" data-nama="${a.nama}">H-${a.halaqoh_no || '-'} · ${a.nama}</option>`).join('')}
                </select>
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold mb-1">Cabang Hafalan Lain (Kolom Kiri Rapor)</label>
                <div class="d-flex gap-3 pt-1">
                  <div class="form-check">
                    <input class="form-check-input" type="radio" name="imCabang" id="cabSholat" value="sholat" checked onchange="renderCabangInputs()">
                    <label class="form-check-label small fw-semibold" for="cabSholat">Bacaan Sholat</label>
                  </div>
                  <div class="form-check">
                    <input class="form-check-input" type="radio" name="imCabang" id="cabTabarok" value="tabarok" onchange="renderCabangInputs()">
                    <label class="form-check-label small fw-semibold" for="cabTabarok">Juz Tabarok</label>
                  </div>
                </div>
              </div>
            </div>

            <!-- 1. JUZ 'AMMA -->
            <h6 class="fw-bold text-success mb-2"><i class="bi bi-book me-1"></i> 1. Penilaian Juz 'Amma</h6>
            <div class="row g-2 mb-4" id="inputJuzAmmaWrap"></div>

            <!-- 2. CABANG: BACAAN SHOLAT / JUZ TABAROK -->
            <h6 class="fw-bold text-success mb-2" id="cabangHeading"><i class="bi bi-bookmark-check me-1"></i> 2. Penilaian Bacaan Sholat</h6>
            <div class="row g-2 mb-4" id="inputCabangWrap"></div>

            <!-- 3. DOA HARIAN -->
            <h6 class="fw-bold text-success mb-2"><i class="bi bi-stars me-1"></i> 3. Doa Harian</h6>
            <div class="row g-2 mb-4" id="inputDoaWrap"></div>

            <!-- 4. PENILAIAN SIKAP -->
            <h6 class="fw-bold text-success mb-2"><i class="bi bi-emoji-smile me-1"></i> 4. Penilaian Sikap</h6>
            <div class="row g-2">
              <div class="col-6 col-md">
                <label class="form-label small fw-semibold mb-1">Keaktifan Halaqoh</label>
                <select id="skHalaqoh" class="form-select form-select-sm">${SIKAP_GRADES.map(g => `<option value="${g}">${g}</option>`).join('')}</select>
              </div>
              <div class="col-6 col-md">
                <label class="form-label small fw-semibold mb-1">Keaktifan Materi</label>
                <select id="skMateri" class="form-select form-select-sm">${SIKAP_GRADES.map(g => `<option value="${g}">${g}</option>`).join('')}</select>
              </div>
              <div class="col-6 col-md">
                <label class="form-label small fw-semibold mb-1">Akhlaq ke Asatidz</label>
                <select id="skAsatidz" class="form-select form-select-sm">${SIKAP_GRADES.map(g => `<option value="${g}">${g}</option>`).join('')}</select>
              </div>
              <div class="col-6 col-md">
                <label class="form-label small fw-semibold mb-1">Akhlaq ke Teman</label>
                <select id="skTeman" class="form-select form-select-sm">${SIKAP_GRADES.map(g => `<option value="${g}">${g}</option>`).join('')}</select>
              </div>
              <div class="col-12 col-md">
                <label class="form-label small fw-semibold mb-1">Pengerjaan Tugas</label>
                <select id="skTugas" class="form-select form-select-sm">${SIKAP_GRADES.map(g => `<option value="${g}">${g}</option>`).join('')}</select>
              </div>
            </div>
          </div>

          <div class="modal-footer border-top">
            <button type="button" class="btn btn-light btn-sm rounded-3" data-bs-dismiss="modal">Batal</button>
            <button type="submit" id="btnSaveImtihan" class="btn btn-brand btn-sm rounded-3 px-4">
              <i class="bi bi-save me-1"></i> Simpan Nilai
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  renderImtihanTable();
}

function getFilteredImtihanSantri() {
  const q = (document.getElementById('searchImtihan')?.value || '').toLowerCase();
  const fH = document.getElementById('filterImtihanHalaqoh')?.value || 'all';
  const fSt = document.getElementById('filterImtihanStatus')?.value || 'all';

  return IMTIHAN_SANTRI.filter(s => {
    const matchQ = (s.nama_lengkap || '').toLowerCase().includes(q);
    const matchH = SESSION.role === 'asatidz' || fH === 'all' || s.asatidz_id === fH;
    const isDone = !!IMTIHAN_MAP[s.id];
    const matchSt = fSt === 'all' || (fSt === 'done' && isDone) || (fSt === 'pending' && !isDone);
    return matchQ && matchH && matchSt;
  });
}

function renderImtihanTable() {
  const tbody = document.getElementById('imtihanTableBody');
  const list = getFilteredImtihanSantri();

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-secondary">Tidak ada data santri yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map((s, idx) => {
    const im = IMTIHAN_MAP[s.id];
    const seq = s.cert_seq ? String(s.cert_seq).padStart(3, '0') : idx + 1;
    const cabangBadge = im
      ? (im.hafalan_pilihan_tipe === 'tabarok'
        ? '<span class="badge bg-info-subtle text-info-emphasis">Juz Tabarok</span>'
        : '<span class="badge bg-primary-subtle text-primary">Bacaan Sholat</span>')
      : '<span class="text-secondary">-</span>';

    return `
      <tr>
        <td><span class="badge bg-light text-dark border">${seq}</span></td>
        <td class="fw-semibold">${s.nama_lengkap}</td>
        <td><span class="badge bg-secondary-subtle text-dark">H-${s.halaqoh_no || '-'}</span></td>
        <td>${cabangBadge}</td>
        <td>
          ${im
            ? `<span class="badge bg-success-subtle text-success rounded-pill"><i class="bi bi-check-circle me-1"></i>Sudah Dinilai</span>`
            : `<span class="badge bg-warning-subtle text-warning-emphasis rounded-pill">Belum Dinilai</span>`}
        </td>
        <td class="text-end">
          ${SESSION.role !== 'viewer' ? `
            <button class="btn btn-outline-primary btn-sm py-0 px-2 me-1" onclick="openImtihanModal('${s.id}')">
              <i class="bi bi-pencil-square me-1"></i>Nilai
            </button>
          ` : ''}
          <button class="btn btn-outline-danger btn-sm py-0 px-2" onclick="downloadSinglePDF('${s.id}')" title="Download PDF 2 Halaman">
            <i class="bi bi-file-earmark-pdf me-1"></i>PDF
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

let TEMP_CABANG_VALS = {};

function renderScoreInputs(containerId, list, valuesMap, prefix) {
  const wrap = document.getElementById(containerId);
  wrap.innerHTML = (list || []).map((name, i) => `
    <div class="col-6 col-md-4 col-lg-3">
      <div class="input-group input-group-sm">
        <span class="input-group-text bg-white text-truncate" style="max-width: 68%; font-size: 0.78rem;" title="${name}">${i + 1}. ${name}</span>
        <input type="number" min="0" max="100"
               class="form-control text-center fw-semibold ${prefix}-input"
               data-key="${name.replace(/"/g, '&quot;')}"
               value="${valuesMap?.[name] ?? ''}"
               placeholder="-">
      </div>
    </div>
  `).join('');
}

function renderCabangInputs() {
  const materi = CURRENT_EVENT.materi_config || {};
  const isTabarok = document.getElementById('cabTabarok').checked;
  document.getElementById('cabangHeading').innerHTML = isTabarok
    ? '<i class="bi bi-bookmark-check me-1"></i> 2. Penilaian Juz Tabarok'
    : '<i class="bi bi-bookmark-check me-1"></i> 2. Penilaian Bacaan Sholat';

  const list = isTabarok ? (materi.juz_tabarok || []) : (materi.bacaan_sholat || []);
  renderScoreInputs('inputCabangWrap', list, TEMP_CABANG_VALS, 'cab');
}

function openImtihanModal(santriId) {
    if (SESSION.role === 'viewer') return;
  const s = IMTIHAN_SANTRI.find(x => x.id === santriId);
  if (!s) return;
  const im = IMTIHAN_MAP[santriId] || null;
  const materi = CURRENT_EVENT.materi_config || {};

  document.getElementById('imtihanSantriId').value = s.id;
  document.getElementById('modalImtihanTitle').textContent = `Nilai Imtihan · ${s.nama_lengkap}`;

  // Set Pembimbing default
  const defaultAsatidzId = im?.asatidz_id || s.asatidz_id || (SESSION.role === 'asatidz' ? SESSION.asatidz_id : '');
  document.getElementById('imAsatidzSelect').value = defaultAsatidzId;

  // Set Cabang
  const tipe = im?.hafalan_pilihan_tipe === 'tabarok' ? 'tabarok' : 'sholat';
  document.getElementById('cabTabarok').checked = (tipe === 'tabarok');
  document.getElementById('cabSholat').checked = (tipe !== 'tabarok');
  TEMP_CABANG_VALS = im?.hafalan_pilihan || {};

  renderScoreInputs('inputJuzAmmaWrap', materi.juz_amma, im?.juz_amma || {}, 'ja');
  renderCabangInputs();
  renderScoreInputs('inputDoaWrap', materi.doa_harian, im?.doa_harian || {}, 'doa');

  // Set Sikap
  const sk = im?.sikap || { halaqoh: 'A', materi: 'A', asatidz: 'A', teman: 'A', tugas: 'A' };
  document.getElementById('skHalaqoh').value = sk.halaqoh || 'A';
  document.getElementById('skMateri').value = sk.materi || 'A';
  document.getElementById('skAsatidz').value = sk.asatidz || 'A';
  document.getElementById('skTeman').value = sk.teman || 'A';
  document.getElementById('skTugas').value = sk.tugas || 'A';

  new bootstrap.Modal(document.getElementById('modalImtihan')).show();
}

function collectScoreInputs(prefix) {
  const obj = {};
  document.querySelectorAll(`.${prefix}-input`).forEach(inp => {
    const val = inp.value.trim();
    if (val !== '') obj[inp.getAttribute('data-key')] = val;
  });
  return obj;
}

async function saveImtihan(e) {
    if (SESSION.role === 'viewer') return;
  e.preventDefault();
  const btn = document.getElementById('btnSaveImtihan');
  btn.disabled = true;

  try {
    const santriId = document.getElementById('imtihanSantriId').value;
    const selAsatidz = document.getElementById('imAsatidzSelect');
    const asatidz_id = selAsatidz.value || null;
    const asatidz_name = asatidz_id
      ? (selAsatidz.options[selAsatidz.selectedIndex].getAttribute('data-nama') || '')
      : (SESSION.role === 'asatidz' ? SESSION.name : '');

    const payload = {
      event_id: CURRENT_EVENT.id,
      santri_id: santriId,
      asatidz_id,
      asatidz_name,
      juz_amma: collectScoreInputs('ja'),
      hafalan_pilihan_tipe: document.getElementById('cabTabarok').checked ? 'tabarok' : 'sholat',
      hafalan_pilihan: collectScoreInputs('cab'),
      doa_harian: collectScoreInputs('doa'),
      sikap: {
        halaqoh: document.getElementById('skHalaqoh').value,
        materi: document.getElementById('skMateri').value,
        asatidz: document.getElementById('skAsatidz').value,
        teman: document.getElementById('skTeman').value,
        tugas: document.getElementById('skTugas').value
      },
      updated_at: new Date().toISOString()
    };

    const { error } = await db
      .from('imtihan')
      .upsert(payload, { onConflict: 'santri_id' });

    if (error) throw error;

    bootstrap.Modal.getInstance(document.getElementById('modalImtihan')).hide();
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Nilai Imtihan disimpan', showConfirmButton: false, timer: 1500 });
    renderImtihan();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal Menyimpan', err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// Import Excel Hasil Respon Google Form Imtihan
async function handleImportImtihan(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;

  Swal.fire({ title: 'Membaca Excel Imtihan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    if (rows.length === 0) return Swal.fire('File Kosong', 'Tidak ada data di file Excel.', 'warning');

    const materi = CURRENT_EVENT.materi_config || {};
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const findColVal = (row, targetName) => {
      const targetNorm = norm(targetName);
      for (const k of Object.keys(row)) {
        if (norm(k) === targetNorm || norm(k).includes(targetNorm)) {
          const v = String(row[k]).trim();
          if (v !== '') return v;
        }
      }
      return '';
    };

    let matched = 0;
    const unmatchedNames = [];

    for (const r of rows) {
      const namaSantriExcel = findColVal(r, 'Nama Santri');
      if (!namaSantriExcel) continue;

      const santriObj = IMTIHAN_SANTRI.find(s => norm(s.nama_lengkap) === norm(namaSantriExcel));
      if (!santriObj) {
        unmatchedNames.push(namaSantriExcel);
        continue;
      }

      const namaAsatidzExcel = findColVal(r, 'Nama Asatidz');
      const asatidzObj = IMTIHAN_ASATIDZ.find(a => norm(a.nama) === norm(namaAsatidzExcel));

      const juz_amma = {};
      (materi.juz_amma || []).forEach(m => {
        const v = findColVal(r, m);
        if (v) juz_amma[m] = v;
      });

      const tabarokVals = {};
      (materi.juz_tabarok || []).forEach(m => {
        const v = findColVal(r, m);
        if (v) tabarokVals[m] = v;
      });

      const sholatVals = {};
      (materi.bacaan_sholat || []).forEach(m => {
        const v = findColVal(r, m);
        if (v) sholatVals[m] = v;
      });

      const isTabarok = Object.keys(tabarokVals).length > 0;

      const doa_harian = {};
      (materi.doa_harian || []).forEach(m => {
        const v = findColVal(r, m);
        if (v) doa_harian[m] = v;
      });

      const payload = {
        event_id: CURRENT_EVENT.id,
        santri_id: santriObj.id,
        asatidz_id: asatidzObj?.id || santriObj.asatidz_id || null,
        asatidz_name: asatidzObj?.nama || namaAsatidzExcel.toUpperCase(),
        juz_amma,
        hafalan_pilihan_tipe: isTabarok ? 'tabarok' : 'sholat',
        hafalan_pilihan: isTabarok ? tabarokVals : sholatVals,
        doa_harian,
        sikap: {
          halaqoh: findColVal(r, 'Keaktifan dalam Halaqoh') || 'A',
          materi: findColVal(r, 'Keaktifan dalam Materi') || 'A',
          teman: findColVal(r, 'Akhlaq terhadap Teman') || 'A',
          asatidz: findColVal(r, 'Akhlaq terhadap Asatidz') || 'A',
          tugas: findColVal(r, 'Pengerjaan Tugas') || 'A'
        },
        updated_at: new Date().toISOString()
      };

      const { error } = await db.from('imtihan').upsert(payload, { onConflict: 'santri_id' });
      if (!error) matched++;
    }

    const extraMsg = unmatchedNames.length > 0
      ? `<br><small class="text-danger">${unmatchedNames.length} nama tidak cocok dengan Data Santri: ${unmatchedNames.slice(0, 5).join(', ')}...</small>`
      : '';

    Swal.fire({
      title: 'Import Imtihan Selesai!',
      html: `Berhasil memasukkan nilai untuk <b>${matched} santri</b>.${extraMsg}`,
      icon: 'success'
    });
    renderImtihan();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal Import', err.message, 'error');
  }
}