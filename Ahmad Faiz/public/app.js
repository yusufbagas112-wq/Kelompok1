(() => {
  'use strict';

  const state = { user: null, jobs: [], applications: [], view: 'jobs', billing: null };
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = (n) => Number(n) ? 'Rp' + Number(n).toLocaleString('id-ID') : 'Tanpa uang saku';
  const date = (s) => { try { return new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
  const statusLabel = { applied: 'Dikirim', reviewed: 'Ditinjau', interview: 'Interview', offer: 'Offer', rejected: 'Ditolak', withdrawn: 'Dibatalkan' };

  async function api(path, options = {}) {
    const opts = { credentials: 'same-origin', headers: {}, ...options };
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    let data = {};
    try { data = await res.json(); } catch { /* empty */ }
    if (!res.ok) {
      const err = new Error(data.error || `Permintaan gagal (${res.status})`);
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  }

  let toastTimer;
  function toast(message, isError = false) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.remove('hidden', 'error');
    if (isError) el.classList.add('error');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  /* ---------- Navigation ---------- */
  function show(view) {
    state.view = view;
    $$('.view').forEach((v) => v.classList.toggle('hidden', v.id !== `view-${view}`));
    $$('.navlink').forEach((b) => b.classList.toggle('active', b.dataset.nav === view));
    $('#hero').classList.toggle('hidden', view !== 'jobs' || !!state.user);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'dashboard') loadDashboard();
    if (view === 'cv') loadCv();
    if (view === 'profile') fillProfile();
    if (view === 'employer') loadEmployer();
  }

  function renderAuth() {
    const logged = !!state.user;
    $('#authActions').classList.toggle('hidden', logged);
    $('#userChip').classList.toggle('hidden', !logged);
    $('#userName').textContent = state.user?.name || '';
    $('#avatar').textContent = (state.user?.name || 'M').charAt(0).toUpperCase();
    const planBadge = $('#planBadge');
    if (planBadge) {
      const isPlus = state.user?.role === 'student' && state.user?.plan === 'plus';
      planBadge.classList.toggle('hidden', !isPlus);
    }
    $$('[data-nav="employer"]').forEach((b) => b.classList.toggle('hidden', state.user?.role !== 'employer'));
    $('#matchTip').classList.toggle('hidden', state.user?.role === 'student');
    renderBilling();
  }

  /* ---------- Jobs ---------- */
  function queryString() {
    const p = new URLSearchParams();
    const q = $('#q').value.trim();
    if (q) p.set('q', q);
    [['fCity', 'city'], ['fCategory', 'category'], ['fType', 'type']].forEach(([id, key]) => {
      if ($('#' + id).value) p.set(key, $('#' + id).value);
    });
    if ($('#fRemote').checked) p.set('remote', '1');
    if ($('#fPaid').checked) p.set('paid', '1');
    if ($('#fVerified').checked) p.set('verified', '1');
    p.set('sort', $('#sort').value);
    return p.toString();
  }

  function fillFilterOptions() {
    const cities = [...new Set(state.jobs.map((j) => j.city))].sort();
    const cats = [...new Set(state.jobs.map((j) => j.category))].sort();
    const fill = (sel, values, label) => {
      const el = $(sel);
      const current = el.value;
      el.innerHTML = `<option value="">${label}</option>` + values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
      el.value = current;
    };
    fill('#fCity', cities, 'Semua kota');
    fill('#fCategory', cats, 'Semua kategori');
  }

  async function loadJobs() {
    try {
      const { jobs } = await api('/api/jobs?' + queryString());
      state.jobs = jobs;
      fillFilterOptions();
      $('#jobCount').textContent = `${jobs.length} lowongan`;
      renderJobs();
    } catch (err) {
      $('#jobList').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
  }

  function jobCard(j) {
    const chips = [
      j.verified ? '<span class="chip verified">✓ Terverifikasi</span>' : '<span class="chip warn">Menunggu verifikasi</span>',
      j.remote ? '<span class="chip remote">Remote</span>' : '',
      `<span class="chip">${esc(j.city)}</span>`,
      `<span class="chip">${esc(j.category)}</span>`,
      `<span class="chip">${rupiah(j.stipend_max)}</span>`,
      `<span class="chip">${j.duration_months} bulan</span>`
    ].filter(Boolean).join('');

    return `<article class="job-card" data-job="${j.id}">
      <div>
        <h3 class="job-title">${esc(j.title)}</h3>
        <div class="job-company">${esc(j.company)} · ${esc(j.type)} · ${j.applicant_count} pendaftar</div>
        <div class="chips">${chips}</div>
        <div class="job-actions">
          <button class="btn primary sm" data-act="detail" data-id="${j.id}">Lihat detail</button>
          <button class="btn sm" data-act="apply" data-id="${j.id}" ${j.applied ? 'disabled' : ''}>${j.applied ? 'Sudah dilamar' : 'Lamar'}</button>
          <button class="icon-btn ${j.bookmarked ? 'on' : ''}" data-act="bookmark" data-id="${j.id}" title="Simpan lowongan">${j.bookmarked ? '★' : '☆'}</button>
          ${j.applied ? '<span class="applied-tag">✓ Dalam pipeline</span>' : ''}
        </div>
      </div>
      <div class="match-col">
        <div class="match-num">${state.user?.role === 'student' ? j.match : '—'}</div>
        <div class="match-label">Match score</div>
      </div>
    </article>`;
  }

  function renderJobs() {
    $('#jobList').innerHTML = state.jobs.length
      ? state.jobs.map(jobCard).join('')
      : '<div class="empty">Tidak ada lowongan yang cocok. Coba longgarkan filter.</div>';
  }

  async function openJob(id) {
    try {
      const { job } = await api('/api/jobs/' + id);
      const requirements = job.requirements.map((r) => `<li>${esc(r)}</li>`).join('');
      const reasons = job.match_reasons.map((r) => `<li>${esc(r)}</li>`).join('');
      $('#jobDetail').innerHTML = `
        <span class="chip">${esc(job.category)}</span>
        <h2 style="margin:10px 0 2px">${esc(job.title)}</h2>
        <p class="muted">${esc(job.company)} · ${esc(job.city)}${job.remote ? ' · Remote' : ''}</p>
        <div class="detail-match">
          Skor kecocokan: <b>${job.match}</b>/100
          <ul>${reasons || '<li>Lengkapi profil untuk melihat penjelasan skor.</li>'}</ul>
        </div>
        <div class="detail-section"><h4>Deskripsi</h4><p>${esc(job.description)}</p></div>
        <div class="detail-section"><h4>Persyaratan</h4><ul>${requirements || '<li>-</li>'}</ul></div>
        <div class="detail-section"><h4>Kompensasi</h4><p>${rupiah(job.stipend_min)} – ${rupiah(job.stipend_max)} · ${job.duration_months} bulan</p></div>
        <div class="row-gap" style="margin-top:20px">
          <button class="btn primary" data-act="apply" data-id="${job.id}" ${job.applied ? 'disabled' : ''}>${job.applied ? 'Sudah dilamar' : 'Lamar sekarang'}</button>
          <button class="btn outline" data-act="bookmark" data-id="${job.id}">${job.bookmarked ? '★ Tersimpan' : '☆ Simpan'}</button>
        </div>
        ${job.verified ? '' : '<p class="muted tiny" style="margin-top:14px">Lowongan ini belum terverifikasi.</p>'}
      `;
      $('#jobDrawer').classList.remove('hidden');
    } catch (err) { toast(err.message, true); }
  }

  async function loadBilling() {
    if (!state.user || state.user.role !== 'student') { state.billing = null; renderBilling(); return; }
    try {
      const { billing } = await api('/api/billing/status');
      state.billing = billing;
      renderBilling();
    } catch { /* ignore */ }
  }

  function renderBilling() {
    const el = $('#billingCard');
    if (!el) return;
    if (!state.user || state.user.role !== 'student' || !state.billing) { el.innerHTML = ''; return; }
    const b = state.billing;
    const isPlus = b.plan === 'plus';
    el.innerHTML = `
      <div class="billing-box ${isPlus ? 'plus' : ''}">
        <div class="billing-top">
          <div>
            <div class="billing-label">${isPlus ? '✨ MagangMatch Plus aktif' : 'Paket Gratis'}</div>
            <div class="muted tiny">${isPlus ? 'Lamaran tanpa batas sudah terbuka.' : `${b.used}/${b.free_limit} kuota lamaran gratis terpakai.`}</div>
          </div>
          ${isPlus ? '<span class="chip verified">PLUS</span>' : '<button class="btn primary sm" id="btnUpgrade">Upgrade Rp3.000</button>'}
        </div>
        ${!isPlus ? `<div class="usage-bar"><div style="width:${Math.min(100,(b.used/b.free_limit)*100)}%"></div></div>
        <div class="muted tiny">Sisa ${b.remaining} lamaran gratis. Setelah itu bayar <b>Rp3.000</b> sekali untuk unlock Plus.</div>` : ''}
      </div>`;
  }

  function openPaywall(data) {
    const b = data?.billing || state.billing || { used: 2, free_limit: 2, price: 3000 };
    $('#paywallMsg').textContent = data?.error || `Kuota gratis habis (${b.used}/${b.free_limit}).`;
    $('#paywallModal').classList.remove('hidden');
  }

  async function doUpgrade() {
    const btn = $('#btnPaySim');
    if (btn) { btn.disabled = true; btn.textContent = 'Memproses...'; }
    try {
      const { billing, user, message } = await api('/api/billing/upgrade', { method: 'POST', body: { product: 'plus', method: 'simulasi_qris' } });
      state.billing = billing;
      if (user) state.user = user;
      renderAuth();
      renderBilling();
      $('#paywallModal').classList.add('hidden');
      toast(message || 'Pembayaran berhasil. Plus aktif!');
      await loadJobs();
    } catch (err) {
      toast(err.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Bayar Rp3.000 (Simulasi)'; }
    }
  }

  async function applyJob(id) {
    if (!state.user) { openAuth('login'); return; }
    if (state.user.role !== 'student') { toast('Akun perusahaan tidak bisa melamar.', true); return; }
    try {
      const res = await api('/api/applications', { method: 'POST', body: { jobId: Number(id), note: 'Melamar lewat MagangMatch.' } });
      if (res.billing) { state.billing = res.billing; renderBilling(); }
      toast('Lamaran terkirim! Cek progresnya di Dashboard.');
      $('#jobDrawer').classList.add('hidden');
      await Promise.all([loadJobs(), loadDashboard(), loadBilling()]);
    } catch (err) {
      if (err.code === 'PAYWALL') { openPaywall(err.data); return; }
      toast(err.message, true);
    }
  }

  async function toggleBookmark(id) {
    if (!state.user || state.user.role !== 'student') { openAuth('login'); return; }
    try {
      await api('/api/bookmarks/' + id, { method: 'POST' });
      await loadJobs();
      if (!$('#jobDrawer').classList.contains('hidden')) openJob(id);
    } catch (err) { toast(err.message, true); }
  }

  /* ---------- Dashboard ---------- */
  async function loadDashboard() {
    if (!state.user) { openAuth('login'); return; }
    try {
      const [{ applications }, { stats }] = await Promise.all([
        api('/api/applications'), api('/api/stats')
      ]);
      state.applications = applications;
      $('#appStats').innerHTML = [
        ['Dikirim', stats.applied || 0], ['Ditinjau', stats.reviewed || 0],
        ['Interview', stats.interview || 0], ['Offer', stats.offer || 0]
      ].map(([label, n]) => `<div class="stat"><b>${n}</b><small>${label}</small></div>`).join('');

      $('#pipeline').innerHTML = applications.length ? applications.map((a) => `
        <div class="app-card">
          <div class="info">
            <b>${esc(a.title)}</b>
            <small>${esc(a.company)} · ${esc(a.city)} · dilamar ${date(a.created_at)}</small>
            ${a.note ? `<small>Catatan: ${esc(a.note)}</small>` : ''}
          </div>
          <span class="status ${a.status}">${statusLabel[a.status] || a.status}</span>
          ${a.status !== 'withdrawn' && a.status !== 'offer' ? `<button class="btn danger sm" data-act="withdraw" data-id="${a.id}">Batalkan</button>` : ''}
        </div>`).join('') : '<div class="empty">Belum ada lamaran. Mulai dari halaman Cari Magang.</div>';
    } catch (err) { toast(err.message, true); }
  }

  /* ---------- CV ---------- */
  function renderCvPreview() {
    const f = $('#cvForm');
    const v = (n) => f.elements[n].value.trim();
    $('#cvPreview').innerHTML = `<h3>${esc(v('headline') || 'Nama Kamu')}</h3>
<b>${esc(state.user?.name || '')}</b> · ${esc(state.user?.campus || '')} · ${esc(state.user?.email || '')}
─────────────────────────────
RINGKASAN
${esc(v('summary') || '-')}

PENDIDIKAN
${esc(v('education') || '-')}

PENGALAMAN
${esc(v('experience') || '-')}

PROYEK
${esc(v('projects') || '-')}

KEAHLIAN
${esc(v('skills') || '-')}`;
  }

  async function loadCv() {
    if (!state.user) { openAuth('login'); return; }
    try {
      const { cv } = await api('/api/cv');
      Object.entries(cv).forEach(([k, val]) => {
        if ($('#cvForm').elements[k] && typeof val === 'string') $('#cvForm').elements[k].value = val;
      });
      renderCvPreview();
    } catch (err) { toast(err.message, true); }
  }

  /* ---------- Profile ---------- */
  function fillProfile() {
    if (!state.user) { openAuth('login'); return; }
    const f = $('#profileForm');
    f.elements.name.value = state.user.name || '';
    f.elements.campus.value = state.user.campus || '';
    f.elements.major.value = state.user.major || '';
    f.elements.grad_year.value = state.user.grad_year || '';
    f.elements.skills.value = (state.user.skills || []).join(', ');
    f.elements.cities.value = (state.user.cities || []).join(', ');
    f.elements.remote_only.checked = !!state.user.remote_only;
    f.elements.bio.value = state.user.bio || '';
  }

  /* ---------- Employer ---------- */
  async function loadEmployer() {
    if (!state.user) { openAuth('login'); return; }
    if (state.user.role !== 'employer') {
      $('#employerApps').innerHTML = '<div class="empty">Halaman ini hanya untuk akun perusahaan.</div>';
      return;
    }
    try {
      const [{ applications }, { stats }] = await Promise.all([api('/api/applications'), api('/api/stats')]);
      $('#employerStats').innerHTML = `<b style="font-size:18px">Ringkasan</b><p class="muted">${stats.jobs} lowongan dipasang · ${stats.applications} pendaftar masuk.</p>`;
      $('#employerApps').innerHTML = applications.length ? applications.map((a) => `
        <div class="applicant">
          <div><b>${esc(a.student_name)}</b> <span class="status ${a.status}">${statusLabel[a.status]}</span></div>
          <small class="muted">${esc(a.title)} · ${esc(a.campus || '-')} · ${esc(a.major || '-')}</small>
          <small class="muted">Skill: ${esc(a.student_skills.join(', ') || '-')}</small>
          <select data-act="status" data-id="${a.id}">
            ${['applied','reviewed','interview','offer','rejected'].map((s) => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${statusLabel[s]}</option>`).join('')}
          </select>
        </div>`).join('') : '<div class="empty">Belum ada pendaftar.</div>';
    } catch (err) { toast(err.message, true); }
  }

  /* ---------- Auth modal ---------- */
  function openAuth(tab = 'login') {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    $('#loginForm').classList.toggle('hidden', tab !== 'login');
    $('#registerForm').classList.toggle('hidden', tab !== 'register');
    $('#authModal').classList.remove('hidden');
  }

  function toggleRoleFields() {
    const role = $('#registerForm').elements.role.value;
    $('#studentFields').classList.toggle('hidden', role !== 'student');
    $('#employerFields').classList.toggle('hidden', role !== 'employer');
  }

  /* ---------- Events ---------- */
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { show(nav.dataset.nav); return; }
    if (e.target.closest('#btnLogin')) return openAuth('login');
    if (e.target.closest('#btnRegister')) return openAuth('register');
    if (e.target.closest('#heroCta')) return show('jobs');
    if (e.target.closest('#heroDemo')) {
      return api('/api/auth/login', { method: 'POST', body: { email: 'mahasiswa@magangmatch.id', password: 'Mahasiswa123!' } })
        .then(({ user }) => { state.user = user; renderAuth(); $('#authModal').classList.add('hidden'); toast('Akun demo mahasiswa aktif.'); show('jobs'); loadJobs(); loadDashboard(); loadBilling(); })
        .catch((err) => toast(err.message, true));
    }
    if (e.target.closest('#btnUpgrade') || e.target.closest('#openPaywall')) return openPaywall({ error: 'Upgrade ke MagangMatch Plus untuk melamar tanpa batas.' });
    if (e.target.closest('#btnPaySim')) return doUpgrade();
    if (e.target.closest('#userMenu')) return $('#userDropdown').classList.toggle('hidden');
    if (e.target.closest('#btnLogout')) {
      return api('/api/auth/logout', { method: 'POST' }).then(() => {
        state.user = null; $('#userDropdown').classList.add('hidden'); renderAuth(); show('jobs'); loadJobs(); toast('Berhasil keluar.');
      }).catch((err) => toast(err.message, true));
    }
    if (e.target.closest('[data-close]')) {
      e.target.closest('.modal, .drawer')?.classList.add('hidden');
      return;
    }
    const fill = e.target.closest('[data-fill]');
    if (fill) {
      const demo = fill.dataset.fill === 'student'
        ? ['mahasiswa@magangmatch.id', 'Mahasiswa123!'] : ['employer1@magangmatch.id', 'Perusahaan123!'];
      $('#loginForm').elements.email.value = demo[0];
      $('#loginForm').elements.password.value = demo[1];
      return;
    }
    const tab = e.target.closest('.tab');
    if (tab) {
      $$('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      $('#loginForm').classList.toggle('hidden', tab.dataset.tab !== 'login');
      $('#registerForm').classList.toggle('hidden', tab.dataset.tab !== 'register');
      return;
    }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const id = act.dataset.id;
    if (act.dataset.act === 'detail') openJob(id);
    if (act.dataset.act === 'apply') applyJob(id);
    if (act.dataset.act === 'bookmark') toggleBookmark(id);
    if (act.dataset.act === 'withdraw') {
      api('/api/applications/' + id, { method: 'DELETE' })
        .then(() => { toast('Lamaran dibatalkan.'); loadDashboard(); loadJobs(); })
        .catch((err) => toast(err.message, true));
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'registerForm' && e.target.name === 'role') toggleRoleFields();
    if (e.target.dataset.act === 'status') {
      api(`/api/applications/${e.target.dataset.id}/status`, { method: 'PATCH', body: { status: e.target.value } })
        .then(() => { toast('Status lamaran diperbarui.'); loadEmployer(); })
        .catch((err) => toast(err.message, true));
    }
    if (e.target.matches('#fCity,#fCategory,#fType,#fRemote,#fPaid,#fVerified,#sort')) loadJobs();
  });

  let searchTimer;
  $('#q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadJobs, 250); });
  $('#cvForm').addEventListener('input', renderCvPreview);
  $('#registerForm').addEventListener('change', toggleRoleFields);

  $('#loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    api('/api/auth/login', { method: 'POST', body: { email: f.elements.email.value, password: f.elements.password.value } })
      .then(({ user }) => {
        state.user = user; renderAuth(); $('#authModal').classList.add('hidden');
        toast(`Selamat datang, ${user.name}!`); loadJobs(); show('jobs'); loadBilling();
      }).catch((err) => toast(err.message, true));
  });

  $('#registerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const body = Object.fromEntries(new FormData(f));
    api('/api/auth/register', { method: 'POST', body })
      .then(({ user }) => {
        state.user = user; renderAuth(); $('#authModal').classList.add('hidden');
        toast('Akun berhasil dibuat!'); loadJobs(); show(user.role === 'employer' ? 'employer' : 'profile'); loadBilling();
      }).catch((err) => toast(err.message, true));
  });

  $('#profileSave').addEventListener('click', () => {
    const f = $('#profileForm');
    const split = (v) => v.split(',').map((s) => s.trim()).filter(Boolean);
    api('/api/profile', { method: 'PATCH', body: {
      name: f.elements.name.value, campus: f.elements.campus.value, major: f.elements.major.value,
      grad_year: f.elements.grad_year.value, skills: split(f.elements.skills.value),
      cities: split(f.elements.cities.value), remote_only: f.elements.remote_only.checked, bio: f.elements.bio.value
    } }).then(({ user }) => { state.user = user; renderAuth(); toast('Profil disimpan. Skor kecocokan diperbarui.'); loadJobs(); })
      .catch((err) => toast(err.message, true));
  });

  $('#cvSave').addEventListener('click', () => {
    const f = $('#cvForm');
    const body = Object.fromEntries(new FormData(f));
    api('/api/cv', { method: 'PUT', body }).then(() => toast('CV tersimpan.')).catch((err) => toast(err.message, true));
  });

  $('#cvDownload').addEventListener('click', () => {
    const text = $('#cvPreview').innerText;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `CV-${(state.user?.name || 'MagangMatch').replace(/\s+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#jobForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const body = Object.fromEntries(new FormData(f));
    body.remote = f.elements.remote.checked;
    body.paid = f.elements.paid.checked;
    body.requirements = f.elements.requirements.value.split('\n').map((s) => s.trim()).filter(Boolean);
    api('/api/jobs', { method: 'POST', body })
      .then(() => { f.reset(); toast('Lowongan dikirim untuk verifikasi.'); loadEmployer(); loadJobs(); })
      .catch((err) => toast(err.message, true));
  });

  /* ---------- Init ---------- */
  (async () => {
    try {
      const { user } = await api('/api/auth/me');
      state.user = user;
      renderAuth();
    } catch { /* unauthenticated */ }
    await loadJobs();
    if (state.user) { await loadDashboard(); await loadBilling(); }
  })();
})();
