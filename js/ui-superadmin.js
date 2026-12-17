import { db } from './firebase-config.js';
import {
  collection, doc, getDocs, setDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export function setupSuperAdminUI(containerEl) {
  async function render() {
    containerEl.innerHTML = `<p class="stats-line">Scholen laden...</p>`;
    const snap = await getDocs(collection(db, 'schools'));
    const schools = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    containerEl.innerHTML = `
      <div class="form-grid">
        <section class="toolbar">
          <h3>➕ Nieuwe school registreren</h3>
          <form id="addSchoolForm" class="form-stack">
            <label>Unieke School-ID (kleine letters, koppeltekens)
              <input id="newSchoolId" required placeholder="bv. bs-zonnestraal-gent" pattern="[a-z0-9-]+">
            </label>
            <label>Naam van de school
              <input id="newSchoolName" required placeholder="bv. BS De Zonnestraal Gent">
            </label>
            <button type="submit" class="btn btn-primary">🏫 School aanmaken</button>
          </form>
        </section>

        <section class="toolbar">
          <h3>👤 Beheerder koppelen aan school</h3>
          <p class="stats-line">Maak eerst het e-mailaccount aan in Firebase Console → Authentication en plak hier de UID.</p>
          <form id="addAdminForm" class="form-stack">
            <label>Firebase User UID <input id="admUid" required placeholder="plak UID"></label>
            <label>Naam <input id="admNaam" required placeholder="bv. Juf Sofie"></label>
            <label>E-mailadres <input id="admEmail" type="email" required></label>
            <label>School
              <select id="admSchool" required>
                ${schools.map(s => `<option value="${s.id}">${s.naam} (${s.id})</option>`).join('')}
              </select>
            </label>
            <label>Rol
              <select id="admRol">
                <option value="bib_admin">Bibliotheekverantwoordelijke</option>
                <option value="leerkracht">Leerkracht</option>
              </select>
            </label>
            <button type="submit" class="btn btn-primary">✅ Gebruiker koppelen</button>
          </form>
        </section>
      </div>

      <section class="toolbar" style="margin-top:20px;">
        <h3>🌐 Geregistreerde scholen (${schools.length})</h3>
        <div class="books-list">
          ${schools.map(s => `
            <div class="list-row" style="grid-template-columns:1.2fr 1fr auto;">
              <div><strong>${s.naam}</strong><br><small>ID: ${s.id}</small></div>
              <small>Termijn: ${s.uitleentermijnDagen || 14}d • Max: ${s.maxBoekenPerLeerling || 2}</small>
              <button class="btn btn-danger" data-del-school="${s.id}">Verwijder</button>
            </div>`).join('')}
        </div>
      </section>
    `;

    containerEl.querySelector('#addSchoolForm').onsubmit = async (e) => {
      e.preventDefault();
      const id = containerEl.querySelector('#newSchoolId').value.trim().toLowerCase();
      const naam = containerEl.querySelector('#newSchoolName').value.trim();
      await setDoc(doc(db, 'schools', id), {
        naam,
        uitleentermijnDagen: 14,
        maxBoekenPerLeerling: 2,
        aangepasteVelden: [],
        layout: { kleur: '#2563eb', coverBreedte: 175, standaardsortering: 'recent' },
        aangemaaktOp: serverTimestamp()
      });
      alert(`School "${naam}" aangemaakt!`);
      render();
    };

    containerEl.querySelector('#addAdminForm').onsubmit = async (e) => {
      e.preventDefault();
      const uid = containerEl.querySelector('#admUid').value.trim();
      await setDoc(doc(db, 'gebruikers', uid), {
        uid,
        naam: containerEl.querySelector('#admNaam').value.trim(),
        email: containerEl.querySelector('#admEmail').value.trim(),
        schoolId: containerEl.querySelector('#admSchool').value,
        rol: containerEl.querySelector('#admRol').value
      });
      alert('Gebruiker succesvol gekoppeld aan de school!');
      e.target.reset();
    };

    containerEl.querySelectorAll('[data-del-school]').forEach(btn => {
      btn.onclick = async () => {
        if (confirm(`Let op: verwijder school "${btn.dataset.delSchool}" uit het overzicht?`)) {
          await deleteDoc(doc(db, 'schools', btn.dataset.delSchool));
          render();
        }
      };
    });
  }
  render();
}
