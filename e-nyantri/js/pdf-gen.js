// js/pdf-gen.js
const IMG_CACHE = {};

// Ukuran F4 (8.5 x 13 inci dalam satuan mm)
const F4_W = 215.9; // Lebar Portrait / Tinggi Landscape
const F4_H = 330.2; // Tinggi Portrait / Lebar Landscape

// Muat & kompres gambar otomatis lewat Canvas agar PDF tetap ringan (< 1 MB)
async function loadOptimizedImage(url, { maxPx = 700, asJpeg = false, quality = 0.85 } = {}) {
  if (!url) return null;
  const cacheKey = `${url}|${maxPx}|${asJpeg}`;
  if (IMG_CACHE[cacheKey]) return IMG_CACHE[cacheKey];

  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);

    const result = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objUrl);

        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxPx || h > maxPx) {
          const scale = Math.min(maxPx / w, maxPx / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        if (asJpeg) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);

        const format = asJpeg ? 'JPEG' : 'PNG';
        const dataUrl = asJpeg
          ? canvas.toDataURL('image/jpeg', quality)
          : canvas.toDataURL('image/png');

        resolve({ dataUrl, format, width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(null);
      };
      img.src = objUrl;
    });

    if (result) IMG_CACHE[cacheKey] = result;
    return result;
  } catch (err) {
    console.warn('Gagal memuat gambar:', url, err);
    return null;
  }
}

// Tempel gambar proporsional di dalam kotak (untuk Logo TPQ)
function addImageProportional(doc, imgObj, boxX, boxY, maxW, maxH) {
  if (!imgObj || !imgObj.dataUrl) return;
  const ratio = Math.min(maxW / imgObj.width, maxH / imgObj.height);
  const drawW = imgObj.width * ratio;
  const drawH = imgObj.height * ratio;
  const drawX = boxX + (maxW - drawW) / 2;
  const drawY = boxY + (maxH - drawH) / 2;
  doc.addImage(imgObj.dataUrl, imgObj.format, drawX, drawY, drawW, drawH, undefined, 'FAST');
}

// Tempel gambar dengan LEBAR pasti (mm), tinggi menyesuaikan rasio asli (untuk Cap 55 mm)
function addImageFixedWidth(doc, imgObj, centerX, centerY, targetW) {
  if (!imgObj || !imgObj.dataUrl) return;
  const drawW = targetW;
  const drawH = targetW * (imgObj.height / imgObj.width);
  doc.addImage(imgObj.dataUrl, imgObj.format, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH, undefined, 'FAST');
}

// Tempel gambar dengan TINGGI pasti (mm), lebar menyesuaikan rasio asli (untuk TTD 25 mm)
function addImageFixedHeight(doc, imgObj, centerX, centerY, targetH) {
  if (!imgObj || !imgObj.dataUrl) return;
  const drawH = targetH;
  const drawW = targetH * (imgObj.width / imgObj.height);
  doc.addImage(imgObj.dataUrl, imgObj.format, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH, undefined, 'FAST');
}

