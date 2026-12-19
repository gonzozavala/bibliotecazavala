import { WEB3FORMS_ACCESS_KEY, CONTACT_ENDPOINT } from './config.js';

const $ = (selector) => document.querySelector(selector);

const ui = {
  libraryStatus: $('#library-status'), librarySearch: $('#library-search'), libraryAvailable: $('#library-available'),
  libraryError: $('#library-error'), libraryBody: $('#library-body'), inventoryStatus: $('#inventory-status'),
  inventoryType: $('#inventory-type'), inventoryError: $('#inventory-error'), inventoryGrid: $('#inventory-grid'),
  inventoryEmpty: $('#inventory-empty'),
};
const library = { rows: [], emptyRow: null, sort: { key: null, dir: 'asc' } };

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

function buildInquiryText(book) {
  const lines = [
    'Hola, me interesa este libro:',
    `Título: ${book.title}`,
    `Autor(es): ${book.authors.join(', ')}`,
  ];
  if (book.year !== null) lines.push(`Año: ${book.year}`);
  lines.push(`Editorial: ${book.publisher}`, `ID: ${book.id}`);
  return lines.join('\n');
}

function createBookDialog() {
  const dialog = el('dialog', 'book-dialog');
  const media = el('div', 'dialog-media');
  const close = el('button', 'dialog-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Cerrar');
  const stage = el('div', 'dialog-stage');
  const prev = el('button', 'carousel-btn', '‹');
  const next = el('button', 'carousel-btn', '›');
  prev.type = next.type = 'button';
  prev.setAttribute('aria-label', 'Imagen anterior');
  next.setAttribute('aria-label', 'Imagen siguiente');
  const counter = el('span', 'carousel-counter');
  const controls = el('div', 'carousel-controls');
  controls.append(prev, counter, next);
  media.append(close, stage, controls);
  const details = el('dl', 'dialog-details');
  const footer = el('div', 'dialog-footer');
  const inquire = el('button', 'inquire-btn', 'Me interesa');
  inquire.type = 'button';
  footer.append(inquire);

  const field = (text, control) => {
    const label = el('label', 'field');
    label.append(el('span', '', text), control);
    return label;
  };
  const nombre = Object.assign(el('input'), { name: 'nombre', required: true, maxLength: 100, autocomplete: 'name' });
  const contacto = Object.assign(el('input'), { name: 'contacto', required: true, maxLength: 100, placeholder: 'mail o celular' });
  const mensaje = Object.assign(el('textarea'), { name: 'mensaje', required: true, maxLength: 1200 });
  const botcheck = Object.assign(el('input', 'hp'), { type: 'checkbox', name: 'botcheck', tabIndex: -1, autocomplete: 'off' });
  const back = el('button', 'back-btn', 'Volver');
  back.type = 'button';
  const submit = el('button', 'inquire-btn', 'Enviar consulta');
  submit.type = 'submit';
  const actions = el('div', 'form-actions');
  actions.append(back, submit);
  const form = el('form', 'inquiry-form');
  form.noValidate = true;
  form.append(field('Nombre', nombre), field('Contacto', contacto), field('Mensaje', mensaje), botcheck, actions);
  const status = el('div', 'form-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const formView = el('div', 'dialog-form-view');
  formView.hidden = true;
  formView.append(form, status);

  dialog.append(media, details, footer, formView);
  document.body.append(dialog);
  return { dialog, close, stage, controls, prev, next, counter, details, footer, inquire, form, formView, nombre, contacto, mensaje, botcheck, back, submit, status, requestId: 0, submitting: false };
}

const bookDialog = createBookDialog();

function createDialogImage(src, alt, loader) {
  const image = Object.assign(document.createElement('img'), { src, alt, width: 1200, height: 1600, loading: 'eager', decoding: 'async' });
  image.addEventListener('load', () => { image.classList.add('is-loaded'); loader.hidden = true; }, { once: true });
  image.addEventListener('error', () => { image.remove(); loader.hidden = true; }, { once: true });
  return image;
}

function resetInquiry() {
  bookDialog.requestId += 1;
  bookDialog.submitting = false;
  bookDialog.form.hidden = false;
  bookDialog.submit.disabled = false;
  bookDialog.nombre.value = '';
  bookDialog.contacto.value = '';
  bookDialog.mensaje.value = '';
  bookDialog.botcheck.checked = false;
  bookDialog.status.replaceChildren();
}

function showDialogDetails() {
  bookDialog.formView.hidden = true;
  bookDialog.details.hidden = false;
  bookDialog.footer.hidden = false;
  resetInquiry();
}

function showInquiryForm() {
  resetInquiry();
  bookDialog.details.hidden = true;
  bookDialog.footer.hidden = true;
  bookDialog.formView.hidden = false;
  bookDialog.mensaje.value = buildInquiryText(bookDialog.book);
  bookDialog.nombre.focus();
}

function showInquirySuccess() {
  const close = el('button', 'inquire-btn', 'Cerrar');
  close.type = 'button';
  close.addEventListener('click', closeBookDialog);
  bookDialog.form.hidden = true;
  bookDialog.status.replaceChildren(el('p', 'form-success', '¡Gracias! Te vamos a contactar.'), close);
}

async function submitInquiry(event) {
  event.preventDefault();
  if (bookDialog.submitting) return;
  if (bookDialog.botcheck.checked) {
    showInquirySuccess();
    return;
  }
  const nombre = bookDialog.nombre.value.trim();
  const contacto = bookDialog.contacto.value.trim();
  const mensaje = bookDialog.mensaje.value.trim();
  bookDialog.nombre.value = nombre;
  bookDialog.contacto.value = contacto;
  bookDialog.mensaje.value = mensaje;
  if (!nombre || !contacto || !mensaje) {
    bookDialog.form.reportValidity();
    return;
  }
  bookDialog.status.replaceChildren();
  if (!WEB3FORMS_ACCESS_KEY || !CONTACT_ENDPOINT) {
    bookDialog.status.textContent = 'formulario no configurado';
    return;
  }
  const book = bookDialog.book;
  const requestId = ++bookDialog.requestId;
  bookDialog.submitting = true;
  bookDialog.submit.disabled = true;
  try {
    const response = await fetch(CONTACT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: WEB3FORMS_ACCESS_KEY,
        subject: `Consulta por libro: ${book.title}`,
        from_name: 'Biblioteca HRZ',
        nombre, contacto, mensaje, libroId: book.id, botcheck: '',
      }),
    });
    const data = await response.json();
    if (!response.ok || data.success !== true) throw new Error('Web3Forms submission failed');
    if (bookDialog.requestId === requestId) showInquirySuccess();
  } catch (error) {
    if (bookDialog.requestId === requestId) bookDialog.status.textContent = 'No se pudo enviar. Probá de nuevo.';
  } finally {
    if (bookDialog.requestId === requestId) {
      bookDialog.submitting = false;
      bookDialog.submit.disabled = false;
    }
  }
}

