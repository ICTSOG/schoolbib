export async function lookupBookByIsbn(rawIsbn) {
  const isbn = rawIsbn.replace(/[^0-9Xx]/g, '');
  if (!isbn) throw new Error('Vul een geldig ISBN in.');

  // 1. Eerste poging: Open Library
  try {
    const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    const data = await res.json();
    const book = data[`ISBN:${isbn}`];
    if (book && book.title) {
      return {
        bron: 'Open Library',
        titel: book.title || '',
        auteur: (book.authors || []).map(a => a.name).join(', '),
        uitgever: (book.publishers || []).map(p => p.name).join(', '),
        samenvatting: typeof book.notes === 'string' ? book.notes : (book.excerpts?.[0]?.text || ''),
        coverUrl: book.cover?.medium || book.cover?.large || ''
      };
    }
  } catch (e) { /* ga door naar Google Books */ }

  // 2. Terugval: Google Books API
  const gRes = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
  const gData = await gRes.json();
  const info = gData.items?.[0]?.volumeInfo;
  if (info) {
    return {
      bron: 'Google Books',
      titel: info.title || '',
      auteur: (info.authors || []).join(', '),
      uitgever: info.publisher || '',
      samenvatting: info.description || '',
      coverUrl: (info.imageLinks?.thumbnail || '').replace('http://', 'https://')
    };
  }

  return null;
}
