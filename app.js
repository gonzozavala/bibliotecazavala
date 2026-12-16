const $ = (selector) => document.querySelector(selector);

const ui = {
  libraryStatus: $('#library-status'), librarySearch: $('#library-search'), libraryAvailable: $('#library-available'),
  libraryError: $('#library-error'), libraryBody: $('#library-body'), inventoryStatus: $('#inventory-status'),
  inventoryType: $('#inventory-type'), inventoryError: $('#inventory-error'), inventoryGrid: $('#inventory-grid'),
  inventoryEmpty: $('#inventory-empty'),
};
const library = { rows: [], emptyRow: null };

function el(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function normalizeText(value) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}

function formatPrice(value) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);
}

function createImage(src, alt, width, height) {
  const image = Object.assign(document.createElement('img'), { src, alt, width, height, loading: 'lazy', decoding: 'async' });
  image.addEventListener('error', () => image.replaceWith(createPlaceholder()), { once: true });
  return image;
}

function createPlaceholder() {
  const placeholder = el('div', 'placeholder');
  placeholder.setAttribute('role', 'img');
  placeholder.setAttribute('aria-label', 'Sin imagen');
  return placeholder;
}

function createBadge(text, variant) {
  return el('span', `badge badge--${variant}`, text);
}

function availabilityBadge(isAvailable) {
  return createBadge(isAvailable ? 'Disponible' : 'No disponible', isAvailable ? 'yes' : 'no');
}

function createBookRow(book) {
  const alt = book.authors.length ? `${book.title} — ${book.authors.join(', ')}` : book.title;
  const cover = el('div', 'book-cover');
  cover.append(book.images.length ? createImage(book.images[0], alt, 64, 96) : createPlaceholder());
  const coverCell = el('td', 'cell-cover');
  coverCell.append(cover);

  const titleCell = el('th', 'cell-title');
  titleCell.scope = 'row';
  titleCell.append(el('span', 'book-title', book.title));
  const extra = el('div', 'book-extra');
  extra.append(el('p', '', book.additionalInfo || 'Sin información adicional.'));
  if (book.images.length) {
    const gallery = el('div', 'gallery');
    book.images.forEach((src) => gallery.append(createImage(src.replace('-480', '-1200'), alt, 56, 84)));
    extra.append(gallery);
  }
  const details = el('details');
  details.append(el('summary', '', 'Más información'), extra);
  titleCell.append(details);

  const availability = el('td');
  availability.append(availabilityBadge(book.isAvailable));
  const row = el('tr');
  row.append(coverCell, titleCell, el('td', 'book-authors', book.authors.join(', ')), el('td', 'book-year', book.year ?? '—'), el('td', 'book-publisher', book.publisher), availability);
  return { book, row, haystack: normalizeText(`${book.title} ${book.authors.join(' ')}`) };
}

function renderLibrary(books) {
  const fragment = document.createDocumentFragment();
  const rows = books.map((book) => {
    const entry = createBookRow(book);
    fragment.append(entry.row);
    return entry;
  });
  const emptyRow = el('tr');
  const emptyCell = el('td', 'empty-cell', 'No se encontraron libros con esos filtros.');
  emptyCell.colSpan = 6;
  emptyRow.append(emptyCell);
  emptyRow.hidden = true;
  fragment.append(emptyRow);

  ui.libraryBody.replaceChildren(fragment);
  library.rows = rows;
  library.emptyRow = emptyRow;
  ui.librarySearch.disabled = false;
  ui.libraryAvailable.disabled = false;
}

function applyLibraryFilters() {
  const terms = normalizeText(ui.librarySearch.value).split(/\s+/).filter(Boolean);
  const onlyAvailable = ui.libraryAvailable.checked;
  let visible = 0;
  for (const { book, row, haystack } of library.rows) {
    const matches = (!onlyAvailable || book.isAvailable) && terms.every((term) => haystack.includes(term));
    row.hidden = !matches;
    if (matches) visible += 1;
  }
  const total = library.rows.length;
  ui.libraryStatus.textContent = `${visible} de ${total} ${total === 1 ? 'libro' : 'libros'}`;
  library.emptyRow.hidden = visible > 0;
}

function createInventoryCard(item) {
  const media = el('div', 'card-media');
  media.append(item.images.length ? createImage(item.images[0], item.name, 480, 320) : createPlaceholder());
  const footer = el('div', 'card-footer');
  if (item.price !== null) footer.append(el('span', 'price', formatPrice(item.price)));
  footer.append(availabilityBadge(item.isAvailable));
  const body = el('div', 'card-body');
  body.append(el('h3', '', item.name), createBadge(item.type, 'type'), el('p', 'card-description', item.description), footer);
  const card = el('article', 'card');
  card.dataset.type = item.type;
  card.append(media, body);
  return card;
}

function renderInventory(items) {
  const cards = document.createDocumentFragment();
  for (const item of items) cards.append(createInventoryCard(item));
  const types = [...new Set(items.map((item) => item.type))].sort((a, b) => a.localeCompare(b, 'es'));
  const options = document.createDocumentFragment();
  for (const type of types) {
    const option = el('option', '', type);
    option.value = type;
    options.append(option);
  }
  ui.inventoryGrid.replaceChildren(cards);
  ui.inventoryType.append(options);
  ui.inventoryType.disabled = false;
}

function applyInventoryFilter() {
  const selectedType = ui.inventoryType.value;
  const cards = [...ui.inventoryGrid.querySelectorAll('.card')];
  let visible = 0;
  for (const card of cards) {
    const matches = !selectedType || card.dataset.type === selectedType;
    card.hidden = !matches;
    if (matches) visible += 1;
  }
  const total = cards.length;
  const count = selectedType ? `${visible} de ${total}` : `${total}`;
  ui.inventoryStatus.textContent = `${count} ${total === 1 ? 'artículo' : 'artículos'}`;
  ui.inventoryEmpty.hidden = visible > 0;
}

async function loadCatalog(url) {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Expected a JSON array');
    return { data, error: null };
  } catch (error) {
    console.error(`Could not load ${url}`, error);
    return { data: null, error };
  }
}

function mount(result, errorElement, statusElement, message, render) {
  if (!result.error) {
    try {
      render(result.data);
      return;
    } catch (error) {
      console.error(message, error);
    }
  }
  statusElement.textContent = '';
  errorElement.textContent = message;
  errorElement.hidden = false;
}

async function init() {
  ui.librarySearch.addEventListener('input', applyLibraryFilters);
  ui.libraryAvailable.addEventListener('change', applyLibraryFilters);
  ui.inventoryType.addEventListener('change', applyInventoryFilter);
  ui.libraryStatus.textContent = 'Cargando biblioteca…';
  ui.inventoryStatus.textContent = 'Cargando inventario…';

  const [booksResult, itemsResult] = await Promise.all([loadCatalog('data/biblioteca.json'), loadCatalog('data/inventario.json')]);
  mount(booksResult, ui.libraryError, ui.libraryStatus, 'No se pudo cargar la biblioteca. Recarga la página o inténtalo de nuevo más tarde.', (books) => {
    renderLibrary(books);
    applyLibraryFilters();
  });
  mount(itemsResult, ui.inventoryError, ui.inventoryStatus, 'No se pudo cargar el inventario. Recarga la página o inténtalo de nuevo más tarde.', (items) => {
    renderInventory(items);
    applyInventoryFilter();
  });
}

init();
