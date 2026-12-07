// js/config.js
const SUPABASE_URL = 'https://hyegpermceazmsogjdnl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Ao58C9YdsgcvEfRXQwR_Zw_t88LFxdZ';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Ambil data event yang sedang aktif
async function getActiveEvent() {
  const { data, error } = await db
    .from('events')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  return data;
}

// Helper Upload Gambar ke Supabase Storage
async function uploadAsset(file, folder = 'general') {
  const ext = file.name.split('.').pop();
  const fileName = `${folder}/${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
  const { error } = await db.storage.from('nyantri-assets').upload(fileName, file, {
    cacheControl: '3600',
    upsert: true
  });
  if (error) throw error;
  const { data } = db.storage.from('nyantri-assets').getPublicUrl(fileName);
  return data.publicUrl;
}

// Format Nomor Sertifikat: 001 / NML-12 / TPQ.AM / XII 2026
function formatCertNumber(seq, suffix) {
  const num = String(seq || 1).padStart(3, '0');
  return `${num}${suffix || ' / NML-12 / TPQ.AM / XII 2026'}`;
}