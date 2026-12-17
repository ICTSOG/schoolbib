import { requireStaffAuth, logout } from './auth.js';
import { getSchoolInfo, saveCustomFields, fetchBooks, saveBook, removeBook, bulkImportBooks } from './db.js';
import { lookupBookByIsbn } from './isbn-lookup.js';
import { parseSpreadsheet, validateImportRows } from './import-excel.js';
import { setupStudentsUI } from './ui-leerlingen.js';
import { setupLoansUI } from './ui-uitlenen.js';
import { setupRemindersUI } from './ui-herinneringen.js';
import { setupStatsUI } from './ui-statistieken.js';
import { setupAdminUI } from './ui-beheer.js';
import { setupSuperAdminUI } from './ui-superadmin.js';
import { initNetworkBanner, registerPwa, friendlyError } from './ux-helpers.js';

let currentProfile = null;
let schoolInfo = null;
let allBooks = [];
let viewMode = 'grid';
let visibleLimit = 60;
let selectedBook = null;
let html5QrCode = null;
let parsedImport = null;
let validImportBooks = [];

const $ = (id) => document.getElementById(id);

async function init() {
  initNetworkBanner();
  registerPwa();

  const { profile } = await requireStaffAuth();
  currentProfile = profile;
  schoolInfo = await getSchoolInfo(profile.schoolId);

  const rolLabel = {
    super_admin: 'Superbeheerder',
    bib_admin: 'Bibliotheekverantwoordelijke',
    leerkracht: 'Leerkracht'
  }[profile.rol] || profile.rol;

  $('schoolName').textContent = schoolInfo?.naam \vert{}\vert{} 'Schoolbibliotheek';$('userBadge').textContent = `${profile.naam} (${rolLabel})`;

  if (schoolInfo?.layout?.kleur) {
    document.documentElement.style.setProperty('--primary', schoolInfo.layout.kleur);
  }
  if (schoolInfo?.layout?.standaardsortering) {
    $('sortSelect').value = schoolInfo.layout.standaardsortering;
  }

  // Rollen & zichtbare knoppen
  if (profile.rol === 'bib_admin' || profile.rol === 'super_admin') {
    $('btnCustomFields').hidden = false;
    if ($('navBeheer'))$('navBeheer').hidden = false;
  }
  if (profile.rol === 'super_admin' && $('navSuperAdmin')) {$('navSuperAdmin').hidden = false;
  }

  bindEvents();
  await reloadBooks();
}

function showTab(activeBtnId, activeViewId) {
  const views = ['viewBoeken', 'viewUitlenen', 'viewLeerlingen', 'viewHerinneringen', 'viewStats', 'viewBeheer', 'viewSuperAdmin'];
  const btns = ['navBoeken', 'navUitlenen', 'navLeerlingen', 'navHerinneringen', 'navStats', 'navBeheer', 'navSuperAdmin'];
  views.forEach(id => { if ($(id))$(id).hidden = (id !== activeViewId); });
  btns.forEach(id => {
    if ($(id)) {
      $(id).classList.toggle('btn-primary', id === activeBtnId);$(id).classList.toggle('btn-outline', id !== activeBtnId);
    }
  });
}

async function reloadBooks() {
  try {
    allBooks = await fetchBooks(currentProfile.schoolId);
    populateFilterOptions();
    renderBooks();
  } catch (err) {
    alert(friendlyError(err));
  }
}

function populateFilterOptions() {
  const fill = (selectId, values, defaultLabel) => {
    const sel = $(selectId);
    const prev = sel.value;
    const unique = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
    sel.innerHTML = `<option value="">${defaultLabel}</option>` + unique.map(v => `<option value="${v}">${v}</option>`).join('');
    sel.value = prev;
  };
  fill('filterGenre', allBooks.map(b => b.genre), 'Alle genres');
  fill('filterThema', allBooks.map(b => b.thema), "Alle thema's");
  fill('filterAvi', allBooks.map(b => b.aviNiveau), 'Alle AVI-/leesniveaus');
  fill('filterStandplaats', allBooks.map(b => b.standplaats), 'Alle standplaatsen');
}

