export function parseSpreadsheet(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        if (!rows.length) {
          reject(new Error('Het bestand is leeg.'));
          return;
        }
        resolve({ headers: Object.keys(rows[0]), rows });
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });
}

export function validateImportRows(rows, mapping, existingBooks) {
  const existingIsbns = new Set(existingBooks.map(b => (b.isbn || '').replace(/[^0-9Xx]/g, '')).filter(Boolean));
  const existingTitles = new Set(existingBooks.map(b => `${(b.titel || '').toLowerCase()}|${(b.auteur || '').toLowerCase()}`));

  const results = [];
  const seenInFile = new Set();

  for (const row of rows) {
    const book = {
      titel: String(row[mapping.titel] || '').trim(),
      auteur: String(row[mapping.auteur] || '').trim(),
      isbn: String(row[mapping.isbn] || '').trim(),
      uitgever: String(row[mapping.uitgever] || '').trim(),
      genre: String(row[mapping.genre] || '').trim(),
      thema: String(row[mapping.thema] || '').trim(),
      aviNiveau: String(row[mapping.aviNiveau] || '').trim(),
      standplaats: String(row[mapping.standplaats] || '').trim(),
      aantalExemplaren: Math.max(1, parseInt(row[mapping.aantalExemplaren] || 1, 10) || 1),
      samenvatting: String(row[mapping.samenvatting] || '').trim(),
      coverUrl: String(row[mapping.coverUrl] || '').trim(),
      beoordeling: 0,
      notities: '',
      trefwoorden: [],
      extraVelden: {}
    };

    const cleanIsbn = book.isbn.replace(/[^0-9Xx]/g, '');
    const titleKey = `${book.titel.toLowerCase()}|${book.auteur.toLowerCase()}`;
    let status = 'ok';
    let reden = 'Klaar om te importeren';

    if (!book.titel || !book.auteur) {
      status = 'err';
      reden = 'Titel of auteur ontbreekt';
    } else if ((cleanIsbn && existingIsbns.has(cleanIsbn)) || existingTitles.has(titleKey)) {
      status = 'dup';
      reden = 'Bestaat al in bibliotheek';
    } else if ((cleanIsbn && seenInFile.has(cleanIsbn)) || seenInFile.has(titleKey)) {
      status = 'dup';
      reden = 'Dubbel in dit Excel-bestand';
    }

    if (cleanIsbn) seenInFile.add(cleanIsbn);
    seenInFile.add(titleKey);
    results.push({ book, status, reden });
  }
  return results;
}
