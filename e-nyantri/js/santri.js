// js/santri.js
let LIST_SANTRI = [];
let SANTRI_ASATIDZ = [];

async function renderSantri() {
  const container = document.getElementById('pageContent');
  container.innerHTML = `<div class="text-center py-5 text-secondary small">Memuat data santri...</div>`;

  const [resSantri, resAsatidz] = await Promise.all([
    db.from('santri').select('*').eq('event_id', CURRENT_EVENT.id).order('cert_seq', { ascending: true }).order('nama_lengkap', { ascending: true }),
    db.from('asatidz').select('*').eq('event_id', CURRENT_EVENT.id).order('halaqoh_no', { ascending: true }).order('nama', { ascending: true })
  ]);

  if (resSantri.error) {
    console.error(resSantri.error);
    return Swal.fire('Error', 'Gagal mengambil data santri.', 'error');
  }

  LIST_SANTRI = resSantri.data || [];
  SANTRI_ASATIDZ = resAsatidz.data || [];

  const asatidzOptions = SANTRI_ASATIDZ.map(a =>
    `<option value="${a.id}" data-halaqoh="${a.halaqoh_no || ''}">H-${a.halaqoh_no || '-'} · ${a.nama}</option>`
  ).join('');

  container.innerHTML = `
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Data Santri (${LIST_SANTRI.length})</h5>
        <p class="text-secondary small mb-0">Import dari Excel Google Form, kelola data, dan bagi Halaqoh.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <input type="file" id="importSantriFile" class="d-none" accept=".xlsx,.xls,.csv" onchange="handleImportSantri(event)">
        <button class="btn btn-outline-success btn-sm rounded-3" onclick="document.getElementById('importSantriFile').click()">
          <i class="bi bi-file-earmark-excel me-1"></i> Import Excel/CSV
        </button>
        <button class="btn btn-outline-secondary btn-sm rounded-3" onclick="reorderCertSeq()" title="Urutkan Nomor Sertifikat 001, 002... sesuai abjad A-Z">
          <i class="bi bi-sort-alpha-down me-1"></i> Urutkan No. Sertifikat
        </button>
        <button class="btn btn-brand btn-sm rounded-3 px-3" onclick="openSantriModal()">
          <i class="bi bi-plus-lg me-1"></i> Tambah Santri
        </button>
      </div>
    </div>

    <!-- Bar Aksi Massal (Muncul jika ada santri yang dicentang) -->
    <div id="bulkActionBar" class="alert alert-success d-none py-2 px-3 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div class="small fw-semibold">
        <i class="bi bi-check2-square me-1"></i> <span id="selectedCount">0</span> santri dipilih
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <select id="bulkAsatidzSelect" class="form-select form-select-sm" style="width: auto; min-width: 200px;">
          <option value="">-- Pilih Halaqoh / Asatidz --</option>
          ${asatidzOptions}
        </select>
        <button class="btn btn-success btn-sm rounded-3" onclick="applyBulkHalaqoh()">
          Terapkan Halaqoh
        </button>
      </div>
    </div>

    <div class="card card-modern p-3">
      <div class="row g-2 mb-3">
        <div class="col-12 col-md-5">
          <div class="input-group input-group-sm">
            <span class="input-group-text bg-light border-end-0"><i class="bi bi-search"></i></span>
            <input type="text" id="searchSantri" class="form-control border-start-0" placeholder="Cari nama santri, ortu, atau sekolah..." oninput="filterSantriTable()">
          </div>
        </div>
        <div class="col-6 col-md-3">
          <select id="filterHalaqoh" class="form-select form-select-sm" onchange="filterSantriTable()">
            <option value="all">Semua Halaqoh</option>
            <option value="none">Belum Dapat Halaqoh</option>
            ${SANTRI_ASATIDZ.map(a => `<option value="${a.id}">H-${a.halaqoh_no || '-'} (${a.nama})</option>`).join('')}
          </select>
        </div>
        <div class="col-6 col-md-2">
          <select id="filterJK" class="form-select form-select-sm" onchange="filterSantriTable()">
            <option value="all">Semua JK</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th style="width: 36px;"><input type="checkbox" class="form-check-input" id="checkAllSantri" onchange="toggleSelectAllSantri(this)"></th>
              <th style="width: 65px;">No. Cert</th>
              <th>Nama Santri</th>
              <th>Halaqoh</th>
              <th>Kelas & Sekolah</th>
              <th>Ortu / WA</th>
              <th class="text-end" style="width: 100px;">Aksi</th>
            </tr>
          </thead>
          <tbody id="santriTableBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Modal Tambah / Edit Santri -->
    <div class="modal fade" id="modalSantri" tabindex="-1">
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <form class="modal-content border-0 rounded-4 shadow" id="formSantriData" onsubmit="saveSantri(event)">
          <div class="modal-header border-bottom-0 pb-0">
            <h6 class="modal-title fw-bold" id="modalSantriTitle">Tambah Santri</h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="santriId">
            <div class="row g-3">
              <div class="col-12 col-md-8">
                <label class="form-label small fw-semibold">Nama Lengkap *</label>
                <input type="text" id="sNama" class="form-control form-control-sm" required>
              </div>
              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Jenis Kelamin</label>
                <select id="sJK" class="form-select form-select-sm">
                  <option value="Laki - laki">Laki - laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>

              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Tempat Lahir</label>
                <input type="text" id="sTempatLahir" class="form-control form-control-sm">
              </div>
              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Tanggal Lahir</label>
                <input type="text" id="sTanggalLahir" class="form-control form-control-sm" placeholder="Contoh: 7 Januari 2019">
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">No. Urut Sertifikat</label>
                <input type="number" id="sCertSeq" class="form-control form-control-sm" placeholder="Otomatis jika kosong">
              </div>

              <div class="col-12">
                <label class="form-label small fw-semibold">Alamat Lengkap</label>
                <input type="text" id="sAlamat" class="form-control form-control-sm">
              </div>

              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Kelas</label>
                <input type="text" id="sKelas" class="form-control form-control-sm" placeholder="Contoh: Kelas 4 (SD)">
              </div>
              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Asal Sekolah</label>
                <input type="text" id="sSekolah" class="form-control form-control-sm">
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Halaqoh / Pembimbing</label>
                <select id="sAsatidz" class="form-select form-select-sm">
                  <option value="">-- Belum Ditentukan --</option>
                  ${asatidzOptions}
                </select>
              </div>

              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Nama Ayah</label>
                <input type="text" id="sAyah" class="form-control form-control-sm">
              </div>
              <div class="col-6 col-md-4">
                <label class="form-label small fw-semibold">Nama Ibu</label>
                <input type="text" id="sIbu" class="form-control form-control-sm">
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Nama Wali (Opsional)</label>
                <input type="text" id="sWali" class="form-control form-control-sm">
              </div>

              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold">No. HP / WhatsApp</label>
                <input type="text" id="sWA" class="form-control form-control-sm" placeholder="08xxxxxxxxxx">
              </div>
            </div>
          </div>
          <div class="modal-footer border-top-0 pt-0">
            <button type="button" class="btn btn-light btn-sm rounded-3" data-bs-dismiss="modal">Batal</button>
            <button type="submit" id="btnSaveSantri" class="btn btn-brand btn-sm rounded-3 px-4">Simpan</button>
          </div>
        </form>
      </div>
    </div>
  `;

  filterSantriTable();
}