function getFilteredBooks() {
  const q = $('searchInput').value.trim().toLowerCase();
  const genre = $('filterGenre').value;
  const thema = $('filterThema').value;
  const avi = $('filterAvi').value;
  const standplaats = $('filterStandplaats').value;
  const status = $('filterStatus').value;
  const rating = Number($('filterRating').value || 0);
  const sort = $('sortSelect').value;

  let list = allBooks.filter(b => {
    if (q) {
      const hay = [b.titel, b.auteur, b.isbn, b.thema, ...(b.trefwoorden || [])].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (genre && b.genre !== genre) return false;
    if (thema && b.thema !== thema) return false;
    if (avi && b.aviNiveau !== avi) return false;
    if (standplaats && b.standplaats !== standplaats) return false;
    const beschikbaar = (b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0);
    if (status === 'beschikbaar' && beschikbaar <= 0) return false;
    if (status === 'uitgeleend' && beschikbaar > 0) return false;
    if (rating && (b.beoordeling || 0) < rating) return false;
    return true;
  });

  list.sort((a, b) => {
    if (sort === 'titel') return (a.titel || '').localeCompare(b.titel || '', 'nl');
    if (sort === 'auteur') return (a.auteur || '').localeCompare(b.auteur || '', 'nl');
    if (sort === 'gelezen') return (b.keerGelezen || 0) - (a.keerGelezen || 0);
    return (b.aangemaaktOp?.seconds || 0) - (a.aangemaaktOp?.seconds || 0);
  });
  return list;
}

function starsHtml(n = 0) {
  return `<span class="stars">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
}

function renderBooks() {
  document.getElementById('loadMoreWrap')?.remove();
  const fullList = getFilteredBooks();
  const list = fullList.slice(0, visibleLimit);
  $('resultsCount').textContent = `${list.length} van ${fullList.length} boeken getoond`;

  const container = $('booksContainer');
  container.className = viewMode === 'grid' ? 'books-grid' : 'books-list';
  if (viewMode === 'grid' && schoolInfo?.layout?.coverBreedte) {
    container.style.gridTemplateColumns = `repeat(auto-fill, minmax(${schoolInfo.layout.coverBreedte}px, 1fr))`;
  } else {
    container.style.gridTemplateColumns = '';
  }

  if (!list.length) {
    container.innerHTML = `<p class="stats-line">Geen boeken gevonden met deze filters.</p>`;
    return;
  }

  container.innerHTML = list.map(b => {
    const beschikbaar = Math.max(0, (b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0));
    const badge = beschikbaar > 0
      ? `<span class="badge badge-ok">${beschikbaar} vrij</span>`
      : `<span class="badge badge-out">Uitgeleend</span>`;
    const cover = b.coverUrl
      ? `<img class="book-cover" src="${b.coverUrl}" alt="${b.titel}" loading="lazy">`
      : `<div class="book-cover">📘</div>`;

    if (viewMode === 'grid') {
      return `
        <article class="book-card" data-id="${b.id}">
          ${cover}
          <div class="book-info">
            <h3 class="book-title">${b.titel}</h3>
            <p class="book-author">${b.auteur || ''}</p>
            <div class="book-meta">${badge} ${starsHtml(b.beoordeling)}</div>
          </div>
        </article>`;
    } else {
      const thumb = b.coverUrl ? `<img src="${b.coverUrl}" alt="" loading="lazy">` : `<div class="list-thumb">📘</div>`;
      return `
        <article class="list-row" data-id="${b.id}">
          ${thumb}
          <div><strong>${b.titel}</strong><br><small style="color:var(--muted)">${b.isbn || ''}</small></div>
          <div class="hide-mobile">${b.auteur || ''}</div>
          <div class="hide-mobile">${b.aviNiveau ? `<span class="badge badge-avi">${b.aviNiveau}</span>` : '-'}</div>
          <div class="hide-mobile">${starsHtml(b.beoordeling)}</div>
          <div>${badge}</div>
        </article>`;
    }
  }).join('');

  container.querySelectorAll('[data-id]').forEach(el => {
    el.addEventListener('click', () => openDetail(el.dataset.id));
  });

  if (fullList.length > visibleLimit) {
    container.insertAdjacentHTML('afterend', `
      <div id="loadMoreWrap" style="text-align:center;margin:20px 0;">
        <button id="btnLoadMore" class="btn btn-outline btn-lg">Toon nog 60 boeken (${fullList.length - visibleLimit} over)</button>
      </div>
    `);
    document.getElementById('btnLoadMore').onclick = () => {
      visibleLimit += 60;
      renderBooks();
    };
  }
}

function openDetail(id) {
  selectedBook = allBooks.find(b => b.id === id);
  if (!selectedBook) return;
  const b = selectedBook;
  const beschikbaar = Math.max(0, (b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0));
  const extraRows = (schoolInfo?.aangepasteVelden || []).map(f => {
    const val = b.extraVelden?.[f.id];
    const display = f.type === 'boolean' ? (val ? 'Ja' : 'Nee') : (val || '-');
    return `<dt>${f.label}</dt><dd>${display}</dd>`;
  }).join('');

  $('detailTitle').textContent = b.titel;
  $('detailBody').innerHTML = `
    <div class="detail-layout">
      <div>${b.coverUrl ? `<img class="detail-cover" src="${b.coverUrl}">` : `<div class="book-cover" style="border-radius:10px;">📘</div>`}</div>
      <div>
        <p style="margin-top:0;font-size:18px;font-weight:600;">${b.auteur || ''}</p>
        <p>${starsHtml(b.beoordeling)} &nbsp; <span class="badge ${beschikbaar > 0 ? 'badge-ok' : 'badge-out'}">${beschikbaar} / ${b.aantalExemplaren || 1} beschikbaar</span></p>
        <p>${b.samenvatting || '<em>Geen samenvatting ingevuld.</em>'}</p>
        <dl class="detail-fields">
          <dt>ISBN</dt><dd>${b.isbn || '-'}</dd>
          <dt>Uitgever</dt><dd>${b.uitgever || '-'}</dd>
          <dt>Genre</dt><dd>${b.genre || '-'}</dd>
          <dt>Thema</dt><dd>${b.thema || '-'}</dd>
          <dt>AVI-/leesniveau</dt><dd>${b.aviNiveau || '-'}</dd>
          <dt>Standplaats</dt><dd>${b.standplaats || '-'}</dd>
          <dt>Trefwoorden</dt><dd>${(b.trefwoorden || []).join(', ') || '-'}</dd>
          <dt>Eigen notities</dt><dd>${b.notities || '-'}</dd>
          ${extraRows}
        </dl>
      </div>
    </div>`;
  $('detailModal').showModal();
}

function renderCustomFieldsInForm(values = {}) {
  const fields = schoolInfo?.aangepasteVelden || [];
  $('customFieldsForm').innerHTML = fields.map(f => {
    const val = values[f.id] ?? '';
    if (f.type === 'select') {
      const opts = (f.opties || []).map(o => `<option value="${o}" ${val === o ? 'selected' : ''}>${o}</option>`).join('');
      return `<label>${f.label}<select data-cf="${f.id}"><option value="">-- Kies --</option>${opts}</select></label>`;
    }
    if (f.type === 'boolean') {
      return `<label style="flex-direction:row;align-items:center;"><input type="checkbox" data-cf="${f.id}" ${val ? 'checked' : ''}> ${f.label}</label>`;
    }
    if (f.type === 'number') {
      return `<label>${f.label}<input type="number" data-cf="${f.id}" value="${val}"></label>`;
    }
    return `<label>${f.label}<input type="text" data-cf="${f.id}" value="${val}"></label>`;
  }).join('');
}

function openBookModal(book = null) {
  stopScanner();
  $('bookModalTitle').textContent = book ? 'Boek bewerken' : 'Boek toevoegen';
  $('bookId').value = book?.id || '';
  $('fTitel').value = book?.titel \vert{}\vert{} '';$('fAuteur').value = book?.auteur || '';
  $('fIsbn').value = book?.isbn \vert{}\vert{} '';$('fUitgever').value = book?.uitgever || '';
  $('fCoverUrl').value = book?.coverUrl \vert{}\vert{} '';$('fGenre').value = book?.genre || '';
  $('fThema').value = book?.thema \vert{}\vert{} '';$('fAvi').value = book?.aviNiveau || '';
  $('fStandplaats').value = book?.standplaats \vert{}\vert{} '';$('fAantal').value = book?.aantalExemplaren || 1;
  $('fBeoordeling').value = book?.beoordeling || 0;
  $('fTrefwoorden').value = (book?.trefwoorden || []).join(', ');
  $('fSamenvatting').value = book?.samenvatting \vert{}\vert{} '';$('fNotities').value = book?.notities || '';
  $('lookupIsbn').value = book?.isbn \vert{}\vert{} '';$('lookupMsg').textContent = '';
  renderCustomFieldsInForm(book?.extraVelden || {});
  $('bookModal').showModal();
}

async function doLookup(isbn) {
  $('lookupMsg').textContent = 'Gegevens ophalen...';
  try {
    const res = await lookupBookByIsbn(isbn);
    if (!res) {
      $('lookupMsg').textContent = 'Geen boek gevonden bij Open Library of Google Books. Vul handmatig in.';
      return;
    }
    $('fIsbn').value = isbn;
    if (res.titel) $('fTitel').value = res.titel;
    if (res.auteur) $('fAuteur').value = res.auteur;
    if (res.uitgever) $('fUitgever').value = res.uitgever;
    if (res.samenvatting) $('fSamenvatting').value = res.samenvatting;
    if (res.coverUrl) $('fCoverUrl').value = res.coverUrl;
    $('lookupMsg').textContent = `Gevonden via ${res.bron}! Controleer de velden en sla op.`;
  } catch (e) {
    $('lookupMsg').textContent = friendlyError(e);
  }
}

async function stopScanner() {
  if (html5QrCode) {
    try { await html5QrCode.stop(); } catch (e) {}
    html5QrCode = null;
  }
  $('reader').hidden = true;
}

function renderCustomFieldsManager() {
  const fields = schoolInfo?.aangepasteVelden || [];
  $('existingCustomFields').innerHTML = fields.length
    ? fields.map((f, idx) => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);">
        <span><strong>${f.label}</strong> (${f.type})</span>
        <button class="btn btn-danger" data-del-cf="${idx}">Verwijder</button>
      </div>`).join('')
    : '<p class="stats-line">Nog geen eigen velden aangemaakt.</p>';

  $('existingCustomFields').querySelectorAll('[data-del-cf]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const updated = fields.filter((_, i) => i !== Number(btn.dataset.delCf));
      await saveCustomFields(currentProfile.schoolId, updated);
      schoolInfo.aangepasteVelden = updated;
      renderCustomFieldsManager();
    });
  });
}

function bindEvents() {
  $('btnLogout').addEventListener('click', logout);
  document.querySelectorAll('[data-close]').forEach(btn => {