function hexToRgb(hex) {
  const clean = (hex || '#000000').replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Render teks pakai Google Font (Montserrat Bold/Medium, dll.) resolusi cetak 300 DPI
async function addStyledCertText(doc, text, xMm, yMm, { font = 'Montserrat', weight = '700', sizePt = 28, color = '#000000' } = {}) {
  if (!text) return;

  // Pastikan font Google sudah selesai dimuat browser
  try {
    await document.fonts.load(`${weight} 48px "${font}"`);
  } catch (e) {}

  const pxPerMm = 12; // ~305 DPI agar hasil cetak tajam
  const fontPx = sizePt * 0.352778 * pxPerMm;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${weight} ${fontPx}px "${font}", sans-serif`;

  const metrics = ctx.measureText(text);
  const padX = Math.ceil(fontPx * 0.4);
  const padTop = Math.ceil(fontPx * 1.25);
  const padBottom = Math.ceil(fontPx * 0.45);

  canvas.width = Math.max(10, Math.ceil(metrics.width + padX * 2));
  canvas.height = Math.max(10, padTop + padBottom);

  ctx.font = `${weight} ${fontPx}px "${font}", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, canvas.width / 2, padTop);

  const drawW = canvas.width / pxPerMm;
  const drawH = canvas.height / pxPerMm;
  const drawX = xMm - (drawW / 2);
  const drawY = yMm - (padTop / pxPerMm);

  doc.addImage(canvas.toDataURL('image/png'), 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
}

// Fungsi utama pembuat 1 file PDF F4 (Hal 1: Sertifikat Landscape, Hal 2: Rapor Portrait)
async function buildSantriPDF(santri, imtihanData, asatidzObj) {
  const { jsPDF } = window.jspdf;
  const ev = CURRENT_EVENT;
  const materi = ev.materi_config || { juz_amma: [], juz_tabarok: [], bacaan_sholat: [], doa_harian: [] };
  const layout = ev.cert_layout || {
    name_x: 165.1, name_y: 108, name_size: 30, name_color: '#14532d',
    num_x: 165.1, num_y: 74, num_size: 13, num_color: '#334155'
  };

  // Muat semua aset gambar paralel dengan kompresi otomatis
  const [bgImg, logoImg, ttdPengasuhImg, stempelImg, ttdAsatidzImg] = await Promise.all([
    loadOptimizedImage(ev.cert_bg_url,      { maxPx: 1900, asJpeg: true,  quality: 0.85 }),
    loadOptimizedImage(ev.logo_tpq_url,     { maxPx: 500,  asJpeg: false }),
    loadOptimizedImage(ev.pengasuh_ttd_url, { maxPx: 600,  asJpeg: false }),
    loadOptimizedImage(ev.stempel_url,      { maxPx: 700,  asJpeg: false }),
    loadOptimizedImage(asatidzObj?.signature_url, { maxPx: 600, asJpeg: false })
  ]);

  // ========================================================
  // HALAMAN 1: SERTIFIKAT PENGHARGAAN (F4 LANDSCAPE 330.2 x 215.9 mm)
  // ========================================================
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [F4_W, F4_H],
    compress: true
  });

  const p1CenterX = F4_H / 2; // 165.1 mm

  if (bgImg) {
    doc.addImage(bgImg.dataUrl, bgImg.format, 0, 0, F4_H, F4_W, undefined, 'FAST');
  } else {
    doc.setFillColor(250, 253, 250);
    doc.rect(0, 0, F4_H, F4_W, 'F');
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(3);
    doc.rect(10, 10, F4_H - 20, F4_W - 20);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.8);
    doc.rect(14, 14, F4_H - 28, F4_W - 28);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(28);
    doc.setTextColor(20, 83, 45);
    doc.text('SERTIFIKAT PENGHARGAAN', p1CenterX, 46, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(71, 85, 105);
    doc.text('Diberikan Kepada :', p1CenterX, 88, { align: 'center' });

    doc.setFontSize(12);
    doc.text(`Sebagai PESERTA dalam kegiatan "${ev.title}"`, p1CenterX, 130, { align: 'center' });
    doc.text(`yang diselenggarakan pada ${ev.date_text} di ${ev.location}.`, p1CenterX, 138, { align: 'center' });
  }

  // Cetak Nomor Sertifikat (Bawaan: Montserrat Medium)
  const certNumber = formatCertNumber(santri.cert_seq, ev.cert_number_suffix);
  await addStyledCertText(doc, certNumber, layout.num_x || p1CenterX, layout.num_y || 74, {
    font: layout.num_font || 'Montserrat',
    weight: layout.num_weight || '500',
    sizePt: layout.num_size || 13,
    color: layout.num_color || '#334155'
  });

  // Cetak Nama Santri (Bawaan: Montserrat Bold, otomatis kecilkan sedikit jika nama panjang)
  const namaSantri = (santri.nama_lengkap || '').toUpperCase();
  let nameFontSize = layout.name_size || 30;
  if (namaSantri.length > 28) nameFontSize = Math.max(19, nameFontSize - 6);
  else if (namaSantri.length > 22) nameFontSize = Math.max(22, nameFontSize - 3);

  await addStyledCertText(doc, namaSantri, layout.name_x || p1CenterX, layout.name_y || 108, {
    font: layout.name_font || 'Montserrat',
    weight: layout.name_weight || '700',
    sizePt: nameFontSize,
    color: layout.name_color || '#14532d'
  });

  // // Cetak Nomor Sertifikat
  // const certNumber = formatCertNumber(santri.cert_seq, ev.cert_number_suffix);
  // const [nr, ng, nb] = hexToRgb(layout.num_color);
  // doc.setFont('helvetica', 'normal');
  // doc.setFontSize(layout.num_size || 13);
  // doc.setTextColor(nr, ng, nb);
  // doc.text(certNumber, layout.num_x || p1CenterX, layout.num_y || 74, { align: 'center' });

  // // Cetak Nama Santri
  // const namaSantri = (santri.nama_lengkap || '').toUpperCase();
  // let nameFontSize = layout.name_size || 30;
  // if (namaSantri.length > 28) nameFontSize = Math.max(19, nameFontSize - 6);
  // else if (namaSantri.length > 22) nameFontSize = Math.max(22, nameFontSize - 3);

  // const [sr, sg, sb] = hexToRgb(layout.name_color);
  // doc.setFont('helvetica', 'bold');
  // doc.setFontSize(nameFontSize);
  // doc.setTextColor(sr, sg, sb);
  // doc.text(namaSantri, layout.name_x || p1CenterX, layout.name_y || 108, { align: 'center' });

  
  // ========================================================
  // HALAMAN 2: PRESTASI HASIL BELAJAR (F4 PORTRAIT 215.9 x 330.2 mm)
  // ========================================================
  doc.addPage([F4_W, F4_H], 'portrait');

  // --- CUKUP UBAH 2 ANGKA INI UNTUK MENGATUR SKALA HALAMAN 2 ---
  const margin = 6;       // Margin tepi dalam mm (6 = 0,6 cm; makin kecil makin lebar tabel)
  const SCALE = 1.07;     // Skala semua tulisan (1.0 = normal, 1.07 = +7% lebih besar, 1.12 = +12%)
  // -------------------------------------------------------------

  const p2CenterX = F4_W / 2; // 107.95 mm
  const contentW = F4_W - (margin * 2); // Lebar area isi otomatis mengikuti margin
  const halfW = contentW / 2;
  const colNo = 9.5;
  const colNilai = 16;
  const colNama = halfW - colNo - colNilai; // Lebar kolom Nama Hafalan otomatis melebar

  doc.setTextColor(0, 0, 0);

  // 1. KOP SURAT (Ukuran logo bisa diubah manual di 2 angka terakhir: lebar, tinggi)
  if (logoImg) {
    addImageProportional(doc, logoImg, margin, margin - 5, 30, 30);
  }
  const kopTop = margin + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5 * SCALE);
  doc.text("TAMAN PENDIDIKAN AL QUR'AN", p2CenterX, kopTop, { align: 'center' });
  doc.setFontSize(12.5 * SCALE);
  doc.text((ev.subtitle || 'AL MUJAAHIDIIN SINDANGHAJI - BANTARPANJANG').toUpperCase(), p2CenterX, kopTop + 6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9 * SCALE);
  doc.text('Jl. Sindanghaji RT 06 RW 05 Bantarpanjang - Cimanggu - Cilacap 53256', p2CenterX, kopTop + 11.2, { align: 'center' });

  const lineY = kopTop + 15.2;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.9);
  doc.line(margin, lineY, F4_W - margin, lineY);
  doc.setLineWidth(0.3);
  doc.line(margin, lineY + 1.2, F4_W - margin, lineY + 1.2);

  // 2. JUDUL RAPOR
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5 * SCALE);
  doc.text('PRESTASI HASIL BELAJAR', p2CenterX, lineY + 6.5, { align: 'center' });
  doc.setFontSize(10.5 * SCALE);
  doc.text(`KEGIATAN "${(ev.title || '').toUpperCase()}"`, p2CenterX, lineY + 11.8, { align: 'center' });

  // 3. IDENTITAS SANTRI
  const ortuName = santri.nama_ayah || santri.nama_ibu || santri.nama_wali || '-';
  const idY = lineY + 17.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5 * SCALE);
  doc.text('Nama Santri', margin, idY);
  doc.text(`: ${namaSantri}`, margin + 45, idY);
  doc.text('Nomor Halaqoh', margin, idY + 4.8);
  doc.text(`: ${santri.halaqoh_no || asatidzObj?.halaqoh_no || '-'}`, margin + 45, idY + 4.8);
  doc.text('Nama Orang Tua / Wali', margin, idY + 9.6);
  doc.text(`: ${ortuName.toUpperCase()}`, margin + 45, idY + 9.6);

  // Gaya bersama untuk semua tabel (Otomatis ikut SCALE & margin)
  const tableBaseStyles = {
    fontSize: 9.5 * SCALE,
    cellPadding: { top: 0.9, bottom: 0.9, left: 1.4, right: 1.0 },
    textColor: [0, 0, 0],
    lineColor: [0, 0, 0],
    lineWidth: 0.25,
    valign: 'middle'
  };

  const headFontSize = 10 * SCALE;

  const sixColStyles = {
    0: { halign: 'center', cellWidth: colNo },
    1: { cellWidth: colNama },
    2: { halign: 'center', cellWidth: colNilai, fontStyle: 'bold' },
    3: { halign: 'center', cellWidth: colNo },
    4: { cellWidth: colNama },
    5: { halign: 'center', cellWidth: colNilai, fontStyle: 'bold' }
  };

  // 4. TABEL JUZ 'AMMA
  const jaList = materi.juz_amma || [];
  const jaVals = imtihanData?.juz_amma || {};
  const half = Math.ceil(jaList.length / 2);
  const jaRows = [];

  for (let i = 0; i < half; i++) {
    const leftName = jaList[i] || '';
    const rightIdx = i + half;
    const rightName = jaList[rightIdx] || '';
    jaRows.push([
      leftName ? i + 1 : '',
      leftName.toUpperCase(),
      leftName ? (jaVals[leftName] || '-') : '',
      rightName ? rightIdx + 1 : '',
      rightName.toUpperCase(),
      rightName ? (jaVals[rightName] || '-') : ''
    ]);
  }

  doc.autoTable({
    startY: idY + 12.5,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableBaseStyles,
    columnStyles: sixColStyles,
    head: [
      [
        { content: 'NO', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'NAMA HAFALAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'NILAI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'NO', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'NAMA HAFALAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'NILAI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } }
      ],
      [
        { content: "JUZ 'AMMA", colSpan: 6, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } }
      ]
    ],
    body: jaRows
  });

  // 5. TABEL HAFALAN LAIN (Kiri: Juz Tabarok / Bacaan Sholat, Kanan: Doa Harian)
  const tipePilihan = imtihanData?.hafalan_pilihan_tipe === 'tabarok' ? 'tabarok' : 'sholat';
  const leftLabel = tipePilihan === 'tabarok' ? 'JUZ TABAROK' : 'BACAAN SHOLAT';
  const leftList = tipePilihan === 'tabarok' ? (materi.juz_tabarok || []) : (materi.bacaan_sholat || []);
  const leftVals = imtihanData?.hafalan_pilihan || {};

  const doaList = materi.doa_harian || [];
  const doaVals = imtihanData?.doa_harian || {};
  const maxOther = Math.max(leftList.length, doaList.length);
  const otherRows = [];

  for (let i = 0; i < maxOther; i++) {
    const lName = leftList[i] || '';
    const rName = doaList[i] || '';
    otherRows.push([
      lName ? i + 1 : '',
      lName.toUpperCase(),
      lName ? (leftVals[lName] || '-') : '',
      rName ? i + 1 : '',
      rName.toUpperCase(),
      rName ? (doaVals[rName] || '-') : ''
    ]);
  }

  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 2.5,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableBaseStyles,
    columnStyles: sixColStyles,
    head: [
      [
        { content: leftLabel, colSpan: 3, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } },
        { content: 'DOA HARIAN', colSpan: 3, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } }
      ]
    ],
    body: otherRows
  });

  // 6. TABEL NILAI SIKAP
  const sk = imtihanData?.sikap || {};
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 2.5,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { ...tableBaseStyles, halign: 'center', fontSize: 9.8 * SCALE, cellPadding: 1.2 },
    head: [
      [{ content: 'NILAI SIKAP', colSpan: 5, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: headFontSize } }],
      [
        { content: 'HALAQOH', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
        { content: 'MATERI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
        { content: 'KEPADA ASATIDZ', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
        { content: 'KEPADA TEMAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
        { content: 'TUGAS', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } }
      ]
    ],
    body: [[
      { content: sk.halaqoh || '-', styles: { fontStyle: 'bold' } },
      { content: sk.materi || '-', styles: { fontStyle: 'bold' } },
      { content: sk.asatidz || '-', styles: { fontStyle: 'bold' } },
      { content: sk.teman || '-', styles: { fontStyle: 'bold' } },
      { content: sk.tugas || '-', styles: { fontStyle: 'bold' } }
    ]]
  });

  // 7. AREA TANDA TANGAN
  // --- UBAH ANGKA INI UNTUK MENGATUR SKALA SELURUH AREA TANDA TANGAN ---
  const SIGN_SCALE = 1.2; // 1.0 = normal, 1.2 = +20% lebih besar, 1.3 = +30%
  // ---------------------------------------------------------------------

  const signY = doc.lastAutoTable.finalY + 5.5;
  const halfGap = 44 * SIGN_SCALE; // Jarak kolom kiri/kanan dari tengah ikut proporsional
  const leftSignX = p2CenterX - halfGap;
  const rightSignX = p2CenterX + halfGap;
  const pembimbingName = (imtihanData?.asatidz_name || asatidzObj?.nama || '....................').toUpperCase();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5 * SIGN_SCALE);
  doc.text(ev.report_date_text || 'Cimanggu, 24 Desember 2026', p2CenterX, signY, { align: 'center' });
  doc.text('Pengasuh,', leftSignX, signY + (5.5 * SIGN_SCALE), { align: 'center' });
  doc.text('Pembimbing,', rightSignX, signY + (5.5 * SIGN_SCALE), { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10 * SIGN_SCALE);
  doc.text((ev.pengasuh_name || 'UST. ROHMAT').toUpperCase(), leftSignX, signY + (30 * SIGN_SCALE), { align: 'center' });
  doc.text(pembimbingName, rightSignX, signY + (30 * SIGN_SCALE), { align: 'center' });

  const imgCenterY = signY + (18 * SIGN_SCALE);

  // Cap Panitia: lebar dasar 55 mm ikut membesar sesuai SIGN_SCALE
  if (stempelImg) {
    addImageFixedWidth(doc, stempelImg, p2CenterX, imgCenterY, 55 * SIGN_SCALE);
  }
  // TTD Pengasuh & Pembimbing: tinggi dasar 25 mm ikut membesar sesuai SIGN_SCALE
  if (ttdPengasuhImg) {
    addImageFixedHeight(doc, ttdPengasuhImg, leftSignX, imgCenterY, 25 * SIGN_SCALE);
  }
  if (ttdAsatidzImg) {
    addImageFixedHeight(doc, ttdAsatidzImg, rightSignX, imgCenterY, 25 * SIGN_SCALE);
  }

  // // 7. AREA TANDA TANGAN
  // const signY = doc.lastAutoTable.finalY + 5.5;
  // const leftSignX = 64;
  // const rightSignX = 152;
  // const pembimbingName = (imtihanData?.asatidz_name || asatidzObj?.nama || '....................').toUpperCase();

  // doc.setFont('helvetica', 'normal');
  // doc.setFontSize(9.5 * SCALE);
  // doc.text(ev.report_date_text || 'Cimanggu, 24 Desember 2026', p2CenterX, signY, { align: 'center' });
  // doc.text('Pengasuh,', leftSignX, signY + 5.5, { align: 'center' });
  // doc.text('Pembimbing,', rightSignX, signY + 5.5, { align: 'center' });

  // doc.setFont('helvetica', 'bold');
  // doc.setFontSize(10 * SCALE);
  // doc.text((ev.pengasuh_name || 'UST. ROHMAT').toUpperCase(), leftSignX, signY + 30, { align: 'center' });
  // doc.text(pembimbingName, rightSignX, signY + 30, { align: 'center' });

  // // Cap Panitia: lebar 55 mm tepat di tengah
  // if (stempelImg) {
  //   addImageFixedWidth(doc, stempelImg, p2CenterX, signY + 18, 55);
  // }
  // // TTD Pengasuh & Pembimbing: tinggi 25 mm
  // if (ttdPengasuhImg) {
  //   addImageFixedHeight(doc, ttdPengasuhImg, leftSignX, signY + 18, 25);
  // }
  // if (ttdAsatidzImg) {
  //   addImageFixedHeight(doc, ttdAsatidzImg, rightSignX, signY + 18, 25);
  // }

  // // ========================================================
  // // HALAMAN 2: PRESTASI HASIL BELAJAR (F4 PORTRAIT 215.9 x 330.2 mm)
  // // Margin semua tepi: 10 mm (1 cm) | Area isi: 195.9 mm
  // // ========================================================
  // doc.addPage([F4_W, F4_H], 'portrait');
  // const margin = 10;
  // const p2CenterX = F4_W / 2; // 107.95 mm
  // doc.setTextColor(0, 0, 0);

  // // 1. KOP SURAT (Logo TPQ diperbesar ke 22 x 22 mm)
  // if (logoImg) {
  //   addImageProportional(doc, logoImg, margin, 3, 30, 30);
  // }
  // doc.setFont('helvetica', 'bold');
  // doc.setFontSize(13.5);
  // doc.text("TAMAN PENDIDIKAN AL QUR'AN", p2CenterX, 14, { align: 'center' });
  // doc.setFontSize(12.5);
  // doc.text((ev.subtitle || 'AL MUJAAHIDIIN SINDANGHAJI - BANTARPANJANG').toUpperCase(), p2CenterX, 19.8, { align: 'center' });
  // doc.setFont('helvetica', 'normal');
  // doc.setFontSize(9);
  // doc.text('Jl. Sindanghaji RT 06 RW 05 Bantarpanjang - Cimanggu - Cilacap 53256', p2CenterX, 25, { align: 'center' });

  // doc.setDrawColor(0, 0, 0);
  // doc.setLineWidth(0.9);
  // doc.line(margin, 29.2, F4_W - margin, 29.2);
  // doc.setLineWidth(0.3);
  // doc.line(margin, 30.4, F4_W - margin, 30.4);

  // // 2. JUDUL RAPOR
  // doc.setFont('helvetica', 'bold');
  // doc.setFontSize(11.5);
  // doc.text('PRESTASI HASIL BELAJAR', p2CenterX, 35.8, { align: 'center' });
  // doc.setFontSize(10.5);
  // doc.text(`KEGIATAN "${(ev.title || '').toUpperCase()}"`, p2CenterX, 40.8, { align: 'center' });

  // // 3. IDENTITAS SANTRI
  // const ortuName = santri.nama_ayah || santri.nama_ibu || santri.nama_wali || '-';
  // doc.setFont('helvetica', 'normal');
  // doc.setFontSize(9.5);
  // doc.text('Nama Santri', margin, 46.5);
  // doc.text(`: ${namaSantri}`, 52, 46.5);
  // doc.text('Nomor Halaqoh', margin, 51);
  // doc.text(`: ${santri.halaqoh_no || asatidzObj?.halaqoh_no || '-'}`, 52, 51);
  // doc.text('Nama Orang Tua / Wali', margin, 55.5);
  // doc.text(`: ${ortuName.toUpperCase()}`, 52, 55.5);

  // // Gaya bersama untuk semua tabel (Font diperbesar, padding vertikal ramping agar pas 1 halaman F4)
  // const tableBaseStyles = {
  //   fontSize: 9.5,
  //   cellPadding: { top: 0.9, bottom: 0.9, left: 1.4, right: 1.0 },
  //   textColor: [0, 0, 0],
  //   lineColor: [0, 0, 0],
  //   lineWidth: 0.25,
  //   valign: 'middle'
  // };

  // // Total lebar = 9 + 73.95 + 15 + 9 + 73.95 + 15 = 195.9 mm
  // const sixColStyles = {
  //   0: { halign: 'center', cellWidth: 9 },
  //   1: { cellWidth: 73.95 },
  //   2: { halign: 'center', cellWidth: 15, fontStyle: 'bold' },
  //   3: { halign: 'center', cellWidth: 9 },
  //   4: { cellWidth: 73.95 },
  //   5: { halign: 'center', cellWidth: 15, fontStyle: 'bold' }
  // };

  // // 4. TABEL JUZ 'AMMA
  // const jaList = materi.juz_amma || [];
  // const jaVals = imtihanData?.juz_amma || {};
  // const half = Math.ceil(jaList.length / 2);
  // const jaRows = [];

  // for (let i = 0; i < half; i++) {
  //   const leftName = jaList[i] || '';
  //   const rightIdx = i + half;
  //   const rightName = jaList[rightIdx] || '';
  //   jaRows.push([
  //     leftName ? i + 1 : '',
  //     leftName.toUpperCase(),
  //     leftName ? (jaVals[leftName] || '-') : '',
  //     rightName ? rightIdx + 1 : '',
  //     rightName.toUpperCase(),
  //     rightName ? (jaVals[rightName] || '-') : ''
  //   ]);
  // }

  // doc.autoTable({
  //   startY: 58.5,
  //   margin: { left: margin, right: margin },
  //   theme: 'grid',
  //   styles: tableBaseStyles,
  //   columnStyles: sixColStyles,
  //   head: [
  //     [
  //       { content: 'NO', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'NAMA HAFALAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'NILAI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'NO', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'NAMA HAFALAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'NILAI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center', fontStyle: 'bold', fontSize: 10 } }
  //     ],
  //     [
  //       { content: "JUZ 'AMMA", colSpan: 6, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: 10 } }
  //     ]
  //   ],
  //   body: jaRows
  // });

  // // 5. TABEL HAFALAN LAIN (Kiri: Juz Tabarok / Bacaan Sholat, Kanan: Doa Harian)
  // const tipePilihan = imtihanData?.hafalan_pilihan_tipe === 'tabarok' ? 'tabarok' : 'sholat';
  // const leftLabel = tipePilihan === 'tabarok' ? 'JUZ TABAROK' : 'BACAAN SHOLAT';
  // const leftList = tipePilihan === 'tabarok' ? (materi.juz_tabarok || []) : (materi.bacaan_sholat || []);
  // const leftVals = imtihanData?.hafalan_pilihan || {};

  // const doaList = materi.doa_harian || [];
  // const doaVals = imtihanData?.doa_harian || {};
  // const maxOther = Math.max(leftList.length, doaList.length);
  // const otherRows = [];

  // for (let i = 0; i < maxOther; i++) {
  //   const lName = leftList[i] || '';
  //   const rName = doaList[i] || '';
  //   otherRows.push([
  //     lName ? i + 1 : '',
  //     lName.toUpperCase(),
  //     lName ? (leftVals[lName] || '-') : '',
  //     rName ? i + 1 : '',
  //     rName.toUpperCase(),
  //     rName ? (doaVals[rName] || '-') : ''
  //   ]);
  // }

  // doc.autoTable({
  //   startY: doc.lastAutoTable.finalY + 2.5,
  //   margin: { left: margin, right: margin },
  //   theme: 'grid',
  //   styles: tableBaseStyles,
  //   columnStyles: sixColStyles,
  //   head: [
  //     [
  //       { content: leftLabel, colSpan: 3, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: 10 } },
  //       { content: 'DOA HARIAN', colSpan: 3, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: 10 } }
  //     ]
  //   ],
  //   body: otherRows
  // });

  // // 6. TABEL NILAI SIKAP
  // const sk = imtihanData?.sikap || {};
  // doc.autoTable({
  //   startY: doc.lastAutoTable.finalY + 2.5,
  //   margin: { left: margin, right: margin },
  //   theme: 'grid',
  //   styles: { ...tableBaseStyles, halign: 'center', fontSize: 9.8, cellPadding: 1.3 },
  //   head: [
  //     [{ content: 'NILAI SIKAP', colSpan: 5, styles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold', fontSize: 10 } }],
  //     [
  //       { content: 'HALAQOH', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
  //       { content: 'MATERI', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
  //       { content: 'KEPADA ASATIDZ', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
  //       { content: 'KEPADA TEMAN', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } },
  //       { content: 'TUGAS', styles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' } }
  //     ]
  //   ],
  //   body: [[
  //     { content: sk.halaqoh || '-', styles: { fontStyle: 'bold' } },
  //     { content: sk.materi || '-', styles: { fontStyle: 'bold' } },
  //     { content: sk.asatidz || '-', styles: { fontStyle: 'bold' } },
  //     { content: sk.teman || '-', styles: { fontStyle: 'bold' } },
  //     { content: sk.tugas || '-', styles: { fontStyle: 'bold' } }
  //   ]]
  // });

  // // 7. AREA TANDA TANGAN (Selalu di bawah tabel, tidak menabrak)
  // const signY = doc.lastAutoTable.finalY + 6;
  // const leftSignX = 64;   // Lebih dekat ke tengah (jarak antar kolom 88 mm)
  // const rightSignX = 152;
  // const pembimbingName = (imtihanData?.asatidz_name || asatidzObj?.nama || '....................').toUpperCase();

  // doc.setFont('helvetica', 'normal');
  // doc.setFontSize(9.5);
  // // Tanggal tepat di tengah atas
  // doc.text(ev.report_date_text || 'Cimanggu, 24 Desember 2026', p2CenterX, signY, { align: 'center' });
  // doc.text('Pengasuh,', leftSignX, signY + 5.5, { align: 'center' });
  // doc.text('Pembimbing,', rightSignX, signY + 5.5, { align: 'center' });

  // doc.setFont('helvetica', 'bold');
  // doc.setFontSize(10);
  // doc.text((ev.pengasuh_name || 'UST. ROHMAT').toUpperCase(), leftSignX, signY + 30, { align: 'center' });
  // doc.text(pembimbingName, rightSignX, signY + 30, { align: 'center' });

  // // Cap Panitia: lebar 55 mm tepat di tengah antara Pengasuh & Pembimbing
  // if (stempelImg) {
  //   addImageFixedWidth(doc, stempelImg, p2CenterX, signY + 18, 55);
  // }
  // // TTD Pengasuh: tinggi 25 mm
  // if (ttdPengasuhImg) {
  //   addImageFixedHeight(doc, ttdPengasuhImg, leftSignX, signY + 18, 25);
  // }
  // // TTD Pembimbing: tinggi 25 mm
  // if (ttdAsatidzImg) {
  //   addImageFixedHeight(doc, ttdAsatidzImg, rightSignX, signY + 18, 25);
  // }

  return doc;
}

