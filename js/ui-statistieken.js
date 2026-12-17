import { fetchBooks, fetchLoans } from './db.js';

export function setupStatsUI(schoolId, containerEl) {
  async function render() {
    const [books, loans] = await Promise.all([fetchBooks(schoolId), fetchLoans(schoolId)]);
    const onlyLoans = loans.filter(l => l.type === 'uitlening');

    const topBooks = [...books].sort((a, b) => (b.keerGelezen || 0) - (a.keerGelezen || 0)).slice(0, 5);
    const neverRead = books.filter(b => !(b.keerGelezen || 0));

    const classCounts = {};
    const studentCounts = {};
    const monthCounts = {};
    onlyLoans.forEach(l => {
      if (l.leerlingKlas) classCounts[l.leerlingKlas] = (classCounts[l.leerlingKlas] || 0) + 1;
      const sKey = `${l.leerlingNaam} (${l.leerlingKlas})`;
      studentCounts[sKey] = (studentCounts[sKey] || 0) + 1;
      if (l.startDatum?.toDate) {
        const d = l.startDatum.toDate();
        const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        monthCounts[m] = (monthCounts[m] || 0) + 1;
      }
    });

    const topClasses = Object.entries(classCounts).sort((a, b) => b[1] - a[1]);
    const topStudents = Object.entries(studentCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const monthsSorted = Object.keys(monthCounts).sort();

    containerEl.innerHTML = `
      <div class="toolbar">
        <div class="search-row" style="justify-content:space-between;align-items:center;">
          <h3 style="margin:0;">📊 Statistieken (${onlyLoans.length} uitleningen • ${books.length} boeken)</h3>
          <button id="btnExportStats" class="btn btn-primary">📥 Exporteer naar Excel</button>
        </div>
      </div>

      <div class="form-grid" style="margin-bottom:20px;">
        <div class="toolbar">
          <h4 style="margin:0 0 10px;">Uitleningen per maand</h4>
          <canvas id="chartMonths" height="180"></canvas>
        </div>
        <div class="toolbar">
          <h4 style="margin:0 0 10px;">Actiefste klassen</h4>
          <canvas id="chartClasses" height="180"></canvas>
        </div>
      </div>

      <div class="form-grid">
        <div class="toolbar">
          <h4>🏆 Meest gelezen boeken</h4>
          <ol>${topBooks.map(b => `<li>${b.titel} <strong>(${b.keerGelezen || 0}×)</strong></li>`).join('')}</ol>
        </div>
        <div class="toolbar">
          <h4>⭐ Actiefste leerlingen</h4>
          <ol>${topStudents.map(([name, cnt]) => `<li>${name} <strong>(${cnt}×)</strong></li>`).join('')}</ol>
        </div>
      </div>

      <div class="toolbar" style="margin-top:16px;">
        <h4>💤 Boeken die nog nooit uitgeleend werden (${neverRead.length})</h4>
        <p class="stats-line">${neverRead.slice(0, 20).map(b => b.titel).join(', ') || 'Alle boeken zijn al eens geleend!'}</p>
      </div>
    `;

    if (window.Chart) {
      new Chart(containerEl.querySelector('#chartMonths'), {
        type: 'bar',
        data: { labels: monthsSorted, datasets: [{ label: 'Uitleningen', data: monthsSorted.map(m => monthCounts[m]), backgroundColor: '#2563eb' }] }
      });
      new Chart(containerEl.querySelector('#chartClasses'), {
        type: 'doughnut',
        data: { labels: topClasses.map(c => c[0]), datasets: [{ data: topClasses.map(c => c[1]), backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed'] }] }
      });
    }

    containerEl.querySelector('#btnExportStats').onclick = () => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topBooks.map(b => ({ Titel: b.titel, Auteur: b.auteur, Gelezen: b.keerGelezen || 0 }))), 'Top boeken');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topClasses.map(([Klas, Aantal]) => ({ Klas, Aantal }))), 'Klassen');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(neverRead.map(b => ({ Titel: b.titel, Auteur: b.auteur, Standplaats: b.standplaats }))), 'Nooit uitgeleend');
      XLSX.writeFile(wb, `statistieken-schoolbib-${new Date().toISOString().slice(0,10)}.xlsx`);
    };
  }
  render();
}