function renderDialogImage(book) {
  const total = book.images.length;
  const alt = book.authors.length ? `${book.title} — ${book.authors.join(', ')}` : book.title;
  const src = total ? book.images[bookDialog.index].replace('-480', '-1200') : null;
  if (!src) bookDialog.stage.replaceChildren(createPlaceholder());
  else {
    const loader = Object.assign(el('img', 'loading-element'), { src: 'assets/img/loading/loading-element.gif', alt: '', width: 56, height: 56 });
    loader.setAttribute('aria-hidden', 'true');
    const photo = createDialogImage(src, alt, loader);
    bookDialog.stage.replaceChildren(photo, loader);
    if (photo.complete) loader.hidden = true;
  }
  bookDialog.controls.hidden = total < 2;
  bookDialog.counter.textContent = total ? `${bookDialog.index + 1} / ${total}` : '';
  bookDialog.prev.disabled = bookDialog.index === 0;
  bookDialog.next.disabled = bookDialog.index === total - 1;
}

function openBookDialog(book, trigger) {
  bookDialog.book = book;
  bookDialog.index = 0;
  bookDialog.opener = trigger;
  showDialogDetails();
  const fields = [
    ['Título', book.title],
    ['Autores', book.authors.join(', ')],
    ['Año', book.year ?? '—'],
    ['Editorial', book.publisher],
    ['Disponibilidad', book.isAvailable ? 'Disponible' : 'No disponible'],
  ];
  if (book.additionalInfo) fields.push(['Observaciones', book.additionalInfo]);
  const list = document.createDocumentFragment();
  fields.forEach(([label, value]) => list.append(el('dt', '', label), el('dd', '', String(value))));
  bookDialog.details.replaceChildren(list);
  bookDialog.inquire.onclick = showInquiryForm;
  renderDialogImage(book);
  bookDialog.dialog.showModal();
}

function moveCarousel(step) {
  const book = bookDialog.book;
  if (!book || book.images.length < 2) return;
  const index = bookDialog.index + step;
  if (index < 0 || index >= book.images.length) return;
  bookDialog.index = index;
  renderDialogImage(book);
}

function closeBookDialog() {
  bookDialog.dialog.close();
  bookDialog.opener?.focus();
}

