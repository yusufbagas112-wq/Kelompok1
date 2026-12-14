(() => {
  const STORAGE_KEY = "materiloop_state_v1";
  const STOPWORDS = new Set([
    "apa", "apakah", "itu", "ini", "yang", "dan", "atau", "di", "ke", "dari",
    "untuk", "pada", "dalam", "dengan", "adalah", "merupakan", "jelaskan",
    "bagaimana", "mengapa", "kapan", "siapa", "mana", "sebutkan", "menurut",
    "dosen", "kuliah", "materi", "tolong", "coba", "saya", "aku", "kamu",
    "bisa", "dapat", "akan", "sudah", "belum", "tidak", "bukan", "jika",
    "apabila", "karena", "sebab", "tentang", "mengenai", "sebagai", "oleh",
    "the", "is", "are", "was", "were", "what", "how", "why", "when", "in", "on", "of", "to", "and", "or"
  ]);

  let state = loadState();
  let activeMaterialId = null;
  let highlightedLoc = null;
  let fcFilter = "all";
  let fcIndex = 0;
  let quizAnswers = {};
  let chatHistory = {}; // courseId -> messages[]

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.courses) && parsed.courses.length > 0) {
          return parsed;
        }
      }
    } catch (_) {}
    return deepClone(window.MATERILOOP_SEED);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function getActiveCourse() {
    return state.courses.find(c => c.id === state.activeCourseId) || state.courses[0];
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // --- Tokenizer & Closed-Loop Retrieval Engine ---
  function tokenize(text) {
    return String(text)
      .toLowerCase()
      .replace(/[^a-z0-9\u00c0-\u024f\s-]/g, " ")
      .split(/\s+/)
      .filter(w => w.length >= 2 && !STOPWORDS.has(w));
  }

  function retrieveCourseChunks(course, query) {
    const qTokens = tokenize(query);
    if (qTokens.length === 0) return [];

    const qLower = query.toLowerCase();
    const results = [];

    course.materials.forEach(mat => {
      mat.chunks.forEach(chunk => {
        const cText = chunk.text.toLowerCase();
        const cTokens = new Set(tokenize(chunk.text));
        let score = 0;
        const matchedTerms = [];

        qTokens.forEach(qt => {
          if (cTokens.has(qt)) {
            score += qt.length >= 5 ? 2.2 : 1.6;
            matchedTerms.push(qt);
          } else if (cText.includes(qt) && qt.length >= 3) {
            score += 1.1;
            matchedTerms.push(qt);
          }
        });

        // Boost for numbers/acronyms (e.g. 3NF, 1320, ACID, PDB)
        const specialMatches = qLower.match(/[a-z]*\d+[a-z]*|\b[a-z]{2,5}\b/g) || [];
        specialMatches.forEach(sm => {
          if (!STOPWORDS.has(sm) && cText.includes(sm)) score += 0.8;
        });

        const coverage = matchedTerms.length / qTokens.length;
        const finalScore = score * (0.55 + coverage);

        if (matchedTerms.length > 0 && finalScore >= 1.4) {
          results.push({
            matId: mat.id,
            matTitle: mat.title,
            matType: mat.type,
            loc: chunk.loc,
            text: chunk.text,
            score: finalScore,
            coverage
          });
        }
      });
    });

    return results.sort((a, b) => b.score - a.score);
  }

  // --- Render Sidebar & Header ---
  function renderCourses() {
    const course = getActiveCourse();
    state.activeCourseId = course.id;

    const listEl = document.getElementById("courseList");
    listEl.innerHTML = state.courses.map(c => `
      <button class="course-item ${c.id === course.id ? "active" : ""}" data-course="${escapeHtml(c.id)}" type="button">
        <strong>${escapeHtml(c.code)} &mdash; ${escapeHtml(c.name)}</strong>
        <small>${c.materials.length} materi &bull; ${c.flashcards.length} kartu</small>
      </button>
    `).join("");

    listEl.querySelectorAll(".course-item").forEach(btn => {
      btn.addEventListener("click", () => {
        state.activeCourseId = btn.dataset.course;
        activeMaterialId = null;
        highlightedLoc = null;
        fcIndex = 0;
        quizAnswers = {};
        saveState();
        renderAll();
      });
    });

    document.getElementById("activeCourseCode").textContent = course.code;
    document.getElementById("activeCourseName").textContent = course.name;
    document.getElementById("activeCourseMeta").textContent =
      `Dosen: ${course.lecturer} • ${course.materials.length} sumber materi terindeks`;
  }

  function renderMaterials() {
    const course = getActiveCourse();
    if (!activeMaterialId || !course.materials.some(m => m.id === activeMaterialId)) {
      activeMaterialId = course.materials[0] ? course.materials[0].id : null;
    }

    const listEl = document.getElementById("materialList");
    if (course.materials.length === 0) {
      listEl.innerHTML = `<p class="empty-note">Belum ada materi. Klik "+ Upload" untuk menambah slide atau catatan.</p>`;
    } else {
      listEl.innerHTML = course.materials.map(m => `
        <button class="material-item ${m.id === activeMaterialId ? "active" : ""}" data-mat="${escapeHtml(m.id)}" type="button">
          <strong>${escapeHtml(m.title)}</strong>
          <small>${escapeHtml(m.type)} &bull; ${m.chunks.length} bagian</small>
        </button>
      `).join("");

      listEl.querySelectorAll(".material-item").forEach(btn => {
        btn.addEventListener("click", () => {
          activeMaterialId = btn.dataset.mat;
          highlightedLoc = null;
          renderMaterials();
          renderSourceViewer();
        });
      });
    }
    renderSourceViewer();
  }

  function renderSourceViewer() {
    const course = getActiveCourse();
    const mat = course.materials.find(m => m.id === activeMaterialId);
    const titleEl = document.getElementById("viewerTitle");
    const metaEl = document.getElementById("viewerMeta");
    const bodyEl = document.getElementById("sourceBody");

    if (!mat) {
      titleEl.textContent = "Belum ada sumber dipilih";
      metaEl.textContent = "-";
      bodyEl.innerHTML = `<p class="empty-note">Tambahkan materi kuliah terlebih dahulu.</p>`;
      return;
    }

    titleEl.textContent = mat.title;
    metaEl.textContent = `${mat.type} (${mat.chunks.length})`;
    bodyEl.innerHTML = mat.chunks.map(ch => `
      <div class="chunk-card ${highlightedLoc === ch.loc ? "highlighted" : ""}" data-loc="${escapeHtml(ch.loc)}">
        <div class="chunk-loc">${escapeHtml(ch.loc)}</div>
        <div>${escapeHtml(ch.text)}</div>
      </div>
    `).join("");

    if (highlightedLoc) {
      const target = bodyEl.querySelector(`[data-loc="${CSS.escape(highlightedLoc)}"]`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function renderReadiness() {
    const course = getActiveCourse();
    const totalFc = course.flashcards.length;
    const masteredFc = course.flashcards.filter(f => f.status === "mastered").length;
    const totalQuiz = course.quiz.length;
    const correctQuiz = Object.entries(quizAnswers).filter(([idx, ans]) => {
      const q = course.quiz[Number(idx)];
      return q && ans === q.correct;
    }).length;

    const fcRatio = totalFc > 0 ? masteredFc / totalFc : 0;
    const qRatio = totalQuiz > 0 ? correctQuiz / totalQuiz : 0;
    const pct = Math.round((fcRatio * 0.55 + qRatio * 0.45) * 100);

    document.getElementById("readinessPct").textContent = `${pct}%`;
    document.getElementById("readinessFill").style.width = `${pct}%`;
    document.getElementById("readinessStats").textContent =
      `${masteredFc}/${totalFc} kartu dikuasai • ${Object.keys(quizAnswers).length}/${totalQuiz} soal kuis dijawab`;
  }

  // --- Q&A Chat ---
  function renderChat() {
    const course = getActiveCourse();
    if (!chatHistory[course.id]) {
      chatHistory[course.id] = [
        {
          role: "bot",
          blocked: false,
          text: `Halo! Saya asisten terkunci untuk mata kuliah ${course.code} (${course.name}). Tanya apa saja dari ${course.materials.length} materi dosen di samping—saya hanya akan menjawab berdasarkan sumber terindeks dan menyertakan rujukan slide/audio aslinya.`,
          citations: []
        }
      ];
    }

    const feed = document.getElementById("chatFeed");
    feed.innerHTML = chatHistory[course.id].map(msg => {
      if (msg.role === "user") {
        return `<div class="msg msg-user"><div class="msg-label">Pertanyaan Mahasiswa</div><div>${escapeHtml(msg.text)}</div></div>`;
      }
      const cites = (msg.citations || []).map(c => `
        <button class="cite-pill" data-mat="${escapeHtml(c.matId)}" data-loc="${escapeHtml(c.loc)}" type="button">
          ${escapeHtml(c.loc)} &bull; ${escapeHtml(c.matType)}
        </button>
      `).join("");

      return `
        <div class="msg msg-bot ${msg.blocked ? "msg-blocked" : ""}">
          <div class="msg-label">${msg.blocked ? "Diblokir — Di Luar Materi Dosen" : "Jawaban Terverifikasi Materi"}</div>
          <div>${escapeHtml(msg.text)}</div>
          ${cites ? `<div class="citations-row">${cites}</div>` : ""}
        </div>
      `;
    }).join("");

    feed.querySelectorAll(".cite-pill").forEach(pill => {
      pill.addEventListener("click", () => {
        activeMaterialId = pill.dataset.mat;
        highlightedLoc = pill.dataset.loc;
        renderMaterials();
      });
    });

    feed.scrollTop = feed.scrollHeight;

    // Quick prompts
    const qp = document.getElementById("quickPrompts");
    const prompts = course.quickPrompts && course.quickPrompts.length > 0
      ? course.quickPrompts
      : [{ text: "Ringkas konsep inti dari materi ini", trap: false }];

    qp.innerHTML = prompts.map(p => `
      <button class="prompt-chip ${p.trap ? "trap" : ""}" data-q="${escapeHtml(p.text)}" type="button">
        ${p.trap ? "Uji Anti-Halusinasi: " : ""}${escapeHtml(p.text)}
      </button>
    `).join("");

    qp.querySelectorAll(".prompt-chip").forEach(btn => {
      btn.addEventListener("click", () => handleQuestion(btn.dataset.q));
    });
  }

  function handleQuestion(questionText) {
    const course = getActiveCourse();
    const q = questionText.trim();
    if (!q) return;

    const strict = document.getElementById("strictModeCheck").checked;
    chatHistory[course.id].push({ role: "user", text: q });

    const hits = retrieveCourseChunks(course, q);
    const minScore = strict ? 2.1 : 1.4;
    const validHits = hits.filter(h => h.score >= minScore).slice(0, 2);

    if (validHits.length === 0) {
      chatHistory[course.id].push({
        role: "bot",
        blocked: true,
        text: `Topik "${q}" tidak ditemukan di dalam slide, transkrip audio, maupun catatan mata kuliah ${course.code} (${course.name}). Mode Anti-Halusinasi aktif: saya menolak menebak di luar bahan ajar dosen. Silakan unggah materi terkait atau ajukan pertanyaan sesuai silabus mata kuliah ini.`,
        citations: []
      });
    } else {
      const answerLines = validHits.map(h => `Berdasarkan ${h.loc} (${h.matTitle}): ${h.text}`);
      chatHistory[course.id].push({
        role: "bot",
        blocked: false,
        text: answerLines.join("\n\n"),
        citations: validHits.map(h => ({ matId: h.matId, matType: h.matType, loc: h.loc }))
      });

      // Automatically highlight top citation in Source Viewer
      activeMaterialId = validHits[0].matId;
      highlightedLoc = validHits[0].loc;
      renderMaterials();
    }

    renderChat();
  }

  // --- Flashcards ---
  function renderFlashcards() {
    const course = getActiveCourse();
    const stage = document.getElementById("fcStage");
    let cards = course.flashcards;

    if (fcFilter === "review") cards = cards.filter(c => c.status !== "mastered");
    if (fcFilter === "mastered") cards = cards.filter(c => c.status === "mastered");

    if (cards.length === 0) {
      stage.innerHTML = `<p class="empty-note">Tidak ada kartu pada filter ini. Klik "+ Ekstrak dari Materi" atau ganti filter.</p>`;
      return;
    }
    if (fcIndex >= cards.length) fcIndex = 0;
    const card = cards[fcIndex];

    stage.innerHTML = `
      <div style="font-size:0.8rem;color:var(--text-muted);">
        Kartu ${fcIndex + 1} dari ${cards.length} &bull; Klik kartu untuk membalik
      </div>
      <div class="flashcard" id="activeFlashcard">
        <div class="flashcard-inner">
          <div class="fc-face fc-front">
            <span class="fc-tag">PERTANYAAN &bull; ${escapeHtml(card.citeLoc)}</span>
            <div class="fc-question">${escapeHtml(card.q)}</div>
            <span class="fc-tag" style="color:var(--text-dim);">Status: ${card.status === "mastered" ? "Sudah Kuasai" : "Perlu Diulang"}</span>
          </div>
          <div class="fc-face fc-back">
            <span class="fc-tag" style="color:var(--emerald);">JAWABAN TERKUNCI MATERI</span>
            <div class="fc-answer">${escapeHtml(card.a)}</div>
            <button class="cite-pill" id="fcCiteBtn" type="button">Lihat Sumber: ${escapeHtml(card.citeLoc)}</button>
          </div>
        </div>
      </div>
      <div class="fc-actions">
        <button class="btn-rate hard" data-rate="review" type="button">Ulangi (Belum Hafal)</button>
        <button class="btn-rate mid" data-rate="review" type="button">Ragu (Cek Lagi)</button>
        <button class="btn-rate easy" data-rate="mastered" type="button">Kuasai (Hafal!)</button>
      </div>
    `;

    const fcEl = document.getElementById("activeFlashcard");
    fcEl.addEventListener("click", (e) => {
      if (e.target.id === "fcCiteBtn") return;
      fcEl.classList.toggle("flipped");
    });

    const citeBtn = document.getElementById("fcCiteBtn");
    if (citeBtn) {
      citeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        activeMaterialId = card.citeMatId;
        highlightedLoc = card.citeLoc;
        renderMaterials();
      });
    }

    stage.querySelectorAll(".btn-rate").forEach(btn => {
      btn.addEventListener("click", () => {
        card.status = btn.dataset.rate;
        fcIndex = (fcIndex + 1) % cards.length;
        saveState();
        renderFlashcards();
        renderReadiness();
      });
    });
  }

  function autoExtractFlashcards() {
    const course = getActiveCourse();
    let added = 0;

    course.materials.forEach(mat => {
      mat.chunks.forEach(ch => {
        const alreadyExists = course.flashcards.some(f => f.citeMatId === mat.id && f.citeLoc === ch.loc);
        if (alreadyExists) return;

        // Extract concise concept question from sentence
        const firstSentence = ch.text.split(/(?<=[.!?])\s+/)[0] || ch.text;
        const match = firstSentence.match(/^([^:]{3,55}?)\s+(adalah|merupakan|berarti|mengukur|tercapai apabila|terjadi ketika)\s+(.+)$/i);
        let qText;
        if (match) {
          qText = `Jelaskan konsep "${match[1].trim()}" sesuai ${ch.loc}!`;
        } else {
          qText = `Apa poin penting pada ${ch.loc} (${mat.title})?`;
        }

        course.flashcards.push({
          id: `fc-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          q: qText,
          a: ch.text,
          citeMatId: mat.id,
          citeLoc: ch.loc,
          status: "review"
        });
        added++;
      });
    });

    if (added > 0) {
      saveState();
      renderCourses();
      renderFlashcards();
      renderReadiness();
      showToast(`Berhasil mengekstrak ${added} flashcard baru dari materi dosen.`);
    } else {
      showToast("Semua bagian materi sudah memiliki flashcard.");
    }
  }

  // --- Quiz ---
  function renderQuiz() {
    const course = getActiveCourse();
    const container = document.getElementById("quizContainer");
    document.getElementById("quizMeta").textContent =
      `${course.quiz.length} soal simulasi ujian untuk ${course.code} • ${course.name}`;

    if (course.quiz.length === 0) {
      container.innerHTML = `<p class="empty-note">Belum ada soal kuis. Klik "+ Buat Soal Baru" untuk menyusun dari materi.</p>`;
      return;
    }

    container.innerHTML = course.quiz.map((q, idx) => {
      const chosen = quizAnswers[idx];
      const answered = chosen !== undefined;
      return `
        <div class="quiz-q">
          <h4>${idx + 1}. ${escapeHtml(q.q)}</h4>
          <div class="quiz-opts">
            ${q.options.map((opt, oIdx) => {
              let cls = "quiz-opt";
              if (answered) {
                if (oIdx === q.correct) cls += " correct";
                else if (oIdx === chosen) cls += " wrong";
              }
              return `<button class="${cls}" data-qidx="${idx}" data-oidx="${oIdx}" ${answered ? "disabled" : ""} type="button">${escapeHtml(opt)}</button>`;
            }).join("")}
          </div>
          ${answered ? `
            <div class="quiz-explain">
              <strong>${chosen === q.correct ? "Benar!" : "Kurang tepat."}</strong> ${escapeHtml(q.explain)}
              <div style="margin-top:8px;">
                <button class="cite-pill quiz-cite" data-mat="${escapeHtml(q.citeMatId)}" data-loc="${escapeHtml(q.citeLoc)}" type="button">
                  Verifikasi di ${escapeHtml(q.citeLoc)}
                </button>
              </div>
            </div>
          ` : ""}
        </div>
      `;
    }).join("");

    container.querySelectorAll(".quiz-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        quizAnswers[Number(btn.dataset.qidx)] = Number(btn.dataset.oidx);
        renderQuiz();
        renderReadiness();
      });
    });

    container.querySelectorAll(".quiz-cite").forEach(btn => {
      btn.addEventListener("click", () => {
        activeMaterialId = btn.dataset.mat;
        highlightedLoc = btn.dataset.loc;
        renderMaterials();
      });
    });
  }

  function generateQuizFromMaterials() {
    const course = getActiveCourse();
    const allChunks = [];
    course.materials.forEach(m => m.chunks.forEach(c => allChunks.push({ matId: m.id, matTitle: m.title, ...c })));

    if (allChunks.length < 2) {
      showToast("Minimal butuh 2 bagian materi untuk membuat soal pilihan ganda.");
      return;
    }

    let created = 0;
    allChunks.forEach((ch, idx) => {
      const exists = course.quiz.some(q => q.citeMatId === ch.matId && q.citeLoc === ch.loc);
      if (exists) return;

      const others = allChunks.filter((_, i) => i !== idx).slice(0, 3);
      while (others.length < 3) others.push(allChunks[(idx + others.length + 1) % allChunks.length]);

      const shorten = txt => (txt.length > 110 ? `${txt.slice(0, 107)}...` : txt);
      const options = [shorten(ch.text), ...others.map(o => shorten(o.text))];

      // Deterministic rotate correct index so answer isn't always option A
      const shift = (idx + 1) % 4;
      const rotated = options.map((_, i) => options[(i - shift + 4) % 4]);

      course.quiz.push({
        q: `Manakah pernyataan yang paling akurat sesuai ${ch.loc} (${ch.matTitle})?`,
        options: rotated,
        correct: shift,
        citeMatId: ch.matId,
        citeLoc: ch.loc,
        explain: `Pernyataan yang benar bersumber langsung dari ${ch.loc}: "${ch.text}"`
      });
      created++;
    });

    if (created > 0) {
      saveState();
      renderQuiz();
      renderReadiness();
      showToast(`Ditambahkan ${created} soal latihan baru dari materi.`);
    } else {
      showToast("Semua bagian materi sudah dibuatkan soal latihan.");
    }
  }

  // --- Material Parser & Upload ---
  function parseMaterialIntoChunks(rawText, type) {
    const blocks = rawText
      .split(/\n\s*\n+/)
      .map(b => b.trim())
      .filter(Boolean);

    return blocks.map((block, i) => {
      const slideMatch = block.match(/^(Slide\s*#?\d+|Bab\s*\d+|Hal\.?\s*\d+|Catatan[^:\n]*|\[?\d{1,2}:\d{2}\]?)\s*[:\-–]?\s*([\s\S]*)$/i);
      if (slideMatch) {
        const cleanLoc = slideMatch[1].replace(/[\[\]]/g, "");
        const body = slideMatch[2].trim() || block;
        return { loc: type === "Transkrip Audio" && /^\d{1,2}:\d{2}$/.test(cleanLoc) ? `Audio ${cleanLoc}` : cleanLoc, text: body };
      }
      const prefix = type === "Transkrip Audio" ? `Audio Bagian ${i + 1}` : type === "Catatan Kelas" ? `Catatan #${i + 1}` : `Slide #${i + 1}`;
      return { loc: prefix, text: block };
    });
  }

  // --- Modals, Navigation & Events ---
  function switchView(viewName) {
    const isWorkspace = viewName === "workspace";
    document.getElementById("viewWorkspace").classList.toggle("hidden", !isWorkspace);
    document.getElementById("viewPricing").classList.toggle("hidden", isWorkspace);
    document.querySelectorAll(".view-btn").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
  }

  function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
  function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.getElementById("btnBackToApp").addEventListener("click", () => switchView("workspace"));

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  // Chat submit
  document.getElementById("chatForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = document.getElementById("chatInput");
    handleQuestion(input.value);
    input.value = "";
  });

  document.getElementById("btnClearChat").addEventListener("click", () => {
    const course = getActiveCourse();
    delete chatHistory[course.id];
    renderChat();
  });

  // Flashcard filters & buttons
  document.querySelectorAll("[data-fcfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-fcfilter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      fcFilter = btn.dataset.fcfilter;
      fcIndex = 0;
      renderFlashcards();
    });
  });
  document.getElementById("btnAutoFlashcards").addEventListener("click", autoExtractFlashcards);

  // Quiz buttons
  document.getElementById("btnGenerateQuiz").addEventListener("click", generateQuizFromMaterials);
  document.getElementById("btnRestartQuiz").addEventListener("click", () => {
    quizAnswers = {};
    renderQuiz();
    renderReadiness();
  });

  // Add Course
  document.getElementById("btnAddCourse").addEventListener("click", () => openModal("modalCourse"));
  document.getElementById("formCourse").addEventListener("submit", e => {
    e.preventDefault();
    const code = document.getElementById("inCourseCode").value.trim().toUpperCase();
    const name = document.getElementById("inCourseName").value.trim();
    const lecturer = document.getElementById("inCourseLecturer").value.trim();
    if (!code || !name) return;

    const newCourse = {
      id: `course-${Date.now()}`,
      code,
      name,
      lecturer: lecturer || "Dosen Pengampu",
      quickPrompts: [],
      materials: [],
      flashcards: [],
      quiz: []
    };
    state.courses.push(newCourse);
    state.activeCourseId = newCourse.id;
    activeMaterialId = null;
    highlightedLoc = null;
    quizAnswers = {};
    saveState();
    e.target.reset();
    closeModal("modalCourse");
    renderAll();
    showToast(`Mata kuliah ${code} ditambahkan.`);
  });

  // Add Material & File input
  document.getElementById("btnAddMaterial").addEventListener("click", () => openModal("modalMaterial"));
  document.getElementById("inMatFile").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!document.getElementById("inMatTitle").value.trim()) {
      document.getElementById("inMatTitle").value = file.name.replace(/\.[^.]+$/, "");
    }
    const reader = new FileReader();
    reader.onload = ev => {
      document.getElementById("inMatContent").value = String(ev.target.result || "");
      showToast(`File "${file.name}" dimuat. Klik "Indeks ke MateriLoop".`);
    };
    reader.readAsText(file);
  });

  document.getElementById("formMaterial").addEventListener("submit", e => {
    e.preventDefault();
    const course = getActiveCourse();
    const title = document.getElementById("inMatTitle").value.trim();
    const type = document.getElementById("inMatType").value;
    const raw = document.getElementById("inMatContent").value.trim();
    if (!title || !raw) return;

    const chunks = parseMaterialIntoChunks(raw, type);
    const mat = {
      id: `mat-${Date.now()}`,
      title,
      type,
      chunks
    };
    course.materials.push(mat);
    activeMaterialId = mat.id;
    highlightedLoc = null;
    saveState();
    e.target.reset();
    closeModal("modalMaterial");
    renderAll();
    showToast(`Materi "${title}" (${chunks.length} bagian) berhasil diindeks!`);
  });

  // Share Deck
  document.getElementById("btnShareDeck").addEventListener("click", () => {
    const course = getActiveCourse();
    const lines = [
      `*Study Deck MateriLoop — ${course.code} ${course.name}*`,
      `Dosen: ${course.lecturer}`,
      `Sumber terindeks: ${course.materials.map(m => m.title).join(", ") || "-"}`,
      "",
      `*Ringkasan Flashcard (${course.flashcards.length} kartu):*`,
      ...course.flashcards.map((f, i) => `${i + 1}. Q: ${f.q}\n   A: ${f.a} [${f.citeLoc}]`)
    ];
    document.getElementById("sharePreview").value = lines.join("\n");
    openModal("modalShare");
  });

  document.getElementById("btnCopyDeck").addEventListener("click", async () => {
    const text = document.getElementById("sharePreview").value;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Study Deck disalin! Siap ditempel ke WhatsApp.");
    } catch {
      document.getElementById("sharePreview").select();
      document.execCommand("copy");
      showToast("Study Deck disalin.");
    }
  });

  document.getElementById("btnDownloadDeck").addEventListener("click", () => {
    const course = getActiveCourse();
    const blob = new Blob([JSON.stringify(course, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${course.code.toLowerCase()}-materiloop-deck.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Theme & Reset Demo
  document.getElementById("btnTheme").addEventListener("click", () => {
    document.body.classList.toggle("light");
    document.getElementById("btnTheme").textContent =
      document.body.classList.contains("light") ? "Mode Gelap" : "Mode Terang";
  });

  document.getElementById("btnResetDemo").addEventListener("click", () => {
    state = deepClone(window.MATERILOOP_SEED);
    activeMaterialId = null;
    highlightedLoc = null;
    chatHistory = {};
    quizAnswers = {};
    fcIndex = 0;
    saveState();
    renderAll();
    showToast("Data demo dikembalikan ke kondisi awal.");
  });

  function renderAll() {
    renderCourses();
    renderMaterials();
    renderChat();
    renderFlashcards();
    renderQuiz();
    renderReadiness();
  }

  window.MateriLoopApp = { switchView };
  renderAll();
})();
