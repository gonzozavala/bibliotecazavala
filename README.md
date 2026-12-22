# Biblioteca Dr. Horacio Raúl Zavala

Live site: <https://gonzozavala.github.io/bibliotecazavala/>

Book and Inventory catalog for Dr. Horacio Raúl Zavala.

## Overview

- **Biblioteca**: catalog of 150 books with search, column sorting, and category and availability filters.
- **Inventario**: 21 equipment and instrument items with search and filters.
- **Details**: each book and item opens a dialog with its information and images (a carousel when there is more than one).
- **Contact**: form submitted through [Web3Forms](https://web3forms.com/).

## Local run

From the repository root:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080>.

Do not open `index.html` via `file://`: ES modules and `fetch` require HTTP. There is intentionally no build step, no `npm install`, and no `package.json`.

## Project structure

| Path | Description |
| --- | --- |
| `index.html` | Single page with the Biblioteca, Inventario, and Contacto sections. |
| `styles.css` | Site styles. |
| `app.js` | Loads the catalogs, renders tables and cards, filters, dialogs, and the contact form. |
| `config.js` | Public Web3Forms access key and endpoint. |
| `data/biblioteca.json` | Book catalog. |
| `data/inventario.json` | Inventory item catalog. |
| `assets/img/` | Optimized images that are deployed. |
