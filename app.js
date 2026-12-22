import { WEB3FORMS_ACCESS_KEY, CONTACT_ENDPOINT } from './config.js';

const $ = (selector) => document.querySelector(selector);

const ui = {
  libraryStatus: $('#library-status'), librarySearch: $('#library-search'), libraryAvailable: $('#library-available'),
  libraryCategories: $('#library-categories'), libraryCategoryButtons: $('#library-category-buttons'),
  libraryError: $('#library-error'), libraryBody: $('#library-body'), inventoryStatus: $('#inventory-status'),
  inventoryType: $('#inventory-type'), inventoryError: $('#inventory-error'), inventoryGrid: $('#inventory-grid'),
  inventoryEmpty: $('#inventory-empty'), librarySection: $('#biblioteca'), inventorySection: $('#inventario'),
  libraryTitle: $('#library-title'), inventoryTitle: $('#inventory-title'), main: $('#contenido'),
  header: $('.site-header'), headerIntro: $('.header-intro'), heading: $('h1'), headingLink: $('.heading-link'),
  headerGallery: $('.header-gallery'), landingBanner: $('.landing-banner'),
  libraryButton: $('#nav-biblioteca'), inventoryButton: $('#nav-inventario'), contactButton: $('#nav-contacto'),
  loading: $('#loading'),
};
const library = { rows: [], emptyRow: null, category: null, sort: { key: null, dir: 'asc' } };
const view = { current: null };
let catalogsLoaded = false;

const viewTitles = {
  landing: 'Biblioteca Dr. Horacio Raúl Zavala',
  biblioteca: 'Biblioteca — Dr. HRZ',
  inventario: 'Inventario — Dr. HRZ',
};

function viewFromHash() {
  const hash = window.location.hash;
  if (hash === '#biblioteca') return 'biblioteca';
  if (hash === '#inventario') return 'inventario';
  return 'landing';
}

function syncLoading() {
  ui.loading.hidden = catalogsLoaded || view.current === 'landing';
}

function applyView({ focus = false } = {}) {
  const next = viewFromHash();
  if (view.current === next) return;
  view.current = next;
  const onLanding = next === 'landing';
  ui.main.hidden = onLanding;
  ui.librarySection.hidden = next !== 'biblioteca';
  ui.inventorySection.hidden = next !== 'inventario';
  ui.header.classList.toggle('is-compact', !onLanding);
  ui.headerIntro.hidden = !onLanding;
  ui.headerGallery.hidden = !onLanding;
  ui.landingBanner.hidden = !onLanding;
  ui.libraryButton.disabled = next === 'biblioteca';
  ui.inventoryButton.disabled = next === 'inventario';
  document.title = viewTitles[next];
  syncLoading();
  if (focus) {
    const target = onLanding ? ui.heading : next === 'inventario' ? ui.inventoryTitle : ui.libraryTitle;
    target.focus();
    window.scrollTo(0, 0);
  }
}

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

const inventoryTypeSchemes = {
  'Equipamiento Clínico': 'clinical',
  'Instrumental y Estudiantes': 'instrumental',
  'Laboratorio y Taller': 'lab',
  'Colección y Vintage': 'vintage',
};

function createTypeBadge(type) {
  const badge = createBadge(type, 'type');
  const scheme = inventoryTypeSchemes[type];
  if (scheme) badge.classList.add(`badge--type-${scheme}`);
  return badge;
}

const libraryCategorySchemes = {
  'Anestesiología, Farmacología y Urgencias': 'anesthesia',
  'Cirugía Bucal y Maxilofacial': 'surgery',
  'Ciencias Básicas, Radiología y Práctica General': 'basics',
  'Implantología': 'implant',
  'Oclusión y Articulación Temporomandibular': 'occlusion',
  'Odontopediatría y Ortopedia': 'pediatric',
  'Operatoria Dental y Endodoncia': 'operative',
  'Patología y Medicina Bucal': 'pathology',
  'Periodoncia': 'periodontics',
  'Prótesis y Rehabilitación Oral': 'prosthodontics',
};