bookDialog.close.addEventListener('click', closeBookDialog);
bookDialog.dialog.addEventListener('click', (event) => {
  if (event.target === bookDialog.dialog) closeBookDialog();
});
bookDialog.dialog.addEventListener('close', () => {
  showDialogDetails();
  bookDialog.opener?.focus();
});
bookDialog.form.addEventListener('submit', submitInquiry);
bookDialog.back.addEventListener('click', () => {
  showDialogDetails();
  bookDialog.inquire.focus();
});
bookDialog.prev.addEventListener('click', () => moveCarousel(-1));
bookDialog.next.addEventListener('click', () => moveCarousel(1));
bookDialog.dialog.addEventListener('keydown', (event) => {
  if (!bookDialog.book || bookDialog.book.images.length < 2) return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveCarousel(-1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); moveCarousel(1); }
});

function createBookRow(book) {
  const alt = book.authors.length ? `${book.title} — ${book.authors.join(', ')}` : book.title;
  const cover = el('div', 'book-cover');
  cover.append(book.images.length ? createImage(book.images[0], alt, 64, 96) : createPlaceholder());
  const coverCell = el('td', 'cell-cover');
  coverCell.append(cover);

  const titleCell = el('th', 'cell-title');
  titleCell.scope = 'row';
  const titleButton = el('button', 'book-title', book.title);
  titleButton.type = 'button';
  titleCell.append(titleButton);

  const availability = el('td');
  availability.append(availabilityBadge(book.isAvailable));
  const row = el('tr', 'book-row');
  row.append(coverCell, titleCell, el('td', 'book-authors', book.authors.join(', ')), el('td', 'book-year', book.year ?? '—'), el('td', 'book-publisher', book.publisher), availability);
  row.addEventListener('click', () => openBookDialog(book, titleButton));
  return { book, row, haystack: normalizeText(`${book.title} ${book.authors.join(' ')}`) };
}

function compareBooks(a, b, key, direction) {
  let result;
  if (key === 'year' && (a.year === null || b.year === null)) {
    result = a.year === b.year ? 0 : a.year === null ? 1 : -1;
  } else {
    if (key === 'year') result = a.year - b.year;
    else {
      const left = key === 'authors' ? a.authors.join(', ') : a[key];
      const right = key === 'authors' ? b.authors.join(', ') : b[key];
      result = left.localeCompare(right, 'es', { sensitivity: 'base' });
    }
    if (direction === 'desc') result = -result;
  }
  return result || a.id - b.id;
}

function sortLibrary(key) {
  const sort = library.sort;
  if (sort.key === key) sort.dir = sort.dir === 'asc' ? 'desc' : 'asc';
  else { sort.key = key; sort.dir = 'asc'; }
  library.rows.sort((a, b) => compareBooks(a.book, b.book, sort.key, sort.dir));
  const fragment = document.createDocumentFragment();
  library.rows.forEach(({ row }) => fragment.append(row));
  fragment.append(library.emptyRow);
  for (const th of document.querySelectorAll('th[data-sort]')) {
    const active = th.dataset.sort === sort.key;
    if (active) th.setAttribute('aria-sort', sort.dir === 'asc' ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
    th.querySelector('.sort-arrow').textContent = active ? (sort.dir === 'asc' ? '▲' : '▼') : '';
  }
  ui.libraryBody.replaceChildren(fragment);
  applyLibraryFilters();
}

function renderLibrary(books) {
  const fragment = document.createDocumentFragment();
  const rows = [...books].sort((a, b) => a.id - b.id).map((book) => {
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
  library.sort = { key: null, dir: 'asc' };
  sortLibrary('title');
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
  for (const th of document.querySelectorAll('th[data-sort]')) {
    th.querySelector('.sort-btn').addEventListener('click', () => sortLibrary(th.dataset.sort));
  }
  ui.inventoryType.addEventListener('change', applyInventoryFilter);
  ui.libraryStatus.textContent = 'Cargando biblioteca…';
  ui.inventoryStatus.textContent = 'Cargando inventario…';

  const [booksResult, itemsResult] = await Promise.all([loadCatalog('data/biblioteca.json'), loadCatalog('data/inventario.json')]);
  try {
    mount(booksResult, ui.libraryError, ui.libraryStatus, 'No se pudo cargar la biblioteca. Recarga la página o inténtalo de nuevo más tarde.', (books) => {
      renderLibrary(books);
      applyLibraryFilters();
    });
    mount(itemsResult, ui.inventoryError, ui.inventoryStatus, 'No se pudo cargar el inventario. Recarga la página o inténtalo de nuevo más tarde.', (items) => {
      renderInventory(items);
      applyInventoryFilter();
    });
  } finally {
    $('#loading')?.remove();
    $('main').removeAttribute('aria-busy');
  }
}

init();
