const { safeJson } = require('./security');

const CATEGORY_MAP = [
  { test: /informatika|komputer|sistem|teknik|statistika/i, categories: ['Teknologi', 'Data'] },
  { test: /desain|seni|komunikasi visual/i, categories: ['Desain'] },
  { test: /manajemen|ekonomi|bisnis|akuntansi|keuangan/i, categories: ['Bisnis', 'Keuangan', 'Marketing', 'Produk'] },
  { test: /psikologi|komunikasi|pendidikan|sastra/i, categories: ['HR', 'Marketing'] }
];

function scoreJob(user, job) {
  if (!user) return { score: 0, reasons: ['Masuk untuk melihat skor kecocokan.'] };

  const reasons = [];
  let score = 0;
  const skills = safeJson(user.skills, []);
  const haystack = [job.title, job.description, safeJson(job.requirements, []).join(' ')].join(' ').toLowerCase();

  // Kemampuan (40)
  if (skills.length) {
    const matched = skills.filter((s) => String(s).trim() && haystack.includes(String(s).toLowerCase()));
    score += Math.round((matched.length / skills.length) * 40);
    if (matched.length) reasons.push(`${matched.length} skill kamu cocok: ${matched.slice(0, 4).join(', ')}${matched.length > 4 ? '…' : ''}`);
  } else {
    score += 18;
    reasons.push('Lengkapi skill di profil agar skor lebih akurat.');
  }

  // Lokasi (20)
  const cities = safeJson(user.cities, []);
  if (cities.includes(job.city)) {
    score += 20;
    reasons.push(`Lokasi ${job.city} sesuai preferensi kamu.`);
  } else if (job.remote) {
    score += 14;
    reasons.push('Bisa dikerjakan remote meski di luar kota pilihan.');
  } else if (cities.length) {
    reasons.push(`Lokasi ${job.city} di luar kota pilihan kamu.`);
  }

  // Preferensi kerja (15)
  if (user.remote_only) {
    if (job.remote) { score += 15; reasons.push('Sesuai preferensi remote kamu.'); }
    else reasons.push('Kamu memilih remote-only.');
  } else {
    score += job.remote ? 12 : 15;
  }

  // Jurusan ↔ kategori (15)
  const map = CATEGORY_MAP.find((m) => m.test.test(user.major || ''));
  if (map && map.categories.includes(job.category)) {
    score += 15;
    reasons.push(`Relevan dengan jurusan ${user.major}.`);
  } else if (!user.major) {
    score += 7;
  } else {
    score += 5;
  }

  // Kompensasi (10)
  if (job.paid && job.stipend_max >= 1500000) {
    score += 10;
    reasons.push('Uang saku kompetitif.');
  } else if (job.paid) {
    score += 7;
  } else {
    score += 3;
    reasons.push('Tanpa uang saku, tapi bisa konversi SKS.');
  }

  return { score: Math.min(100, score), reasons };
}

module.exports = { scoreJob };
