// js/settings.js
async function renderSettings() {
    const container = document.getElementById('pageContent');
    const ev = CURRENT_EVENT;
    const layout = {
      name_x: 165.1, name_y: 108, name_size: 30, name_color: '#14532d',
      name_font: 'Montserrat', name_weight: '700',
      num_x: 165.1, num_y: 74, num_size: 13, num_color: '#334155',
      num_font: 'Montserrat', num_weight: '500',
      ...(ev.cert_layout || {})
    };
  
    const fontOpts = (selected) => ['Montserrat', 'Poppins', 'Plus Jakarta Sans', 'Playfair Display', 'Cinzel', 'Helvetica', 'Times New Roman']
      .map(f => `<option value="${f}" ${selected === f ? 'selected' : ''}>${f}</option>`).join('');
  
    const weightOpts = (selected) => [
      { v: '400', l: 'Regular' },
      { v: '500', l: 'Medium' },
      { v: '600', l: 'SemiBold' },
      { v: '700', l: 'Bold' }
    ].map(w => `<option value="${w.v}" ${String(selected) === w.v ? 'selected' : ''}>${w.l}</option>`).join('');
    const materi = ev.materi_config || { juz_amma: [], juz_tabarok: [], bacaan_sholat: [], doa_harian: [] };
  
    container.innerHTML = `
      <form id="formSettings" onsubmit="saveSettings(event)">
        <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
          <div>
            <h5 class="fw-bold mb-0">Pengaturan Event & Template</h5>
            <p class="text-secondary small mb-0">Ubah judul acara, format nomor sertifikat, aset gambar, dan daftar materi hafalan.</p>
          </div>
          <button type="submit" id="btnSaveSettings" class="btn btn-brand btn-sm rounded-3 px-4">
            <i class="bi bi-save me-1"></i> Simpan Semua Perubahan
          </button>
        </div>
  
        <div class="row g-3">
          <!-- 1. Identitas Event -->
          <div class="col-12 col-lg-6">
            <div class="card card-modern p-4 h-100">
              <h6 class="fw-bold mb-3 text-success"><i class="bi bi-calendar-event me-1"></i> Identitas Kegiatan</h6>
              <div class="mb-3">
                <label class="form-label small fw-semibold">Judul Kegiatan</label>
                <input type="text" id="setTitle" class="form-control" value="${ev.title || ''}" required>
              </div>
              <div class="mb-3">
                <label class="form-label small fw-semibold">Subjudul / Nama Lembaga</label>
                <input type="text" id="setSubtitle" class="form-control" value="${ev.subtitle || ''}">
              </div>
              <div class="row g-2 mb-3">
                <div class="col-6">
                  <label class="form-label small fw-semibold">Tanggal Pelaksanaan</label>
                  <input type="text" id="setDateText" class="form-control" value="${ev.date_text || ''}">
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Tanggal TTD Rapor</label>
                  <input type="text" id="setReportDate" class="form-control" value="${ev.report_date_text || ''}">
                </div>
              </div>
              <div class="mb-3">
                <label class="form-label small fw-semibold">Lokasi Kegiatan</label>
                <input type="text" id="setLocation" class="form-control" value="${ev.location || ''}">
              </div>
              <div class="row g-2">
                <div class="col-7">
                  <label class="form-label small fw-semibold">Format Akhiran Nomor Sertifikat</label>
                  <input type="text" id="setCertSuffix" class="form-control" value="${ev.cert_number_suffix || ''}">
                  <div class="form-text small">Hasil: <code>001${ev.cert_number_suffix || ''}</code></div>
                </div>
                <div class="col-5">
                  <label class="form-label small fw-semibold">PIN Login Admin</label>
                  <input type="text" id="setAdminPin" class="form-control" value="${ev.admin_pin || '123456'}" required>
                </div>
              </div>
            </div>
          </div>
  
          <!-- 2. Aset Gambar Sertifikat & Rapor -->
          <div class="col-12 col-lg-6">
            <div class="card card-modern p-4 h-100">
              <h6 class="fw-bold mb-3 text-success"><i class="bi bi-image me-1"></i> Aset Sertifikat & Rapor</h6>
  
              <div class="mb-3">
                <label class="form-label small fw-semibold">Background Sertifikat Canva (A4 Landscape)</label>
                <input type="file" id="fileCertBg" class="form-control form-control-sm" accept="image/*">
                ${ev.cert_bg_url ? `<div class="mt-1"><a href="${ev.cert_bg_url}" target="_blank" class="small text-success"><i class="bi bi-check-circle me-1"></i>Lihat gambar terpasang</a></div>` : `<div class="form-text small">Jika kosong, akan memakai desain bingkai default.</div>`}
              </div>
  
              <div class="mb-3">
                <label class="form-label small fw-semibold">Logo TPQ (Kop Rapor Halaman 2)</label>
                <input type="file" id="fileLogoTpq" class="form-control form-control-sm" accept="image/*">
                ${ev.logo_tpq_url ? `<div class="mt-1"><a href="${ev.logo_tpq_url}" target="_blank" class="small text-success"><i class="bi bi-check-circle me-1"></i>Lihat logo terpasang</a></div>` : ''}
              </div>
  
              <div class="row g-2 mb-3">
                <div class="col-12">
                  <label class="form-label small fw-semibold">Nama Pengasuh (Rapor Halaman 2)</label>
                  <input type="text" id="setPengasuhName" class="form-control form-control-sm" value="${ev.pengasuh_name || 'UST. ROHMAT'}">
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">TTD Pengasuh (PNG)</label>
                  <input type="file" id="filePengasuhTtd" class="form-control form-control-sm" accept="image/*">
                  ${ev.pengasuh_ttd_url ? `<div class="mt-1"><a href="${ev.pengasuh_ttd_url}" target="_blank" class="small text-success">Terpasang</a></div>` : ''}
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Stempel Panitia (PNG)</label>
                  <input type="file" id="fileStempel" class="form-control form-control-sm" accept="image/*">
                  ${ev.stempel_url ? `<div class="mt-1"><a href="${ev.stempel_url}" target="_blank" class="small text-success">Terpasang</a></div>` : ''}
                </div>
              </div>
  
              <hr class="my-2">
              <div class="small fw-semibold mb-2">Posisi & Font Teks Sertifikat F4 Landscape (tengah = 165.1 mm)</div>
              <div class="row g-2 small">
                <!-- Baris Nama Santri -->
                <div class="col-12 fw-semibold text-success mt-1">Teks Nama Santri</div>
                <div class="col-6"><label class="form-label mb-0">Font Nama</label><select id="layNameFont" class="form-select form-select-sm">${fontOpts(layout.name_font)}</select></div>
                <div class="col-6"><label class="form-label mb-0">Ketebalan</label><select id="layNameWeight" class="form-select form-select-sm">${weightOpts(layout.name_weight)}</select></div>
                <div class="col-3"><label class="form-label mb-0">Nama X</label><input type="number" step="0.5" id="layNameX" class="form-control form-control-sm" value="${layout.name_x}"></div>
                <div class="col-3"><label class="form-label mb-0">Nama Y</label><input type="number" step="0.5" id="layNameY" class="form-control form-control-sm" value="${layout.name_y}"></div>
                <div class="col-3"><label class="form-label mb-0">Ukuran</label><input type="number" id="layNameSize" class="form-control form-control-sm" value="${layout.name_size}"></div>
                <div class="col-3"><label class="form-label mb-0">Warna</label><input type="color" id="layNameColor" class="form-control form-control-sm form-control-color w-100" value="${layout.name_color}"></div>

                <!-- Baris Nomor Sertifikat -->
                <div class="col-12 fw-semibold text-success mt-2">Teks Nomor Sertifikat</div>
                <div class="col-6"><label class="form-label mb-0">Font Nomor</label><select id="layNumFont" class="form-select form-select-sm">${fontOpts(layout.num_font)}</select></div>
                <div class="col-6"><label class="form-label mb-0">Ketebalan</label><select id="layNumWeight" class="form-select form-select-sm">${weightOpts(layout.num_weight)}</select></div>
                <div class="col-3"><label class="form-label mb-0">No. X</label><input type="number" step="0.5" id="layNumX" class="form-control form-control-sm" value="${layout.num_x}"></div>
                <div class="col-3"><label class="form-label mb-0">No. Y</label><input type="number" step="0.5" id="layNumY" class="form-control form-control-sm" value="${layout.num_y}"></div>
                <div class="col-3"><label class="form-label mb-0">Ukuran</label><input type="number" id="layNumSize" class="form-control form-control-sm" value="${layout.num_size}"></div>
                <div class="col-3"><label class="form-label mb-0">Warna</label><input type="color" id="layNumColor" class="form-control form-control-sm form-control-color w-100" value="${layout.num_color}"></div>
              </div>
            </div>
          </div>
  
          <!-- 3. Daftar Materi Dinamis -->
          <div class="col-12">
            <div class="card card-modern p-4">
              <h6 class="fw-bold mb-1 text-success"><i class="bi bi-list-check me-1"></i> Daftar Materi Imtihan (1 Baris = 1 Materi)</h6>
              <p class="text-secondary small mb-3">Ubah daftar ini kapan saja jika materi Nyantri berikutnya berbeda.</p>
              <div class="row g-3">
                <div class="col-12 col-md-6 col-lg-3">
                  <label class="form-label small fw-semibold">Juz 'Amma (${(materi.juz_amma || []).length})</label>
                  <textarea id="matJuzAmma" class="form-control form-control-sm" rows="10">${(materi.juz_amma || []).join('\n')}</textarea>
                </div>
                <div class="col-12 col-md-6 col-lg-3">
                  <label class="form-label small fw-semibold">Juz Tabarok (${(materi.juz_tabarok || []).length})</label>
                  <textarea id="matJuzTabarok" class="form-control form-control-sm" rows="10">${(materi.juz_tabarok || []).join('\n')}</textarea>
                </div>
                <div class="col-12 col-md-6 col-lg-3">
                  <label class="form-label small fw-semibold">Bacaan Sholat (${(materi.bacaan_sholat || []).length})</label>
                  <textarea id="matSholat" class="form-control form-control-sm" rows="10">${(materi.bacaan_sholat || []).join('\n')}</textarea>
                </div>
                <div class="col-12 col-md-6 col-lg-3">
                  <label class="form-label small fw-semibold">Doa Harian (${(materi.doa_harian || []).length})</label>
                  <textarea id="matDoa" class="form-control form-control-sm" rows="10">${(materi.doa_harian || []).join('\n')}</textarea>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    `;
  }
  
  function parseLines(id) {
    return document.getElementById(id).value
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
  }
  
  async function saveSettings(e) {
    e.preventDefault();
    const btn = document.getElementById('btnSaveSettings');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Menyimpan...';
  
    try {
      let cert_bg_url = CURRENT_EVENT.cert_bg_url;
      let logo_tpq_url = CURRENT_EVENT.logo_tpq_url;
      let pengasuh_ttd_url = CURRENT_EVENT.pengasuh_ttd_url;
      let stempel_url = CURRENT_EVENT.stempel_url;
  
      const fBg = document.getElementById('fileCertBg').files[0];
      const fLogo = document.getElementById('fileLogoTpq').files[0];
      const fTtd = document.getElementById('filePengasuhTtd').files[0];
      const fStempel = document.getElementById('fileStempel').files[0];
  
      if (fBg) cert_bg_url = await uploadAsset(fBg, 'templates');
      if (fLogo) logo_tpq_url = await uploadAsset(fLogo, 'templates');
      if (fTtd) pengasuh_ttd_url = await uploadAsset(fTtd, 'templates');
      if (fStempel) stempel_url = await uploadAsset(fStempel, 'templates');
  
      const payload = {
        title: document.getElementById('setTitle').value.trim(),
        subtitle: document.getElementById('setSubtitle').value.trim(),
        date_text: document.getElementById('setDateText').value.trim(),
        report_date_text: document.getElementById('setReportDate').value.trim(),
        location: document.getElementById('setLocation').value.trim(),
        cert_number_suffix: document.getElementById('setCertSuffix').value,
        admin_pin: document.getElementById('setAdminPin').value.trim(),
        pengasuh_name: document.getElementById('setPengasuhName').value.trim(),
        cert_bg_url,
        logo_tpq_url,
        pengasuh_ttd_url,
        stempel_url,
        cert_layout: {
          name_x: parseFloat(document.getElementById('layNameX').value) || 165.1,
          name_y: parseFloat(document.getElementById('layNameY').value) || 108,
          name_size: parseInt(document.getElementById('layNameSize').value) || 30,
          name_color: document.getElementById('layNameColor').value || '#14532d',
          name_font: document.getElementById('layNameFont').value || 'Montserrat',
          name_weight: document.getElementById('layNameWeight').value || '700',
          num_x: parseFloat(document.getElementById('layNumX').value) || 165.1,
          num_y: parseFloat(document.getElementById('layNumY').value) || 74,
          num_size: parseInt(document.getElementById('layNumSize').value) || 13,
          num_color: document.getElementById('layNumColor').value || '#334155',
          num_font: document.getElementById('layNumFont').value || 'Montserrat',
          num_weight: document.getElementById('layNumWeight').value || '500'
        },
        materi_config: {
          juz_amma: parseLines('matJuzAmma'),
          juz_tabarok: parseLines('matJuzTabarok'),
          bacaan_sholat: parseLines('matSholat'),
          doa_harian: parseLines('matDoa')
        }
      };
  
      const { data, error } = await db
        .from('events')
        .update(payload)
        .eq('id', CURRENT_EVENT.id)
        .select()
        .single();
  
      if (error) throw error;
  
      CURRENT_EVENT = data;
      document.getElementById('sidebarEventTitle').textContent = CURRENT_EVENT.title;
      Swal.fire('Berhasil!', 'Pengaturan event berhasil disimpan.', 'success');
      renderSettings();
    } catch (err) {
      console.error(err);
      Swal.fire('Gagal', err.message || 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-save me-1"></i> Simpan Semua Perubahan';
    }
  }