import { fetchLoans } from './db.js';

export function setupRemindersUI(schoolId, containerEl) {
  async function render() {
    const loans = await fetchLoans(schoolId);
    const now = new Date();
    const soon = new Date();
    soon.setDate(now.getDate() + 3);

    const active = loans.filter(l => l.type === 'uitlening' && l.status === 'actief');
    const enriched = active.map(l => {
      const due = l.vervalDatum?.toDate ? l.vervalDatum.toDate() : null;
      let status = 'ok';
      if (due && due < now) status = 'late';
      else if (due && due <= soon) status = 'soon';
      return { ...l, due, remStatus: status };
    }).filter(l => l.remStatus !== 'ok');

    const classes = [...new Set(enriched.map(l => l.leerlingKlas).filter(Boolean))].sort();

    containerEl.innerHTML = `
      <div class="toolbar">
        <div class="search-row">
          <select id="remClass"><option value="">Alle klassen (${enriched.length} meldingen)</option>
            ${classes.map(c => `<option value="${c}">Klas ${c}</option>`).join('')}
          </select>
          <button id="btnPrintRem" class="btn btn-primary">🖨️ Print herinneringslijst</button>
          <button id="btnMailRem" class="btn btn-outline">✉️ Open e-mail voor leerkracht</button>
        </div>
      </div>
      <div id="remList" class="books-list"></div>
    `;

    const getFiltered = () => {
      const cls = containerEl.querySelector('#remClass').value;
      return enriched.filter(l => !cls || l.leerlingKlas === cls)
        .sort((a, b) => (a.leerlingKlas + a.leerlingNaam).localeCompare(b.leerlingKlas + b.leerlingNaam));
    };

    const draw = () => {
      const list = getFiltered();
      containerEl.querySelector('#remList').innerHTML = list.map(l => `
        <div class="list-row" style="grid-template-columns:80px 1.2fr 1.4fr 0.8fr;">
          <span class="badge ${l.remStatus === 'late' ? 'badge-out' : 'badge-avi'}">${l.remStatus === 'late' ? 'Te laat' : 'Bijna'}</span>
          <strong>${l.leerlingNaam} (${l.leerlingKlas})</strong>
          <span>${l.boekTitel}</span>
          <small>Vervalt: ${l.due ? l.due.toLocaleDateString('nl-BE') : '-'}</small>
        </div>`).join('') || '<p class="stats-line">🎉 Alles is op tijd! Geen te late of bijna vervallende boeken.</p>';
    };

    containerEl.querySelector('#remClass').onchange = draw;
    containerEl.querySelector('#btnPrintRem').onclick = () => {
      const list = getFiltered();
      if (!list.length) return alert('Niets om te printen.');
      const win = window.open('', '_blank');
      win.document.write(`<html><head><title>Herinneringslijst</title><style>body{font-family:sans-serif;padding:20px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #ccc;padding:8px;text-align:left;}</style></head><body>`);
      win.document.write(`<h2>Herinneringslijst schoolbibliotheek (${new Date().toLocaleDateString('nl-BE')})</h2>`);
      win.document.write(`<table><tr><th>Klas</th><th>Leerling</th><th>Boek</th><th>Vervaldatum</th><th>Status</th></tr>` +
        list.map(l => `<tr><td>${l.leerlingKlas}</td><td>${l.leerlingNaam}</td><td>${l.boekTitel}</td><td>${l.due?.toLocaleDateString('nl-BE') || '-'}</td><td>${l.remStatus === 'late' ? 'TE LAAT' : 'Binnenkort'}</td></tr>`).join('') +
        `</table></body></html>`);
      win.document.close();
      win.print();
    };

    containerEl.querySelector('#btnMailRem').onclick = () => {
      const list = getFiltered();
      if (!list.length) return alert('Geen herinneringen geselecteerd.');
      const body = list.map(l => `- ${l.leerlingKlas} ${l.leerlingNaam}: "${l.boekTitel}" (vervalt ${l.due?.toLocaleDateString('nl-BE') || '-'})`).join('\n');
      window.location.href = `mailto:?subject=${encodeURIComponent('Herinnering schoolbibliotheek')}&body=${encodeURIComponent('Beste collega,\n\nDeze leerlingen hebben een boek dat bijna vervalt of te laat is:\n\n' + body + '\n\nMet vriendelijke groeten,\nDe schoolbibliotheek')}`;
    };

    draw();
  }
  render();
}
