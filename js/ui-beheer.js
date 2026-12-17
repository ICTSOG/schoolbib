import { db } from './firebase-config.js';
import { doc, updateDoc, collection, getDocs, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { fetchBooks, fetchStudents, fetchLoans } from './db.js';

export function setupAdminUI(schoolId, schoolInfo, containerEl, onLayoutUpdated) {
  async function render() {
    const layout = schoolInfo.layout || { kleur: '#2563eb', coverBreedte: 175, standaardsortering: 'recent' };
    const reviewsSnap = await getDocs(collection(db, 'schools', schoolId, 'beoordelingen'));
    const reviews = reviewsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    containerEl.innerHTML = `
      <div class="form-grid">
        <section class="toolbar">
          <h3>🏫 School & Layout</h3>
          <form id="adminSchoolForm" class="form-stack">
            <label>Schoolnaam <input id="admNaam" value="${schoolInfo.naam || ''}"></label>
            <label>Logo URL <input id="admLogo" value="${schoolInfo.logoUrl || ''}" placeholder="https://... of img/logo.png"></label>
            <label>Uitleentermijn (dagen) <input id="admTermijn" type="number" value="${schoolInfo.uitleentermijnDagen || 14}"></label>
            <label>Max. boeken per leerling <input id="admMax" type="number" value="${schoolInfo.maxBoekenPerLeerling || 2}"></label>
            <label>Hoofdkleur <input id="admKleur" type="color" value="${layout.kleur || '#2563eb'}"></label>
            <label>Coverbreedte raster (px) <input id="admCoverW" type="number" min="120" max="280" value="${layout.coverBreedte || 175}"></label>
            <label>Standaardsortering
              <select id="admSort">
                <option value="recent" ${layout.standaardsortering === 'recent' ? 'selected' : ''}>Recent toegevoegd</option>
                <option value="titel" ${layout.standaardsortering === 'titel' ? 'selected' : ''}>Titel (A–Z)</option>
                <option value="auteur" ${layout.standaardsortering === 'auteur' ? 'selected' : ''}>Auteur (A–Z)</option>
                <option value="gelezen" ${layout.standaardsortering === 'gelezen' ? 'selected' : ''}>Meest gelezen</option>
              </select>
            </label>
            <button type="submit" class="btn btn-primary">💾 Instellingen opslaan</button>
          </form>
        </section>

        <section class="toolbar">
          <h3>🔄 Schooljaarwissel & Back-up</h3>
          <p class="stats-line">Schuif leerlingen door naar het volgende leerjaar (bv. 1A → 2A) of archiveer het 6e leerjaar zonder de uitleenhistoriek te verliezen.</p>
          <div class="form-stack">
            <button id="btnYearRollover" class="btn btn-outline">📅 Start schooljaarwissel</button>
            <button id="btnBackupJson" class="btn btn-primary">💾 Volledige back-up (JSON)</button>
            <button id="btnBackupExcel" class="btn btn-outline">📥 Alles exporteren naar Excel</button>
          </div>

          <h3 style="margin-top:24px;">⭐ Moderatie beoordelingen (${reviews.length})</h3>
          <div id="revModList" class="books-list">
            ${reviews.slice(0, 10).map(r => `
              <div class="list-row" style="grid-template-columns:1fr auto;">
                <div><strong>${r.boekTitel}</strong> (${'⭐'.repeat(r.score || 0)})<br><small>${r.leerlingNaam}: "${r.reactie || ''}"</small></div>
                <button class="btn btn-danger" data-del-rev="${r.id}">Verwijder</button>
              </div>`).join('') || '<p class="stats-line">Nog geen reacties van leerlingen.</p>'}
          </div>
        </section>
      </div>
    `;

    containerEl.querySelector('#adminSchoolForm').onsubmit = async (e) => {
      e.preventDefault();
      const updated = {
        naam: containerEl.querySelector('#admNaam').value.trim(),
        logoUrl: containerEl.querySelector('#admLogo').value.trim(),
        uitleentermijnDagen: Number(containerEl.querySelector('#admTermijn').value || 14),
        maxBoekenPerLeerling: Number(containerEl.querySelector('#admMax').value || 2),
        layout: {
          kleur: containerEl.querySelector('#admKleur').value,
          coverBreedte: Number(containerEl.querySelector('#admCoverW').value || 175),
          standaardsortering: containerEl.querySelector('#admSort').value
        }
      };
      await updateDoc(doc(db, 'schools', schoolId), updated);
      Object.assign(schoolInfo, updated);
      document.documentElement.style.setProperty('--primary', updated.layout.kleur);
      if (onLayoutUpdated) onLayoutUpdated(updated);
      alert('Schoolinstellingen en layout opgeslagen!');
    };

    containerEl.querySelector('#btnYearRollover').onclick = async () => {
      const van = prompt('Welke klas wil je doorschuiven of archiveren? (bv. 5A of 6A)');
      if (!van) return;
      const naar = prompt(`Naar welke klas moet "${van}" verhuizen? (Laat leeg om te archiveren)`);
      const students = await fetchStudents(schoolId);
      const targets = students.filter(s => s.klas === van && s.actief !== false);
      if (!targets.length) return alert(`Geen actieve leerlingen in klas ${van}.`);
      if (!confirm(`${targets.length} leerlingen van ${van} ${naar ? 'verhuizen naar ' + naar : 'archiveren'}? Historiek blijft bewaard.`)) return;

      for (const s of targets) {
        await updateDoc(doc(db, 'schools', schoolId, 'leerlingen', s.id),
          naar ? { klas: naar } : { actief: false, archiefJaar: new Date().getFullYear().toString() }
        );
      }
      alert('Schooljaarwissel uitgevoerd!');
    };

    containerEl.querySelector('#btnBackupJson').onclick = async () => {
      const [books, students, loans] = await Promise.all([fetchBooks(schoolId), fetchStudents(schoolId), fetchLoans(schoolId)]);
      const blob = new Blob([JSON.stringify({ schoolInfo, books, students, loans, reviews }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-schoolbib-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    };

    containerEl.querySelector('#btnBackupExcel').onclick = async () => {
      const [books, students, loans] = await Promise.all([fetchBooks(schoolId), fetchStudents(schoolId), fetchLoans(schoolId)]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(books), 'Boeken');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(students), 'Leerlingen');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(loans), 'Uitleningen');
      XLSX.writeFile(wb, `export-schoolbib-${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    containerEl.querySelectorAll('[data-del-rev]').forEach(btn => {
      btn.onclick = async () => {
        if (confirm('Reactie verwijderen?')) {
          await deleteDoc(doc(db, 'schools', schoolId, 'beoordelingen', btn.dataset.delRev));
          render();
        }
      };
    });
  }
  render();
}