function getAsatidzById(id) {
  return SANTRI_ASATIDZ.find(a => a.id === id);
}

function formatWALink(phone) {
  if (!phone) return '';
  let clean = String(phone).replace(/[^0-9]/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.substring(1);
  if (!clean.startsWith('62') && clean.length > 8) clean = '62' + clean;
  return `https://wa.me/${clean}`;
}

function filterSantriTable() {
  const q = (document.getElementById('searchSantri')?.value || '').toLowerCase();
  const fHalaqoh = document.getElementById('filterHalaqoh')?.value || 'all';
  const fJK = document.getElementById('filterJK')?.value || 'all';
  const tbody = document.getElementById('santriTableBody');

  const filtered = LIST_SANTRI.filter(s => {
    const matchQ =
      (s.nama_lengkap || '').toLowerCase().includes(q) ||
      (s.nama_ayah || '').toLowerCase().includes(q) ||
      (s.nama_ibu || '').toLowerCase().includes(q) ||
      (s.asal_sekolah || '').toLowerCase().includes(q);

    const matchH =
      fHalaqoh === 'all' ||
      (fHalaqoh === 'none' && !s.asatidz_id) ||
      s.asatidz_id === fHalaqoh;

    const jkStr = (s.jenis_kelamin || '').toLowerCase();
    const matchJK =
      fJK === 'all' ||
      (fJK === 'L' && jkStr.includes('laki')) ||
      (fJK === 'P' && jkStr.includes('perempuan'));

    return matchQ && matchH && matchJK;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-secondary">Belum ada data santri. Klik "Import Excel/CSV" atau "Tambah Santri".</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(s => {
    const ust = getAsatidzById(s.asatidz_id);
    const seqStr = s.cert_seq ? String(s.cert_seq).padStart(3, '0') : '-';
    const isLaki = (s.jenis_kelamin || '').toLowerCase().includes('laki');
    const ortu = s.nama_ayah || s.nama_ibu || s.nama_wali || '-';
    const waUrl = formatWALink(s.no_wa);

    return `
      <tr>
        <td><input type="checkbox" class="form-check-input santri-check" value="${s.id}" onchange="updateBulkBar()"></td>
        <td><span class="badge bg-light text-dark border">${seqStr}</span></td>
        <td>
          <div class="fw-semibold">${s.nama_lengkap}</div>
          <span class="badge ${isLaki ? 'bg-primary-subtle text-primary' : 'bg-danger-subtle text-danger'}" style="font-size: 0.7rem;">
            ${isLaki ? 'L' : 'P'}
          </span>
        </td>
        <td>
          ${ust
            ? `<span class="badge bg-success-subtle text-success rounded-pill">H-${ust.halaqoh_no || '-'}</span>
               <div class="text-secondary" style="font-size:0.75rem;">${ust.nama}</div>`
            : `<span class="badge bg-secondary-subtle text-secondary">Belum dibagi</span>`}
        </td>
        <td>
          <div>${s.kelas || '-'}</div>
          <div class="text-secondary" style="font-size:0.75rem;">${s.asal_sekolah || ''}</div>
        </td>
        <td>
          <div>${ortu}</div>
          ${s.no_wa ? `<a href="${waUrl}" target="_blank" class="text-success text-decoration-none" style="font-size:0.75rem;"><i class="bi bi-whatsapp me-1"></i>${s.no_wa}</a>` : ''}
        </td>
        <td class="text-end">
          <button class="btn btn-outline-primary btn-sm py-0 px-2" onclick="openSantriModal('${s.id}')" title="Edit">
            <i class="bi bi-pencil"></i>
          </button>
          <button class="btn btn-outline-danger btn-sm py-0 px-2" onclick="deleteSantri('${s.id}', '${(s.nama_lengkap || '').replace(/'/g, "\\'")}')" title="Hapus">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function toggleSelectAllSantri(master) {
  document.querySelectorAll('.santri-check').forEach(cb => cb.checked = master.checked);
  updateBulkBar();
}

function updateBulkBar() {
  const checked = document.querySelectorAll('.santri-check:checked');
  const bar = document.getElementById('bulkActionBar');
  document.getElementById('selectedCount').textContent = checked.length;
  if (checked.length > 0) bar.classList.remove('d-none');
  else bar.classList.add('d-none');
}

async function applyBulkHalaqoh() {
  const select = document.getElementById('bulkAsatidzSelect');
  const asatidzId = select.value;
  if (!asatidzId) return Swal.fire('Pilih Halaqoh', 'Silakan pilih Asatidz / Halaqoh tujuan dulu.', 'warning');

  const halaqohNo = select.options[select.selectedIndex].getAttribute('data-halaqoh') || '';
  const ids = Array.from(document.querySelectorAll('.santri-check:checked')).map(cb => cb.value);

  const { error } = await db
    .from('santri')
    .update({ asatidz_id: asatidzId, halaqoh_no: halaqohNo })
    .in('id', ids);

  if (error) return Swal.fire('Gagal', error.message, 'error');
  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `${ids.length} santri dipindahkan ke H-${halaqohNo}`, showConfirmButton: false, timer: 1800 });
  renderSantri();
}

function openSantriModal(id = null) {
  document.getElementById('formSantriData').reset();
  document.getElementById('santriId').value = '';

  if (id) {
    const s = LIST_SANTRI.find(x => x.id === id);
    if (!s) return;
    document.getElementById('modalSantriTitle').textContent = 'Edit Data Santri';
    document.getElementById('santriId').value = s.id;
    document.getElementById('sNama').value = s.nama_lengkap || '';
    document.getElementById('sJK').value = (s.jenis_kelamin || '').toLowerCase().includes('perempuan') ? 'Perempuan' : 'Laki - laki';
    document.getElementById('sTempatLahir').value = s.tempat_lahir || '';
    document.getElementById('sTanggalLahir').value = s.tanggal_lahir || '';
    document.getElementById('sCertSeq').value = s.cert_seq || '';
    document.getElementById('sAlamat').value = s.alamat || '';
    document.getElementById('sKelas').value = s.kelas || '';
    document.getElementById('sSekolah').value = s.asal_sekolah || '';
    document.getElementById('sAsatidz').value = s.asatidz_id || '';
    document.getElementById('sAyah').value = s.nama_ayah || '';
    document.getElementById('sIbu').value = s.nama_ibu || '';
    document.getElementById('sWali').value = s.nama_wali || '';
    document.getElementById('sWA').value = s.no_wa || '';
  } else {
    document.getElementById('modalSantriTitle').textContent = 'Tambah Santri Baru';
  }

  new bootstrap.Modal(document.getElementById('modalSantri')).show();
}

async function saveSantri(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveSantri');
  btn.disabled = true;

  try {
    const id = document.getElementById('santriId').value;
    const asatidzSelect = document.getElementById('sAsatidz');
    const asatidz_id = asatidzSelect.value || null;
    const halaqoh_no = asatidz_id ? (asatidzSelect.options[asatidzSelect.selectedIndex].getAttribute('data-halaqoh') || '') : null;

    let cert_seq = parseInt(document.getElementById('sCertSeq').value);
    if (!cert_seq) {
      const maxSeq = LIST_SANTRI.reduce((m, x) => Math.max(m, x.cert_seq || 0), 0);
      cert_seq = maxSeq + 1;
    }

    const payload = {
      event_id: CURRENT_EVENT.id,
      nama_lengkap: document.getElementById('sNama').value.trim().toUpperCase(),
      jenis_kelamin: document.getElementById('sJK').value,
      tempat_lahir: document.getElementById('sTempatLahir').value.trim(),
      tanggal_lahir: document.getElementById('sTanggalLahir').value.trim(),
      alamat: document.getElementById('sAlamat').value.trim(),
      kelas: document.getElementById('sKelas').value.trim(),
      asal_sekolah: document.getElementById('sSekolah').value.trim(),
      nama_ayah: document.getElementById('sAyah').value.trim().toUpperCase(),
      nama_ibu: document.getElementById('sIbu').value.trim().toUpperCase(),
      nama_wali: document.getElementById('sWali').value.trim().toUpperCase(),
      no_wa: document.getElementById('sWA').value.trim(),
      asatidz_id,
      halaqoh_no,
      cert_seq
    };

    if (id) {
      const { error } = await db.from('santri').update(payload).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await db.from('santri').insert(payload);
      if (error) throw error;
    }

    bootstrap.Modal.getInstance(document.getElementById('modalSantri')).hide();
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Data santri disimpan', showConfirmButton: false, timer: 1500 });
    renderSantri();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal', err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deleteSantri(id, nama) {
  const res = await Swal.fire({
    title: 'Hapus Santri?',
    text: `Hapus "${nama}" beserta absensi dan nilainya?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  if (!res.isConfirmed) return;

  const { error } = await db.from('santri').delete().eq('id', id);
  if (error) return Swal.fire('Gagal', error.message, 'error');
  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Santri dihapus', showConfirmButton: false, timer: 1500 });
  renderSantri();
}

// Urutkan ulang nomor sertifikat (001, 002, ...) sesuai abjad nama A-Z
async function reorderCertSeq() {
  if (LIST_SANTRI.length === 0) return;
  const confirm = await Swal.fire({
    title: 'Urutkan Nomor Sertifikat?',
    text: 'Semua santri akan diberi nomor urut 001, 002, dst. secara otomatis sesuai abjad A-Z.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Ya, Urutkan'
  });
  if (!confirm.isConfirmed) return;

  Swal.fire({ title: 'Mengurutkan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  const sorted = [...LIST_SANTRI].sort((a, b) => (a.nama_lengkap || '').localeCompare(b.nama_lengkap || ''));

  try {
    for (let i = 0; i < sorted.length; i++) {
      await db.from('santri').update({ cert_seq: i + 1 }).eq('id', sorted[i].id);
    }
    Swal.fire('Selesai!', `Nomor sertifikat 001 sampai ${String(sorted.length).padStart(3, '0')} berhasil diperbarui.`, 'success');
    renderSantri();
  } catch (err) {
    Swal.fire('Gagal', err.message, 'error');
  }
}

// Import Excel / CSV dari Google Form Pendaftaran
async function handleImportSantri(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;

  Swal.fire({ title: 'Membaca file Excel...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rows.length === 0) {
      return Swal.fire('File Kosong', 'Tidak ada baris data yang ditemukan di file ini.', 'warning');
    }

    // Fungsi pencari kolom fleksibel berdasarkan kata kunci header Google Form
    const pick = (row, keywords) => {
      const keys = Object.keys(row);
      for (const kw of keywords) {
        const found = keys.find(k => k.toLowerCase().includes(kw));
        if (found && row[found] !== '') return String(row[found]).trim();
      }
      return '';
    };

    let nextSeq = LIST_SANTRI.reduce((m, x) => Math.max(m, x.cert_seq || 0), 0) + 1;
    const toInsert = [];

    for (const r of rows) {
      const nama = pick(r, ['nama lengkap', 'nama santri', 'nama']);
      if (!nama) continue;

      toInsert.push({
        event_id: CURRENT_EVENT.id,
        cert_seq: nextSeq++,
        nama_lengkap: nama.toUpperCase(),
        jenis_kelamin: pick(r, ['jenis kelamin', 'kelamin', 'jk']),
        tempat_lahir: pick(r, ['tempat lahir']),
        tanggal_lahir: pick(r, ['tanggal lahir']),
        alamat: pick(r, ['alamat']),
        kelas: pick(r, ['kelas']),
        asal_sekolah: pick(r, ['asal sekolah', 'sekolah']),
        nama_ayah: pick(r, ['nama ayah', 'ayah']).toUpperCase(),
        nama_ibu: pick(r, ['nama ibu', 'ibu']).toUpperCase(),
        nama_wali: pick(r, ['nama wali', 'wali']).toUpperCase(),
        no_wa: pick(r, ['hp', 'wa', 'whatsapp', 'telepon']),
        pernah_nyantri: pick(r, ['sudah pernah', 'pernah']),
        sumber_info: pick(r, ['dari mana', 'tau'])
      });
    }

    if (toInsert.length === 0) {
      return Swal.fire('Kolom Tidak Dikenali', 'Pastikan ada kolom "Nama Lengkap" di baris pertama Excel.', 'error');
    }

    const { error } = await db.from('santri').insert(toInsert);
    if (error) throw error;

    Swal.fire('Import Berhasil!', `${toInsert.length} data santri berhasil dimasukkan ke database.`, 'success');
    renderSantri();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal Import', err.message || 'Pastikan file berformat .xlsx atau .csv yang valid.', 'error');
  }
}