// js/asatidz.js
let LIST_ASATIDZ = [];

async function renderAsatidz() {
  const container = document.getElementById('pageContent');
  container.innerHTML = `<div class="text-center py-5 text-secondary small">Memuat data Asatidz...</div>`;

  const { data, error } = await db
    .from('asatidz')
    .select('*')
    .eq('event_id', CURRENT_EVENT.id)
    .order('halaqoh_no', { ascending: true })
    .order('nama', { ascending: true });

  if (error) {
    console.error(error);
    return Swal.fire('Error', 'Gagal mengambil data Asatidz.', 'error');
  }

  LIST_ASATIDZ = data || [];

  container.innerHTML = `
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Daftar Asatidz & Halaqoh</h5>
        <p class="text-secondary small mb-0">Kelola kode akses login dan tanda tangan otomatis untuk rapor.</p>
      </div>
      <button class="btn btn-brand btn-sm rounded-3 px-3" onclick="openAsatidzModal()">
        <i class="bi bi-plus-lg me-1"></i> Tambah Asatidz
      </button>
    </div>

    <div class="card card-modern p-3">
      <div class="mb-3" style="max-width: 320px;">
        <div class="input-group input-group-sm">
          <span class="input-group-text bg-light border-end-0"><i class="bi bi-search"></i></span>
          <input type="text" id="searchAsatidz" class="form-control border-start-0" placeholder="Cari nama atau halaqoh..." oninput="filterAsatidzTable()">
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th style="width: 80px;">Halaqoh</th>
              <th>Nama Asatidz</th>
              <th>Kode Akses</th>
              <th>Tanda Tangan</th>
              <th class="text-end" style="width: 120px;">Aksi</th>
            </tr>
          </thead>
          <tbody id="asatidzTableBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Modal Tambah / Edit Asatidz -->
    <div class="modal fade" id="modalAsatidz" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered">
        <form class="modal-content border-0 rounded-4 shadow" id="formAsatidzData" onsubmit="saveAsatidz(event)">
          <div class="modal-header border-bottom-0 pb-0">
            <h6 class="modal-title fw-bold" id="modalAsatidzTitle">Tambah Asatidz</h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="asatidzId">
            <input type="hidden" id="asatidzExistingSign">

            <div class="mb-3">
              <label class="form-label small fw-semibold">Nama Lengkap Asatidz *</label>
              <input type="text" id="asatidzNama" class="form-control" placeholder="Contoh: SHERLY ANDRIYANI" required>
            </div>

            <div class="row g-2 mb-3">
              <div class="col-5">
                <label class="form-label small fw-semibold">No. Halaqoh</label>
                <input type="text" id="asatidzHalaqoh" class="form-control" placeholder="Contoh: 1 atau 25">
              </div>
              <div class="col-7">
                <label class="form-label small fw-semibold">Kode Akses Login *</label>
                <div class="input-group">
                  <input type="text" id="asatidzCodeInput" class="form-control text-uppercase" placeholder="UST01" required>
                  <button type="button" class="btn btn-outline-secondary" onclick="generateRandomCode()" title="Buat Kode Otomatis">
                    <i class="bi bi-shuffle"></i>
                  </button>
                </div>
              </div>
            </div>

            <div class="mb-2">
              <label class="form-label small fw-semibold">Upload Tanda Tangan (PNG Transparan)</label>
              <input type="file" id="asatidzSignFile" class="form-control form-control-sm" accept="image/png,image/jpeg,image/webp">
              <div class="form-text small">Opsional. Akan muncul otomatis di halaman 2 rapor sesuai nama pembimbing.</div>
              <div id="signPreviewWrap" class="mt-2 d-none">
                <img id="signPreviewImg" src="" alt="Preview TTD" style="max-height: 60px; border: 1px dashed #cbd5e1; padding: 4px; border-radius: 6px; background: #fff;">
              </div>
            </div>
          </div>
          <div class="modal-footer border-top-0 pt-0">
            <button type="button" class="btn btn-light btn-sm rounded-3" data-bs-dismiss="modal">Batal</button>
            <button type="submit" id="btnSaveAsatidz" class="btn btn-brand btn-sm rounded-3 px-4">Simpan</button>
          </div>
        </form>
      </div>
    </div>
  `;

  filterAsatidzTable();
}