function createCategoryBadge(category) {
  const badge = createBadge(category, 'category');
  const scheme = libraryCategorySchemes[category];
  if (scheme) badge.classList.add(`badge--category-${scheme}`);
  return badge;
}

function availabilityBadge(isAvailable) {
  return createBadge(isAvailable ? 'Disponible' : 'No disponible', isAvailable ? 'yes' : 'no');
}

function formatItemPrice(value) {
  return value === null ? 'Consultar precio' : formatPrice(value);
}

function buildInquiryText(book) {
  const lines = [
    'Hola, me interesa este libro:',
    `Título: ${book.title}`,
    `Autor(es): ${book.authors.join(', ')}`,
  ];
  if (book.year !== null) lines.push(`Año: ${book.year}`);
  lines.push(`Editorial: ${book.publisher}`);
  return lines.join('\n');
}

function createDetailDialog() {
  const dialog = el('dialog', 'detail-dialog');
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
  media.append(stage, controls);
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
  const contacto = Object.assign(el('input'), { name: 'contacto', required: true, maxLength: 100, placeholder: 'Email y/o celular' });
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
  const formTitle = el('h2', 'dialog-title', 'Contacto');
  formTitle.id = 'dialog-form-title';
  formTitle.hidden = true;
  const formView = el('div', 'dialog-form-view');
  formView.hidden = true;
  formView.append(formTitle, form, status);

  dialog.append(media, close, details, footer, formView);
  document.body.append(dialog);
  return { dialog, media, close, stage, controls, prev, next, counter, details, footer, inquire, formTitle, form, formView, nombre, contacto, mensaje, botcheck, back, submit, status, requestId: 0, submitting: false };
}

const detailDialog = createDetailDialog();

const bookPresenter = {
  kind: 'libro',
  dialogClass: '',
  stageClass: '',
  imageWidth: 1200,
  imageHeight: 1600,
  alt(book) {
    return book.authors.length ? `${book.title} — ${book.authors.join(', ')}` : book.title;
  },
  details(book) {
    const fields = [
      ['Título', book.title],
      ['Autores', book.authors.join(', ')],
      ['Año', book.year ?? '—'],
      ['Editorial', book.publisher],
      ['Categoría', book.category ?? '—'],
      ['Disponibilidad', book.isAvailable ? 'Disponible' : 'No disponible'],
    ];
    if (book.additionalInfo) fields.push(['Observaciones', book.additionalInfo]);
    return fields;
  },
  message: buildInquiryText,
  subject(book) {
    return `Consulta por libro: ${book.title}`;
  },
};

const inventoryPresenter = {
  kind: 'inventario',
  dialogClass: 'detail-dialog--wide',
  stageClass: 'dialog-stage--landscape',
  imageWidth: 1200,
  imageHeight: 675,
  alt(item) {
    return item.name;
  },
  details(item) {
    return [
      ['Nombre', item.name],
      ['Tipo', item.type],
      ['Categoría', item.category],
      ['Descripción', item.description],
      ['Precio', formatItemPrice(item.price)],
      ['Disponibilidad', item.isAvailable ? 'Disponible' : 'No disponible'],
    ];
  },
  message(item) {
    return [
      'Hola, me interesa este artículo:',
      `Nombre: ${item.name}`,
      `Tipo: ${item.type}`,
      `Categoría: ${item.category}`,
      `Descripción: ${item.description}`,
      `Precio: ${formatItemPrice(item.price)}`,
    ].join('\n');
  },
  subject(item) {
    return `Consulta por inventario: ${item.name}`;
  },
};

const contactPresenter = {
  kind: null,
  subject() {
    return 'Consulta - Biblioteca Dr. Horacio Raúl Zavala';
  },
};

function createDialogImage(src, alt, loader, width, height) {
  const image = Object.assign(document.createElement('img'), { src, alt, width, height, loading: 'eager', decoding: 'async' });
  image.addEventListener('load', () => { image.classList.add('is-loaded'); loader.hidden = true; }, { once: true });
  image.addEventListener('error', () => { image.remove(); loader.hidden = true; }, { once: true });
  return image;
}