// Download 1 PDF Santri
async function downloadSinglePDF(santriId) {
  const santri = IMTIHAN_SANTRI.find(s => s.id === santriId);
  if (!santri) return;
  const imtihanData = IMTIHAN_MAP[santriId] || null;
  const asatidzObj = IMTIHAN_ASATIDZ.find(a => a.id === (imtihanData?.asatidz_id || santri.asatidz_id))
    || IMTIHAN_ASATIDZ.find(a => (a.nama || '').toUpperCase() === (imtihanData?.asatidz_name || '').toUpperCase());

  Swal.fire({ title: 'Membuat PDF...', text: santri.nama_lengkap, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const doc = await buildSantriPDF(santri, imtihanData, asatidzObj);
    const safeName = (santri.nama_lengkap || 'SANTRI').replace(/[\\/:*?"<>|]/g, '');
    doc.save(`${safeName}.pdf`);
    Swal.close();
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal Membuat PDF', err.message, 'error');
  }
}

// Download Semua PDF dalam 1 File ZIP
async function downloadAllPDFZip() {
  const list = getFilteredImtihanSantri().filter(s => !!IMTIHAN_MAP[s.id]);
  if (list.length === 0) {
    return Swal.fire('Belum Ada Nilai', 'Minimal harus ada 1 santri yang sudah dinilai untuk diunduh.', 'warning');
  }

  const confirm = await Swal.fire({
    title: `Download ${list.length} PDF (.ZIP)?`,
    text: 'Semua santri yang sudah dinilai akan digabung menjadi 1 file ZIP.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Mulai Download'
  });
  if (!confirm.isConfirmed) return;

  Swal.fire({
    title: 'Memproses PDF...',
    html: `<div id="zipProgress">0 / ${list.length} santri</div>`,
    allowOutsideClick: false,
    didOpen: () => Swal.showLoading()
  });

  try {
    const zip = new JSZip();
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const imtihanData = IMTIHAN_MAP[s.id];
      const asatidzObj = IMTIHAN_ASATIDZ.find(a => a.id === (imtihanData?.asatidz_id || s.asatidz_id))
        || IMTIHAN_ASATIDZ.find(a => (a.nama || '').toUpperCase() === (imtihanData?.asatidz_name || '').toUpperCase());

      const doc = await buildSantriPDF(s, imtihanData, asatidzObj);
      const pdfBlob = doc.output('blob');
      const seq = String(s.cert_seq || i + 1).padStart(3, '0');
      const safeName = (s.nama_lengkap || 'SANTRI').replace(/[\\/:*?"<>|]/g, '');
      zip.file(`${seq}_${safeName}.pdf`, pdfBlob);

      const prog = document.getElementById('zipProgress');
      if (prog) prog.textContent = `${i + 1} / ${list.length} santri (${s.nama_lengkap})`;
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(zipBlob);
    a.download = `Sertifikat_Rapor_${CURRENT_EVENT.title.replace(/[^a-zA-Z0-9]/g, '_')}.zip`;
    a.click();
    Swal.fire('Selesai!', `${list.length} file PDF berhasil dikemas dalam ZIP.`, 'success');
  } catch (err) {
    console.error(err);
    Swal.fire('Gagal', err.message, 'error');
  }
}