function filterAsatidzTable() {
  const q = (document.getElementById('searchAsatidz')?.value || '').toLowerCase();
  const tbody = document.getElementById('asatidzTableBody');
  const filtered = LIST_ASATIDZ.filter(a =>
    (a.nama || '').toLowerCase().includes(q) ||
    (a.halaqoh_no || '').toLowerCase().includes(q) ||
    (a.access_code || '').toLowerCase().includes(q)
  );

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-secondary">Belum ada data Asatidz. Klik "Tambah Asatidz" untuk memulai.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(a => `
    <tr>
      <td><span class="badge bg-success-subtle text-success rounded-pill px-2">H-${a.halaqoh_no || '-'}</span></td>
      <td class="fw-semibold">${a.nama}</td>
      <td>
        <code class="bg-light px-2 py-1 rounded border text-dark fw-bold">${a.access_code}</code>
        <button class="btn btn-link btn-sm p-0 ms-1 text-secondary" onclick="copyCode('${a.access_code}')" title="Salin Kode">
          <i class="bi bi-clipboard"></i>
        </button>
      </td>
      <td>
        ${a.signature_url
          ? `<img src="${a.signature_url}" alt="TTD" style="height: 32px; max-width: 90px; object-fit: contain; background: #fff; border: 1px solid #e2e8f0; border-radius: 4px; padding: 2px;">`
          : `<span class="text-secondary fst-italic">Belum diupload</span>`}
      </td>
      <td class="text-end">
        <button class="btn btn-outline-primary btn-sm py-0 px-2" onclick="openAsatidzModal('${a.id}')" title="Edit">
          <i class="bi bi-pencil"></i>
        </button>
        <button class="btn btn-outline-danger btn-sm py-0 px-2" onclick="deleteAsatidz('${a.id}', '${a.nama.replace(/'/g, "\\'")}')" title="Hapus">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

function generateRandomCode() {
  const num = Math.floor(100 + Math.random() * 900);
  document.getElementById('asatidzCodeInput').value = 'UST' + num;
}

function copyCode(code) {
  navigator.clipboard.writeText(code);
  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Kode ${code} disalin`, showConfirmButton: false, timer: 1500 });
}

function openAsatidzModal(id = null) {
  const form = document.getElementById('formAsatidzData');
  form.reset();
  document.getElementById('asatidzId').value = '';
  document.getElementById('asatidzExistingSign').value = '';
  document.getElementById('signPreviewWrap').classList.add('d-none');

  if (id) {
    const item = LIST_ASATIDZ.find(x => x.id === id);
    if (!item) return;
    document.getElementById('modalAsatidzTitle').textContent = 'Edit Asatidz';
    document.getElementById('asatidzId').value = item.id;
    document.getElementById('asatidzNama').value = item.nama || '';
    document.getElementById('asatidzHalaqoh').value = item.halaqoh_no || '';
    document.getElementById('asatidzCodeInput').value = item.access_code || '';
    document.getElementById('asatidzExistingSign').value = item.signature_url || '';
    if (item.signature_url) {
      document.getElementById('signPreviewImg').src = item.signature_url;
      document.getElementById('signPreviewWrap').classList.remove('d-none');
    }
  } else {
    document.getElementById('modalAsatidzTitle').textContent = 'Tambah Asatidz';
    generateRandomCode();
  }

  new bootstrap.Modal(document.getElementById('modalAsatidz')).show();
}

async function saveAsatidz(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveAsatidz');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const id = document.getElementById('asatidzId').value;
    const nama = document.getElementById('asatidzNama').value.trim().toUpperCase();
    const halaqoh_no = document.getElementById('asatidzHalaqoh').value.trim();
    const access_code = document.getElementById('asatidzCodeInput').value.trim().toUpperCase();
    let signature_url = document.getElementById('asatidzExistingSign').value || null;

    const fileInput = document.getElementById('asatidzSignFile');
    if (fileInput.files.length > 0) {
      signature_url = await uploadAsset(fileInput.files[0], 'signatures');
    }

    const payload = {
      event_id: CURRENT_EVENT.id,
      nama,
      halaqoh_no,
      access_code,
      signature_url
    };

    if (id) {
      const { error } = await db.from('asatidz').update(payload).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await db.from('asatidz').insert(payload);
      if (error) throw error;
    }

    bootstrap.Modal.getInstance(document.getElementById('modalAsatidz')).hide();
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Data Asatidz disimpan', showConfirmButton: false, timer: 1500 });
    renderAsatidz();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal', err.message || 'Terjadi kesalahan saat menyimpan.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan';
  }
}

async function deleteAsatidz(id, nama) {
  const res = await Swal.fire({
    title: 'Hapus Asatidz?',
    text: `Hapus "${nama}" dari daftar?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  if (!res.isConfirmed) return;

  const { error } = await db.from('asatidz').delete().eq('id', id);
  if (error) return Swal.fire('Gagal', error.message, 'error');
  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Asatidz dihapus', showConfirmButton: false, timer: 1500 });
  renderAsatidz();
}