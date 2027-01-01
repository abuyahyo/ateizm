(function () {
  'use strict';

  const STORAGE_KEY_LOCAL_DATA = 'ateizm_local_chapters_v1';
  const STORAGE_KEY_PREFS = 'ateizm_prefs_v1';
  const STORAGE_KEY_AUTH = 'ateizm_auth_v1';
  const WORKER_URL = 'https://ateizm-proxy.abu-yahyo-ismoil.workers.dev';

  const state = {
    chapters: [],
    bookTitle: 'Ҳақиқатни излаб',
    currentId: null,
    activeTag: null,
    searchQuery: '',
    script: 'cyr', // 'cyr' | 'lat'
    theme: 'sepia',
    fontSize: 18,
    editorMode: false,
    auth: {
      workerUrl: WORKER_URL,
      adminCode: '',
      demo: false
    }
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function t(str) {
    if (!str) return '';
    return state.script === 'lat' ? window.uzCyrToLat(str) : str;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function autoResize(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
  function autoResizeAll() {
    document.querySelectorAll('#editor-view textarea.auto-grow').forEach(autoResize);
  }

  function loadPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(STORAGE_KEY_PREFS) || '{}');
      if (p.theme) state.theme = p.theme;
      if (p.fontSize) state.fontSize = Math.min(26, Math.max(14, p.fontSize));
      if (p.script) state.script = p.script;
      if (p.lastChapterId) state.currentId = p.lastChapterId;
    } catch (_) {}

    try {
      const a = JSON.parse(sessionStorage.getItem(STORAGE_KEY_AUTH) || '{}');
      state.auth.workerUrl = WORKER_URL;
      if (a.adminCode) state.auth.adminCode = a.adminCode;
      if (a.demo) state.auth.demo = true;
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify({
        theme: state.theme,
        fontSize: state.fontSize,
        script: state.script,
        lastChapterId: state.currentId
      }));
    } catch (_) {}
  }

  function applyAppearance() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const themeColorMap = { sepia: '#f4efe6', light: '#ffffff', dark: '#151716' };
    $('meta-theme-color').setAttribute('content', themeColorMap[state.theme] || '#f4efe6');
    document.documentElement.style.setProperty('--reader-font-size', state.fontSize + 'px');
    $('font-size-val').textContent = state.fontSize + 'px';
    $('script-label').textContent = state.script === 'cyr' ? 'Lotin' : 'Кирилл';

    // Static UI labels
    $('brand-title').textContent = t(state.bookTitle);
    $('drawer-title').textContent = t('Мундарижа');
    $('search-input').placeholder = t('Қидириш...');
    $('short-answer-label').textContent = t('Қисқа жавоб');
    $('sources-heading').textContent = t('Изоҳлар ва манбалар');
    $('nav-prev-hint').textContent = t('← Олдинги');
    $('nav-next-hint').textContent = t('Кейинги →');
    $('lbl-theme').textContent = t('Ранг');
    $('lbl-font').textContent = t('Шрифт');
  }

  function visibleChapters() {
    if (state.editorMode) return state.chapters;
    return state.chapters.filter((c) => c.status !== 'draft');
  }

  function collectAllTags() {
    const set = new Set();
    visibleChapters().forEach((c) => (c.tags || []).forEach((tag) => set.add(tag)));
    return Array.from(set);
  }

  function renderTags() {
    const strip = $('tag-strip');
    const tags = collectAllTags();
    if (!tags.length) {
      strip.innerHTML = '';
      return;
    }
    const allLabel = t('Барчаси');
    let html = `<button type="button" class="tag-chip${state.activeTag === null ? ' active' : ''}" data-tag="">${escapeHtml(allLabel)}</button>`;
    tags.forEach((tag) => {
      const active = state.activeTag === tag ? ' active' : '';
      html += `<button type="button" class="tag-chip${active}" data-tag="${escapeHtml(tag)}">#${escapeHtml(t(tag))}</button>`;
    });
    strip.innerHTML = html;

    strip.querySelectorAll('.tag-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-tag');
        state.activeTag = val || null;
        renderTags();
        renderTOC();
      });
    });
  }

  function renderTOC() {
    const list = $('toc-list');
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = visibleChapters().filter((ch) => {
      if (state.activeTag && !(ch.tags || []).includes(state.activeTag)) return false;
      if (!q) return true;
      const hay = [
        ch.title,
        window.uzCyrToLat(ch.title || ''),
        ch.section || '',
        ch.shortAnswer || '',
        ch.body || '',
        (ch.tags || []).join(' ')
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      list.innerHTML = `<div style="padding:16px;color:var(--text-muted);font-size:14px;">${escapeHtml(t('Ҳеч нарса топилмади'))}</div>`;
      return;
    }

    list.innerHTML = filtered.map((ch) => {
      const realIdx = visibleChapters().findIndex((c) => c.id === ch.id);
      const isActive = ch.id === state.currentId ? ' active' : '';
      const draftBadge = ch.status === 'draft'
        ? `<span class="toc-badge">${escapeHtml(t('Қоралама'))}</span>`
        : '';
      return `
        <button type="button" class="toc-item${isActive}" data-id="${escapeHtml(ch.id)}">
          <span class="toc-num">${realIdx + 1}</span>
          <span class="toc-info">
            <span class="toc-title">${escapeHtml(t(ch.title))}</span>
            ${draftBadge}
          </span>
        </button>`;
    }).join('');

    list.querySelectorAll('.toc-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectChapter(btn.getAttribute('data-id'));
        closeDrawer();
      });
    });
  }

  function renderBodyHtml(rawText, sources) {
    if (!rawText) return '';
    const blocks = rawText.replace(/\r\n/g, '\n').split(/\n{2,}/);

    const inlineFormat = (line) => {
      let s = escapeHtml(t(line));
      // Replace [1], [2], etc. with interactive footnote buttons
      s = s.replace(/\[(\d+)\]/g, (match, num) => {
        const hasSource = (sources || []).some((src) => String(src.num) === String(num));
        if (!hasSource) return match;
        return `<button type="button" class="fn-ref" data-fn="${num}" aria-label="Изоҳ ${num}">${num}</button>`;
      });
      return s;
    };

    return blocks.map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';

      if (trimmed.startsWith('## ')) {
        return `<h2>${inlineFormat(trimmed.slice(3))}</h2>`;
      }
      if (trimmed.startsWith('### ')) {
        return `<h3>${inlineFormat(trimmed.slice(4))}</h3>`;
      }
      if (trimmed.startsWith('> ')) {
        const lines = trimmed.split('\n').map((l) => l.replace(/^>\s?/, '')).join(' ');
        return `<blockquote>${inlineFormat(lines)}</blockquote>`;
      }

      const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.every((l) => l.startsWith('- ') || l.startsWith('• '))) {
        return '<ul>' + lines.map((l) => `<li>${inlineFormat(l.replace(/^[-•]\s+/, ''))}</li>`).join('') + '</ul>';
      }
      if (lines.every((l) => /^\d+\.\s+/.test(l))) {
        return '<ol>' + lines.map((l) => `<li>${inlineFormat(l.replace(/^\d+\.\s+/, ''))}</li>`).join('') + '</ol>';
      }

      // Single newline inside paragraph -> <br>
      return '<p>' + lines.map((l) => inlineFormat(l)).join('<br>') + '</p>';
    }).join('\n');
  }

  function linkifyText(str) {
    return escapeHtml(str).replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
  }

  function renderReader() {
    const list = visibleChapters();
    if (!list.length) {
      $('chapter-title').textContent = t('Ҳозирча боблар йўқ');
      $('chapter-body').innerHTML = '';
      $('sources-section').hidden = true;
      $('short-answer').hidden = true;
      return;
    }

    let idx = list.findIndex((c) => c.id === state.currentId);
    if (idx === -1) {
      idx = 0;
      state.currentId = list[0].id;
    }
    const ch = list[idx];

    // Meta pills
    const meta = [];
    if (ch.section) meta.push(`<span class="meta-pill">${escapeHtml(t(ch.section))}</span>`);
    if (ch.status === 'draft') meta.push(`<span class="meta-pill meta-draft">${escapeHtml(t('Қоралама'))}</span>`);
    (ch.tags || []).forEach((tag) => {
      meta.push(`<span class="meta-pill">#${escapeHtml(t(tag))}</span>`);
    });
    $('chapter-meta').innerHTML = meta.join('');

    $('chapter-title').textContent = t(ch.title);

    if (ch.shortAnswer && ch.shortAnswer.trim()) {
      $('short-answer').hidden = false;
      $('short-answer-text').textContent = t(ch.shortAnswer);
    } else {
      $('short-answer').hidden = true;
    }

    $('chapter-body').innerHTML = renderBodyHtml(ch.body || '', ch.sources || []);
    $('chapter-body').querySelectorAll('.fn-ref').forEach((btn) => {
      btn.addEventListener('click', () => openFootnote(ch, btn.getAttribute('data-fn')));
    });

    // Sources section
    if (ch.sources && ch.sources.length) {
      $('sources-section').hidden = false;
      $('sources-list').innerHTML = ch.sources.map((src) => {
        const text = t(src.text || '');
        const urlHtml = src.url
          ? `<br><a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.url)}</a>`
          : '';
        return `<li value="${escapeHtml(src.num)}">${linkifyText(text)}${urlHtml}</li>`;
      }).join('');
    } else {
      $('sources-section').hidden = true;
    }

    // Prev / Next nav
    const prev = list[idx - 1];
    const next = list[idx + 1];
    if (prev) {
      $('btn-prev').hidden = false;
      $('nav-prev-title').textContent = t(prev.title);
      $('btn-prev').onclick = () => selectChapter(prev.id);
    } else {
      $('btn-prev').hidden = true;
    }
    if (next) {
      $('btn-next').hidden = false;
      $('nav-next-title').textContent = t(next.title);
      $('btn-next').onclick = () => selectChapter(next.id);
    } else {
      $('btn-next').hidden = true;
    }

    document.title = `${t(ch.title)} — ${t(state.bookTitle)}`;
    savePrefs();
  }

  function openFootnote(chapter, num) {
    const src = (chapter.sources || []).find((s) => String(s.num) === String(num));
    if (!src) return;
    $('fn-modal-title').textContent = `${t('Изоҳ')} [${num}]`;
    const text = linkifyText(t(src.text || ''));
    const urlHtml = src.url
      ? `<p><a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.url)}</a></p>`
      : '';
    $('fn-modal-body').innerHTML = `<p>${text}</p>${urlHtml}`;
    $('footnote-backdrop').hidden = false;
    $('footnote-sheet').hidden = false;
  }

  function closeFootnote() {
    $('footnote-backdrop').hidden = true;
    $('footnote-sheet').hidden = true;
  }

  function selectChapter(id) {
    state.currentId = id;
    if (state.editorMode) {
      renderEditorForm();
    } else {
      renderReader();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    renderTOC();
    savePrefs();
  }

  // DRAWER
  function openDrawer() {
    $('drawer-backdrop').hidden = false;
    $('drawer').classList.add('open');
    renderTags();
    renderTOC();
  }

  function closeDrawer() {
    $('drawer-backdrop').hidden = true;
    $('drawer').classList.remove('open');
  }

  // EDITOR LOGIC
  function currentChapterObj() {
    return state.chapters.find((c) => c.id === state.currentId) || state.chapters[0] || null;
  }

  function enterEditorMode() {
    state.editorMode = true;
    $('reader-view').hidden = true;
    $('editor-view').hidden = false;
    $('drawer-footer').hidden = false;
    $('btn-editor-toggle').classList.add('active');
    $('editor-sync-status').textContent = state.auth.demo
      ? '· Локал режим'
      : '· GitHub уланган';
    renderEditorForm();
    renderTOC();
  }

  function exitEditorMode() {
    syncFormToCurrentChapter();
    state.editorMode = false;
    $('editor-view').hidden = true;
    $('reader-view').hidden = false;
    $('drawer-footer').hidden = true;
    $('btn-editor-toggle').classList.remove('active');
    renderTags();
    renderTOC();
    renderReader();
  }

  function renderEditorForm() {
    const ch = currentChapterObj();
    if (!ch) return;
    state.currentId = ch.id;
    $('ed-title').value = ch.title || '';
    $('ed-section').value = ch.section || '';
    $('ed-tags').value = (ch.tags || []).join(', ');
    $('ed-short').value = ch.shortAnswer || '';
    $('ed-body').value = ch.body || '';
    $('ed-draft').checked = ch.status === 'draft';
    renderEditorSources(ch);
    requestAnimationFrame(autoResizeAll);
  }

  function renderEditorSources(ch) {
    const box = $('ed-sources-list');
    const sources = ch.sources || [];
    if (!sources.length) {
      box.innerHTML = '<p style="font-size:13px;color:var(--text-muted);margin:8px 0 0;">Ҳозирча манба қўшилмаган.</p>';
      return;
    }
    box.innerHTML = sources.map((src, i) => `
      <div class="source-edit-card" data-idx="${i}">
        <div class="source-edit-head">
          <span>[${src.num}]</span>
          <button type="button" class="mini-btn" data-del-src="${i}">Ўчириш</button>
        </div>
        <div class="form-group" style="margin-bottom:8px;">
          <textarea class="auto-grow" rows="2" data-src-text="${i}" placeholder="Изоҳ ёки манба матни...">${escapeHtml(src.text || '')}</textarea>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <input type="url" data-src-url="${i}" value="${escapeHtml(src.url || '')}" placeholder="Ҳавола URL (ихтиёрий)">
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-src-text]').forEach((el) => {
      el.addEventListener('input', () => {
        const i = Number(el.getAttribute('data-src-text'));
        ch.sources[i].text = el.value;
        autoResize(el);
      });
    });
    box.querySelectorAll('[data-src-url]').forEach((el) => {
      el.addEventListener('input', () => {
        const i = Number(el.getAttribute('data-src-url'));
        ch.sources[i].url = el.value.trim();
      });
    });
    box.querySelectorAll('[data-del-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-del-src'));
        ch.sources.splice(i, 1);
        ch.sources.forEach((s, idx) => { s.num = idx + 1; });
        renderEditorSources(ch);
      });
    });
  }

  function syncFormToCurrentChapter() {
    const ch = currentChapterObj();
    if (!ch) return;
    ch.title = $('ed-title').value.trim() || 'Номсиз боб';
    ch.section = $('ed-section').value.trim();
    ch.tags = $('ed-tags').value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    ch.shortAnswer = $('ed-short').value.trim();
    ch.body = $('ed-body').value;
    ch.status = $('ed-draft').checked ? 'draft' : 'published';
  }

  function buildPayload() {
    return {
      title: state.bookTitle,
      updatedAt: new Date().toISOString().slice(0, 10),
      chapters: state.chapters
    };
  }

  function saveLocalDraft() {
    syncFormToCurrentChapter();
    try {
      localStorage.setItem(STORAGE_KEY_LOCAL_DATA, JSON.stringify(buildPayload()));
      $('save-feedback').textContent = 'Браузер хотирасида вақтинча сақланди.';
      renderTOC();
    } catch (e) {
      $('save-feedback').textContent = 'Сақлашда хатолик: ' + e.message;
    }
  }

  async function saveToGitHub() {
    syncFormToCurrentChapter();
    if (!state.auth.workerUrl || !state.auth.adminCode || state.auth.demo) {
      saveLocalDraft();
      $('save-feedback').textContent = 'Локал режим: GitHub га сақлаш учун Worker ва ADMIN_CODE билан киринг.';
      return;
    }
    const btn = $('btn-save-github');
    btn.disabled = true;
    $('save-feedback').textContent = 'GitHub га сақланмоқда...';
    try {
      const res = await fetch(state.auth.workerUrl.replace(/\/+$/, '') + '/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Code': state.auth.adminCode
        },
        body: JSON.stringify({
          path: 'data/chapters.json',
          message: `Update chapters.json (${new Date().toISOString().slice(0, 16)})`,
          content: JSON.stringify(buildPayload(), null, 2)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      localStorage.removeItem(STORAGE_KEY_LOCAL_DATA);
      $('save-feedback').textContent = 'GitHub га муваффақиятли сақланди!';
      renderTOC();
    } catch (err) {
      $('save-feedback').textContent = 'Хатолик: ' + err.message;
    } finally {
      btn.disabled = false;
    }
  }

  function exportJson() {
    syncFormToCurrentChapter();
    const blob = new Blob([JSON.stringify(buildPayload(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chapters.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function insertAtCursor(textarea, text) {
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    textarea.value = textarea.value.slice(0, start) + text + textarea.value.slice(end);
    textarea.selectionStart = textarea.selectionEnd = start + text.length;
    textarea.focus();
  }

  // AUTH MODAL
  function openAuthModal() {
    $('auth-code').value = state.auth.adminCode || '';
    $('auth-backdrop').hidden = false;
    $('auth-sheet').hidden = false;
  }

  function closeAuthModal() {
    $('auth-backdrop').hidden = true;
    $('auth-sheet').hidden = true;
  }

  function wireEvents() {
    $('btn-menu').addEventListener('click', openDrawer);
    $('btn-drawer-close').addEventListener('click', closeDrawer);
    $('drawer-backdrop').addEventListener('click', closeDrawer);

    $('btn-home').addEventListener('click', () => {
      if (state.chapters.length) selectChapter(visibleChapters()[0].id);
    });

    $('btn-script').addEventListener('click', () => {
      state.script = state.script === 'cyr' ? 'lat' : 'cyr';
      applyAppearance();
      renderTags();
      renderTOC();
      if (!state.editorMode) renderReader();
      savePrefs();
    });

    $('btn-settings').addEventListener('click', (e) => {
      e.stopPropagation();
      $('settings-popover').hidden = !$('settings-popover').hidden;
    });
    document.addEventListener('click', (e) => {
      if (!$('settings-popover').hidden && !e.target.closest('#settings-popover') && !e.target.closest('#btn-settings')) {
        $('settings-popover').hidden = true;
      }
    });

    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.theme = btn.getAttribute('data-theme-set');
        applyAppearance();
        savePrefs();
      });
    });

    $('btn-font-dec').addEventListener('click', () => {
      state.fontSize = Math.max(14, state.fontSize - 1);
      applyAppearance();
      savePrefs();
    });
    $('btn-font-inc').addEventListener('click', () => {
      state.fontSize = Math.min(26, state.fontSize + 1);
      applyAppearance();
      savePrefs();
    });

    $('search-input').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderTOC();
    });

    $('btn-fn-close').addEventListener('click', closeFootnote);
    $('footnote-backdrop').addEventListener('click', closeFootnote);

    $('btn-editor-toggle').addEventListener('click', () => {
      if (state.editorMode) {
        exitEditorMode();
      } else {
        openAuthModal();
      }
    });

    $('btn-auth-close').addEventListener('click', closeAuthModal);
    $('auth-backdrop').addEventListener('click', closeAuthModal);

    $('btn-auth-enter').addEventListener('click', () => {
      const adminCode = $('auth-code').value.trim();
      if (!adminCode) {
        alert('ADMIN_CODE ни киритинг.');
        return;
      }
      state.auth = { workerUrl: WORKER_URL, adminCode, demo: false };
      try { sessionStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(state.auth)); } catch (_) {}
      closeAuthModal();
      enterEditorMode();
    });

    $('btn-auth-demo').addEventListener('click', () => {
      state.auth.demo = true;
      try { sessionStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(state.auth)); } catch (_) {}
      closeAuthModal();
      enterEditorMode();
    });

    $('btn-exit-editor').addEventListener('click', exitEditorMode);
    $('btn-save-local').addEventListener('click', saveLocalDraft);
    $('btn-save-github').addEventListener('click', saveToGitHub);
    $('ed-body').addEventListener('input', (e) => autoResize(e.target));
    $('ed-short').addEventListener('input', (e) => autoResize(e.target));

    $('btn-add-chapter').addEventListener('click', () => {
      syncFormToCurrentChapter();
      const newCh = {
        id: 'ch-' + Date.now(),
        title: 'Янги боб',
        section: '',
        tags: [],
        shortAnswer: '',
        body: '',
        sources: [],
        status: 'draft'
      };
      state.chapters.push(newCh);
      state.currentId = newCh.id;
      renderEditorForm();
      renderTOC();
      closeDrawer();
    });

    $('btn-delete-chapter').addEventListener('click', () => {
      if (state.chapters.length <= 1) return;
      if (!confirm('Ушбу бобни ўчиришни тасдиқлайсизми?')) return;
      const idx = state.chapters.findIndex((c) => c.id === state.currentId);
      if (idx !== -1) state.chapters.splice(idx, 1);
      state.currentId = state.chapters[Math.max(0, idx - 1)].id;
      renderEditorForm();
      renderTOC();
    });

    $('btn-move-up').addEventListener('click', () => {
      syncFormToCurrentChapter();
      const idx = state.chapters.findIndex((c) => c.id === state.currentId);
      if (idx > 0) {
        const [item] = state.chapters.splice(idx, 1);
        state.chapters.splice(idx - 1, 0, item);
        renderTOC();
      }
    });

    $('btn-move-down').addEventListener('click', () => {
      syncFormToCurrentChapter();
      const idx = state.chapters.findIndex((c) => c.id === state.currentId);
      if (idx !== -1 && idx < state.chapters.length - 1) {
        const [item] = state.chapters.splice(idx, 1);
        state.chapters.splice(idx + 1, 0, item);
        renderTOC();
      }
    });

    document.querySelectorAll('[data-insert]').forEach((btn) => {
      btn.addEventListener('click', () => insertAtCursor($('ed-body'), btn.getAttribute('data-insert')));
    });

    $('btn-insert-ref').addEventListener('click', () => {
      const ch = currentChapterObj();
      if (!ch) return;
      ch.sources = ch.sources || [];
      const nextNum = ch.sources.length + 1;
      ch.sources.push({ num: nextNum, text: '', url: '' });
      insertAtCursor($('ed-body'), `[${nextNum}]`);
      renderEditorSources(ch);
    });

    $('btn-add-source').addEventListener('click', () => {
      const ch = currentChapterObj();
      if (!ch) return;
      ch.sources = ch.sources || [];
      ch.sources.push({ num: ch.sources.length + 1, text: '', url: '' });
      renderEditorSources(ch);
    });

    window.addEventListener('scroll', () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
      $('progress-bar').style.width = pct + '%';
    });
  }

  async function init() {
    loadPrefs();
    applyAppearance();
    wireEvents();

    // Check if user has a local unsaved draft first
    let loaded = false;
    try {
      const localRaw = localStorage.getItem(STORAGE_KEY_LOCAL_DATA);
      if (localRaw) {
        const localData = JSON.parse(localRaw);
        if (localData && Array.isArray(localData.chapters) && localData.chapters.length) {
          state.bookTitle = localData.title || state.bookTitle;
          state.chapters = localData.chapters;
          loaded = true;
        }
      }
    } catch (_) {}

    if (!loaded) {
      try {
        const res = await fetch('data/chapters.json', { cache: 'no-cache' });
        const data = await res.json();
        state.bookTitle = data.title || state.bookTitle;
        state.chapters = data.chapters || [];
      } catch (err) {
        $('chapter-title').textContent = 'Маълумотларни юклаб бўлмади';
        $('chapter-body').innerHTML = `<p>${escapeHtml(err.message)}</p>`;
        return;
      }
    }

    applyAppearance();
    renderTags();
    renderTOC();
    renderReader();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  init();
})();
