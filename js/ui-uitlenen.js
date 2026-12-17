import { fetchBooks, fetchStudents, fetchLoans, createLoan, returnLoan, cancelReservation, saveLoanSettings } from './db.js';

export function setupLoansUI(schoolId, schoolInfo, isAdmin, containerEl) {
  async function render() {
    const [books, students, loans] = await Promise.all([
      fetchBooks(schoolId), fetchStudents(schoolId), fetchLoans(schoolId)
    ]);
    const termijn = schoolInfo.uitleentermijnDagen || 14;
    const maxBoeken = schoolInfo.maxBoekenPerLeerling || 2;
    const activeLoans = loans.filter(l => l.type === 'uitlening' && l.status === 'actief');
    const activeRes = loans.filter(l => l.type === 'reservatie' && l.status === 'actief');

    containerEl.innerHTML = `
      <div class="toolbar">
        <h3>📤 Snel uitlenen (manueel of via code)</h3>
        <div class="search-row">
          <select id="loanStudent" style="flex:1;">
            <option value="">-- Kies leerling --</option>
            ${students.map(s => `<option value="${s.id}">${s.klas} - ${s.naam} (${s.qrCode})</option>`).join('')}
          </select>
          <select id="loanBook" style="flex:1;">
            <option value="">-- Kies boek --</option>
            ${books.map(b => {
              const vrij = Math.max(0, (b.aantalExemplaren || 1) - (b.uitgeleendAantal || 0));
              return `<option value="${b.id}" ${vrij <= 0 ? 'disabled' : ''}>${b.titel} (${vrij} vrij)</option>`;
            }).join('')}
          </select>
          <button id="btnDoLoan" class="btn btn-primary">Uitlenen</button>
        </div>
        ${isAdmin ? `
        <div class="search-row" style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px;">
          <label style="font-size:13px;">Uitleentermijn (dagen): <input id="setTermijn" type="number" value="${termijn}" style="width:70px;"></label>
          <label style="font-size:13px;">Max. boeken/leerling: <input id="setMax" type="number" value="${maxBoeken}" style="width:70px;"></label>
          <button id="btnSaveSet" class="btn btn-outline">Opslaan</button>
        </div>` : ''}
      </div>

      <h3>📖 Actieve uitleningen (${activeLoans.length})</h3>
      <div class="books-list" style="margin-bottom:20px;">
        ${activeLoans.map(l => `
          <div class="list-row" style="grid-template-columns:1.5fr 1fr 0.8fr auto;">
            <strong>${l.boekTitel}</strong>
            <span>${l.leerlingNaam} (${l.leerlingKlas})</span>
            <small>Vervalt: ${l.vervalDatum?.toDate ? l.vervalDatum.toDate().toLocaleDateString('nl-BE') : '-'}</small>
            <button class="btn btn-primary" data-ret="${l.id}">Terugbrengen</button>
          </div>`).join('') || '<p class="stats-line">Geen actieve uitleningen.</p>'}
      </div>

      <h3>⏳ Reservaties & wachtrij (${activeRes.length})</h3>
      <div class="books-list">
        ${activeRes.map(r => `
          <div class="list-row" style="grid-template-columns:1.5fr 1fr 0.6fr auto;">
            <strong>${r.boekTitel}</strong>
            <span>${r.leerlingNaam} (${r.leerlingKlas})</span>
            <span class="badge badge-avi">#${r.wachtrijPositie || 1}</span>
            <button class="btn btn-danger" data-can="${r.id}">Annuleer</button>
          </div>`).join('') || '<p class="stats-line">Geen openstaande reservaties.</p>'}
      </div>
    `;

    containerEl.querySelector('#btnDoLoan').onclick = async () => {
      const sId = containerEl.querySelector('#loanStudent').value;
      const bId = containerEl.querySelector('#loanBook').value;
      if (!sId || !bId) return alert('Kies eerst een leerling en een boek.');
      const student = students.find(s => s.id === sId);
      const book = books.find(b => b.id === bId);
      const currentCount = activeLoans.filter(l => l.leerlingDocId === sId).length;
      if (currentCount >= maxBoeken) return alert(`${student.naam} heeft al het maximum van ${maxBoeken} boeken uitgeleend!`);
      await createLoan(schoolId, book, student, termijn);
      render();
    };

    if (isAdmin) {
      containerEl.querySelector('#btnSaveSet').onclick = async () => {
        const t = containerEl.querySelector('#setTermijn').value;
        const m = containerEl.querySelector('#setMax').value;
        await saveLoanSettings(schoolId, t, m);
        schoolInfo.uitleentermijnDagen = Number(t);
        schoolInfo.maxBoekenPerLeerling = Number(m);
        alert('Instellingen opgeslagen!');
      };
    }

    containerEl.querySelectorAll('[data-ret]').forEach(b => b.onclick = async () => {
      const loan = activeLoans.find(x => x.id === b.dataset.ret);
      await returnLoan(schoolId, loan);
      render();
    });
    containerEl.querySelectorAll('[data-can]').forEach(b => b.onclick = async () => {
      await cancelReservation(schoolId, b.dataset.can);
      render();
    });
  }
  render();
}