function resetInquiry() {
  detailDialog.requestId += 1;
  detailDialog.submitting = false;
  detailDialog.form.hidden = false;
  detailDialog.submit.disabled = false;
  detailDialog.nombre.value = '';
  detailDialog.contacto.value = '';
  detailDialog.mensaje.value = '';
  detailDialog.botcheck.checked = false;
  detailDialog.status.replaceChildren();
}

function showDialogDetails() {
  detailDialog.dialog.removeAttribute('aria-labelledby');
  detailDialog.formTitle.hidden = true;
  detailDialog.back.hidden = false;
  detailDialog.media.hidden = false;
  detailDialog.formView.hidden = true;
  detailDialog.details.hidden = false;
  detailDialog.footer.hidden = false;
  resetInquiry();
}

function showInquiryForm() {
  resetInquiry();
  detailDialog.details.hidden = true;
  detailDialog.footer.hidden = true;
  detailDialog.formView.hidden = false;
  if (detailDialog.item && detailDialog.presenter.message) {
    detailDialog.mensaje.value = detailDialog.presenter.message(detailDialog.item);
  }
  detailDialog.nombre.focus();
}

function showInquirySuccess() {
  const close = el('button', 'inquire-btn', 'Cerrar');
  close.type = 'button';
  close.addEventListener('click', closeDetailDialog);
  detailDialog.form.hidden = true;
  detailDialog.status.replaceChildren(el('p', 'form-success', 'Gracias! Te contactaré a la brevedad.'), close);
}

async function submitInquiry(event) {
  event.preventDefault();
  if (detailDialog.submitting) return;
  if (detailDialog.botcheck.checked) {
    showInquirySuccess();
    return;
  }
  const nombre = detailDialog.nombre.value.trim();
  const contacto = detailDialog.contacto.value.trim();
  const mensaje = detailDialog.mensaje.value.trim();
  detailDialog.nombre.value = nombre;
  detailDialog.contacto.value = contacto;
  detailDialog.mensaje.value = mensaje;
  if (!nombre || !contacto || !mensaje) {
    detailDialog.form.reportValidity();
    return;
  }
  detailDialog.status.replaceChildren();
  if (!WEB3FORMS_ACCESS_KEY || !CONTACT_ENDPOINT) {
    detailDialog.status.textContent = 'formulario no configurado';
    return;
  }
  const { presenter, item } = detailDialog;
  const requestId = ++detailDialog.requestId;
  detailDialog.submitting = true;
  detailDialog.submit.disabled = true;
  try {
    const payload = {
      access_key: WEB3FORMS_ACCESS_KEY,
      subject: presenter.subject(item),
      from_name: 'Biblioteca Dr. HRZ',
      nombre, contacto, mensaje,
    };
    if (presenter.kind && item) {
      payload.itemKind = presenter.kind;
      payload.itemId = item.id;
    }
    payload.botcheck = '';
    const response = await fetch(CONTACT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok || data.success !== true) throw new Error('Web3Forms submission failed');
    if (detailDialog.requestId === requestId) showInquirySuccess();
  } catch (error) {
    if (detailDialog.requestId === requestId) detailDialog.status.textContent = 'No se pudo enviar. Probá de nuevo.';
  } finally {
    if (detailDialog.requestId === requestId) {
      detailDialog.submitting = false;
      detailDialog.submit.disabled = false;
    }
  }
}

function renderDialogImage(item) {
  const presenter = detailDialog.presenter;
  const total = item.images.length;
  const alt = presenter.alt(item);
  const src = total ? item.images[detailDialog.index].replace('-480', '-1200') : null;
  if (!src) detailDialog.stage.replaceChildren(createPlaceholder());
  else {
    const loader = Object.assign(el('img', 'loading-element'), { src: 'assets/img/loading/loading-element.gif', alt: '', width: 56, height: 56 });
    loader.setAttribute('aria-hidden', 'true');
    const photo = createDialogImage(src, alt, loader, presenter.imageWidth, presenter.imageHeight);
    detailDialog.stage.replaceChildren(photo, loader);
    if (photo.complete) loader.hidden = true;
  }
  detailDialog.controls.hidden = total < 2;
  detailDialog.counter.textContent = total ? `${detailDialog.index + 1} / ${total}` : '';
  detailDialog.prev.disabled = detailDialog.index === 0;
  detailDialog.next.disabled = detailDialog.index === total - 1;
}

