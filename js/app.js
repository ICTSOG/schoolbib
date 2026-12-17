let visibleLimit = 60; // Toon eerst 60 boeken voor razendsnelle laadtijd

// In renderBooks():
const fullList = getFilteredBooks();
const list = fullList.slice(0, visibleLimit);
$('resultsCount').textContent = `${list.length} van ${fullList.length} boeken getoond`;

// ... bestaande HTML-opbouw voor 'list' ...

// Voeg onderaan de grid/list een "Toon meer boeken"-knop toe:
if (fullList.length > visibleLimit) {
  container.insertAdjacentHTML('afterend', `
    <div id="loadMoreWrap" style="text-align:center;margin:20px 0;">
      <button id="btnLoadMore" class="btn btn-outline btn-lg">Toon nog 60 boeken (${fullList.length - visibleLimit} over)</button>
    </div>
  `);
  document.getElementById('btnLoadMore').onclick = () => {
    visibleLimit += 60;
    document.getElementById('loadMoreWrap')?.remove();
    renderBooks();
  };
}
