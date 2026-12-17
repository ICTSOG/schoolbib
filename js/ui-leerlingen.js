import { fetchStudents, saveStudent, removeStudent, bulkImportStudents, fetchLoansByStudent } from './db.js';
import { parseSpreadsheet } from './import-excel.js';

export function setupStudentsUI(schoolId, containerEl) {
  let students = [];

  async function render() {
    students = await fetchStudents(schoolId);
    const classes = [...new Set(students.map(s => s.klas).filter(Boolean))].sort();

    containerEl.innerHTML = `
      <div class="toolbar">
        <div class="search-row">
          <select id="stuClassFilter"><option value="">Alle klassen (${students.length})</option>
            ${classes.map(c => `<option value="${c}">Klas ${c}</option>`).join('')}
          </select>
          <button id="btnAddStu" class="btn btn-primary">➕ Leerling toevoegen</button>
          <button id="btnImpStu" class="btn btn-outline">📥 Excel-import</button>
          <button id="btnPrintCards" class="btn btn-outline">🖨️ Print QR-pasjes (PDF)</button>
        </div>
      </div>
      <div id="stuList" class="books-list"></div>
      <input type="file" id="stuImportFile" accept=".xlsx,.xls,.csv" hidden>
    `;

    const drawList = () => {
      const cls = containerEl.querySelector('#stuClassFilter').value;
      const list = students.filter(s => !cls || s.klas === cls).sort((a, b) => (a.klas + a.naam).localeCompare(b.klas + b.naam));
      containerEl.querySelector('#stuList').innerHTML = list.map(s => `
        <div class="list-row" style="grid-template-columns:80px 1.2fr 1fr auto;">
          <span class="badge badge-avi">${s.klas}</span>
          <div><strong>${s.naam}</strong><br><small>ID: ${s.leerlingId}</small></div>
          <small style="color:var(--muted)">Code: ${s.qrCode}</small>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-outline" data-hist="${s.id}">📜 Historiek</button>
            <button class="btn btn-outline" data-card="${s.id}">🖨️</button>
            <button class="btn btn-danger" data-del="${s.id}">🗑️</button>
          </div>
        </div>`).join('') || '<p class="stats-line">Nog geen leerlingen toegevoegd.</p>';

      containerEl.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        if (confirm('Leerling verwijderen?')) { await removeStudent(schoolId, b.dataset.del); render(); }
      });
      containerEl.querySelectorAll('[data-card]').forEach(b => b.onclick = () => {
        const s = students.find(x => x.id === b.dataset.card);
        exportCardsPdf(schoolId, [s]);
      });
      containerEl.querySelectorAll('[data-hist]').forEach(b => b.onclick = async () => {
        const s = students.find(x => x.id === b.dataset.hist);
        const loans = await fetchLoansByStudent(schoolId, s.id);
        alert(loans.length
          ? `Historiek van ${s.naam}:\n` + loans.map(l => `- ${l.boekTitel} (${l.type}, ${l.status})`).join('\n')
          : `${s.naam} heeft nog geen uitleenhistoriek.`);
      });
    };

    containerEl.querySelector('#stuClassFilter').onchange = drawList;
    containerEl.querySelector('#btnAddStu').onclick = async () => {
      const naam = prompt('Naam leerling (bv. Lukas V.):');
      const klas = prompt('Klas (bv. 4A):');
      const leerlingId = prompt('Leerling-ID (bv. 2026-001):', String(Date.now()).slice(-4));
      if (!naam || !klas) return;
      await saveStudent(schoolId, null, { naam, klas, leerlingId });
      render();
    };
    containerEl.querySelector('#btnImpStu').onclick = () => containerEl.querySelector('#stuImportFile').click();
    containerEl.querySelector('#stuImportFile').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const { rows } = await parseSpreadsheet(file);
      const toImport = rows.map(r => ({
        klas: String(r.klas || r.Klas || '').trim(),
        naam: String(r.naam || r.Naam || '').trim(),
        leerlingId: String(r['leerling-ID'] || r.id || r.ID || '').trim()
      })).filter(s => s.naam && s.klas);
      if (!toImport.length) { alert('Geen geldige rijen gevonden (verwachte kolommen: klas, naam, leerling-ID).'); return; }
      if (confirm(`${toImport.length} leerlingen gevonden. Importeren?`)) {
        await bulkImportStudents(schoolId, toImport);
        render();
      }
    };
    containerEl.querySelector('#btnPrintCards').onclick = () => {
      const cls = containerEl.querySelector('#stuClassFilter').value;
      const subset = students.filter(s => !cls || s.klas === cls);
      exportCardsPdf(schoolId, subset);
    };
    drawList();
  }

  async function exportCardsPdf(schoolId, list) {
    if (!list.length) return alert('Geen leerlingen om te printen.');
    const format = prompt('Kies kaartjesformaat: "2x4" (groot, 8 per blad) of "3x6" (klein, 18 per blad)', '2x4') || '2x4';
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const cols = format === '3x6' ? 3 : 2;
    const rows = format === '3x6' ? 6 : 4;
    const cardW = 190 / cols;
    const cardH = 260 / rows;

    let i = 0;
    for (const s of list) {
      if (i > 0 && i % (cols * rows) === 0) pdf.addPage();
      const idx = i % (cols * rows);
      const x = 10 + (idx % cols) * cardW;
      const y = 15 + Math.floor(idx / cols) * cardH;

      pdf.setDrawColor(180);
      pdf.roundedRect(x + 2, y + 2, cardW - 4, cardH - 4, 3, 3);
      pdf.setFontSize(11);
      pdf.text(s.naam, x + 6, y + 10);
      pdf.setFontSize(9);
      pdf.text(`Klas ${s.klas} • ID ${s.leerlingId || '-'}`, x + 6, y + 16);

      // Genereer QR code als afbeelding in geheugen
      const tmp = document.createElement('div');
      new QRCode(tmp, { text: `${schoolId}|${s.qrCode}`, width: 140, height: 140 });
      const img = tmp.querySelector('canvas').toDataURL('image/png');
      const qrSize = Math.min(cardW - 16, cardH - 24);
      pdf.addImage(img, 'PNG', x + (cardW - qrSize) / 2, y + 20, qrSize, qrSize);
      i++;
    }
    pdf.save(`bib-pasjes-${format}.pdf`);
  }

  render();
}