function openDetailDialog(presenter, item, trigger) {
  if (detailDialog.dialog.open) return;
  detailDialog.presenter = presenter;
  detailDialog.item = item;
  detailDialog.index = 0;
  detailDialog.opener = trigger;
  detailDialog.dialog.className = `detail-dialog${presenter.dialogClass ? ` ${presenter.dialogClass}` : ''}`;
  detailDialog.stage.className = `dialog-stage${presenter.stageClass ? ` ${presenter.stageClass}` : ''}`;
  showDialogDetails();
  const list = document.createDocumentFragment();
  presenter.details(item).forEach(([label, value]) => list.append(el('dt', '', label), el('dd', '', String(value))));
  detailDialog.details.replaceChildren(list);
  detailDialog.inquire.onclick = showInquiryForm;
  renderDialogImage(item);
  detailDialog.dialog.showModal();
}

function openContactDialog(trigger) {
  if (detailDialog.dialog.open) return;
  detailDialog.presenter = contactPresenter;
  detailDialog.item = null;
  detailDialog.index = 0;
  detailDialog.opener = trigger;
  detailDialog.dialog.className = 'detail-dialog';
  detailDialog.stage.className = 'dialog-stage';
  detailDialog.media.hidden = true;
  detailDialog.formTitle.hidden = false;
  detailDialog.back.hidden = true;
  detailDialog.dialog.setAttribute('aria-labelledby', detailDialog.formTitle.id);
  detailDialog.dialog.showModal();
  showInquiryForm();
}

function moveCarousel(step) {
  const item = detailDialog.item;
  if (!item || item.images.length < 2) return;
  const index = detailDialog.index + step;
  if (index < 0 || index >= item.images.length) return;
  detailDialog.index = index;
  renderDialogImage(item);
}

function closeDetailDialog() {
  detailDialog.dialog.close();
  detailDialog.opener?.focus();
}

