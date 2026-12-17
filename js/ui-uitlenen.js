import { fetchBooks, fetchStudents, fetchLoans, createLoan, returnLoan, cancelReservation, saveLoanSettings } from './db.js';

export function setupLoansUI(schoolId, schoolInfo, isAdmin, containerEl) {
  let books = [], students = [], loans = [];

  async function render() {
    [books, students, loans] = await Promise.all([
      fetchBooks(schoolId), fetchStudents(schoolId), fetchLoans(schoolId)
    ]);

    const termijn = schoolInfo.uitleentermijnDagen || 14;
    const maxBoeken = schoolInfo.maxBoekenPerLeerling || 2;
    const activeLoans = loans.filter(l => l.type === 'uitlening' && l.status === 'actief');
    const reservations = loans.filter(l => l.type === 'reservatie' && l.status === 'actief');
    const now = new Date();

    containerEl.innerHTML = `
      <div class="toolbar">
        <h3 style="margin:0 0 8px;">➕ Nieuw boek uitlenen</h3>
        <div class="search-row">
          <select id="loanStudent" style="flex:1;min-width:200px;">
            <option value="">-- Kies leerling --</option>
            ${students.map(s => `<option value="${s.id}">${s.klas} – ${s.naam}</option>`).join('')}
          </select>
          <select id="loanBook" style="flex:1;min-width:220px;">
            <option value="">-- Kies beschikbaar boek --</option>
            ${books.filter(b => ((b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0)) > 0)
              .map(b => `<option value="${b.id}">${b.titel} (${(b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0)} vrij)</option>`).join('')}
          </select>
          <button id="btnDoLoan" class="btn btn-primary">📖 Uitlenen (${termijn} dagen)</button>
        </div>
        ${isAdmin ? `
        <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:14px;">
          <label>Termijn (dagen): <input id="setTermijn" type="number" value="${termijn}" style="width:75px;"></label>
          <label>Max. per leerling: <input id="setMax" type="number" value="${maxBoeken}" style="width:75px;"></label>
          <button id="btnSaveLoanSet" class="btn btn-outline">Opslaan</button>
        </div>` : ''}
      </div>

      <h3>Actieve uitleningen (${activeLoans.length})</h3>
      <div class="books-list" id="activeLoansList">
        ${activeLoans.map(l => {
          const due = l.vervalDatum?.toDate ? l.vervalDatum.toDate() : null;
          const late = due && due < now;
          return `
          <div class="list-row" style="grid-template-columns:1.2fr 1.2fr 0.8fr auto;">
            <strong>${l.boekTitel}</strong>
            <span>${l.leerlingNaam} (${l.leerlingKlas})</span>
            <span class="badge ${late ? 'badge-out' : 'badge-ok'}">${due ? due.toLocaleDateString('nl-BE') : '-'}</span>
            <button class="btn btn-primary" data-return="${l.id}">↩️ Terug</button>
          </div>`;
        }).join('') || '<p class="stats-line">Geen actieve uitleningen.</p>'}
      </div>

      <h3 style="margin-top:24px;">Openstaande reservaties (${reservations.length})</h3>
      <div class="books-list">
        ${reservations.map(r => `
          <div class="list-row" style="grid-template-columns:1.2fr 1.2fr 0.6fr auto;">
            <strong>${r.boekTitel}</strong>
            <span>${r.leerlingNaam} (${r.leerlingKlas})</span>
            <span class="badge badge-avi">#${r.wachtrijPositie || 1} in rij</span>
            <button class="btn btn-danger" data-cancel="${r.id}">Annuleer</button>
          </div>`).join('') || '<p class="stats-line">Geen openstaande reservaties.</p>'}
      </div>
    `;

    containerEl.querySelector('#btnDoLoan').onclick = async () => {
      const sId = containerEl.querySelector('#loanStudent').value;
      const bId = containerEl.querySelector('#loanBook').value;
      if (!sId || !bId) return alert('Kies eerst een leerling en een boek.');
      const student = students.find(s => s.id === sId);
      const book = books.find(b => b.id === bId);
      const curCount = activeLoans.filter(l => l.leerlingDocId === sId).length;
      if (curCount >= maxBoeken && !confirm(`${student.naam} heeft al ${curCount} boek(en) uitgeleend (max ${maxBoeken}). Toch uitlenen?`)) return;
      await createLoan(schoolId, book, student, termijn);
      render();
    };

    if (isAdmin) {
      containerEl.querySelector('#btnSaveLoanSet').onclick = async () => {
        const t = containerEl.querySelector('#setTermijn').value;
        const m = containerEl.querySelector('#setMax').value;
        await saveLoanSettings(schoolId, t, m);
        schoolInfo.uitleentermijnDagen = Number(t);
        schoolInfo.maxBoekenPerLeerling = Number(m);
        alert('Instellingen opgeslagen!');
        render();
      };
    }

    containerEl.querySelectorAll('[data-return]').forEach(btn => btn.onclick = async () => {
      const loan = activeLoans.find(l => l.id === btn.dataset.return);
      await returnLoan(schoolId, loan);
      render();
    });

    containerEl.querySelectorAll('[data-cancel]').forEach(btn => btn.onclick = async () => {
      await cancelReservation(schoolId, btn.dataset.cancel);
      render();
    });
  }

  render();
}