detailDialog.close.addEventListener('click', closeDetailDialog);
detailDialog.dialog.addEventListener('click', (event) => {
  if (event.target === detailDialog.dialog && detailDialog.formView.hidden) closeDetailDialog();
});
detailDialog.dialog.addEventListener('close', () => {
  showDialogDetails();
  detailDialog.opener?.focus();
});
detailDialog.form.addEventListener('submit', submitInquiry);
detailDialog.back.addEventListener('click', () => {
  showDialogDetails();
  detailDialog.inquire.focus();
});
detailDialog.prev.addEventListener('click', () => moveCarousel(-1));
detailDialog.next.addEventListener('click', () => moveCarousel(1));
detailDialog.dialog.addEventListener('keydown', (event) => {
  if (!detailDialog.item || detailDialog.item.images.length < 2) return;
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

  const categoryCell = el('td', 'book-category');
  categoryCell.append(createCategoryBadge(book.category));
  const availability = el('td');
  availability.append(availabilityBadge(book.isAvailable));
  const row = el('tr', 'book-row');
  row.append(coverCell, titleCell, el('td', 'book-authors', book.authors.join(', ')), el('td', 'book-year', book.year ?? '—'), el('td', 'book-publisher', book.publisher), categoryCell, availability);
  row.addEventListener('click', () => openDetailDialog(bookPresenter, book, titleButton));
  return { book, row, haystack: normalizeText(`${book.title} ${book.authors.join(' ')}`) };
}

function compareBooks(a, b, key, direction) {
  let result;
  if (key === 'year' && (a.year === null || b.year === null)) {
    result = a.year === b.year ? 0 : a.year === null ? 1 : -1;
  } else {
    if (key === 'year') result = a.year - b.year;
    else {
      const left = key === 'authors' ? a.authors.join(', ') : key === 'category' ? String(a.category ?? '') : a[key];
      const right = key === 'authors' ? b.authors.join(', ') : key === 'category' ? String(b.category ?? '') : b[key];
      result = String(left ?? '').localeCompare(String(right ?? ''), 'es', { sensitivity: 'base' });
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

function createCategoryFilterButton(label, category, scheme) {
  const variant = scheme ? ` badge--category-${scheme}` : ' category-filter-btn--all';
  const button = el('button', `badge badge--category category-filter-btn${variant}`, label);
  button.type = 'button';
  button.dataset.category = category;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const next = category || null;
    if (library.category === next) return;
    library.category = next;
    syncCategoryButtons();
    applyLibraryFilters();
  });
  return button;
}

function syncCategoryButtons() {
  for (const button of ui.libraryCategoryButtons.querySelectorAll('.category-filter-btn')) {
    const active = (button.dataset.category || null) === library.category;
    button.setAttribute('aria-pressed', String(active));
  }
}

function renderCategoryFilter(books) {
  const categories = [...new Set(books.map((book) => book.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  const fragment = document.createDocumentFragment();
  fragment.append(createCategoryFilterButton('Todas', '', null));
  for (const category of categories) {
    fragment.append(createCategoryFilterButton(category, category, libraryCategorySchemes[category]));
  }
  ui.libraryCategoryButtons.replaceChildren(fragment);
  library.category = null;
  syncCategoryButtons();
  ui.libraryCategories.hidden = false;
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
  emptyCell.colSpan = 7;
  emptyRow.append(emptyCell);
  emptyRow.hidden = true;
  fragment.append(emptyRow);

  ui.libraryBody.replaceChildren(fragment);
  library.rows = rows;
  library.emptyRow = emptyRow;
  renderCategoryFilter(books);
  ui.librarySearch.disabled = false;
  ui.libraryAvailable.disabled = false;
  library.sort = { key: null, dir: 'asc' };
  sortLibrary('title');
}

function applyLibraryFilters() {
  const terms = normalizeText(ui.librarySearch.value).split(/\s+/).filter(Boolean);
  const onlyAvailable = ui.libraryAvailable.checked;
  const selectedCategory = library.category;
  let visible = 0;
  for (const { book, row, haystack } of library.rows) {
    const matches = (!onlyAvailable || book.isAvailable)
      && (!selectedCategory || book.category === selectedCategory)
      && terms.every((term) => haystack.includes(term));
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
  footer.append(el('span', 'price', formatItemPrice(item.price)));
  footer.append(availabilityBadge(item.isAvailable));
  const nameButton = el('button', 'book-title', item.name);
  nameButton.type = 'button';
  const heading = el('h3', 'card-title');
  heading.append(nameButton);
  const badges = el('div', 'card-badges');
  badges.append(createTypeBadge(item.type), createBadge(item.category, 'type'));
  const body = el('div', 'card-body');
  body.append(heading, badges, el('p', 'card-description', item.description), footer);
  const card = el('article', 'card');
  card.dataset.type = item.type;
  card.append(media, body);
  card.addEventListener('click', () => openDetailDialog(inventoryPresenter, item, nameButton));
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
  applyView();
  window.addEventListener('hashchange', () => applyView({ focus: true }));
  ui.libraryButton.addEventListener('click', () => { window.location.hash = '#biblioteca'; });
  ui.inventoryButton.addEventListener('click', () => { window.location.hash = '#inventario'; });
  ui.contactButton.addEventListener('click', () => openContactDialog(ui.contactButton));
  ui.headingLink.addEventListener('click', (event) => {
    event.preventDefault();
    if (view.current === 'landing') return;
    history.pushState(null, '', window.location.pathname + window.location.search);
    applyView({ focus: true });
  });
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
    catalogsLoaded = true;
    syncLoading();
    ui.main.removeAttribute('aria-busy');
  }
}

init();
