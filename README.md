# Ngato Auto Motors

Single-page car dealership site built with vanilla HTML, CSS and JavaScript — no frameworks, no build step.

## Features

- Responsive vehicle inventory grid with staggered card entrance animations
- "View Details" opens a full vehicle page (`vehicle.html?id=…`) with a photo gallery
  (arrows, thumbnails, keyboard arrows and swipe), specs, price, and enquiry/call actions
- Search by make or model, price range, year range, sorting and collapsible filter panel
- Admin login (demo, client-side only) with an admin-only inventory manager:
  - Upload new vehicles
  - Edit or delete any vehicle in the inventory
  - Attach up to 6 vehicle photos (resized automatically) or remove them
- Inventory changes, photos, edits and deletions persist in `localStorage`
- Respects `prefers-reduced-motion`

## Run locally

Open `index.html` directly in a browser, or serve the folder:

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory C:\NgatoAuto
```

Then visit http://127.0.0.1:8000/

## Project structure

```
index.html          Inventory page markup, admin dialog and contact footer
vehicle.html        Vehicle detail page (photo gallery, specs, enquiry links)
style.css           Light theme, responsive layout, animations, detail page and admin styles
inventory.js        Shared inventory data, localStorage persistence, photo validation helpers
script.js           Home page: filtering/sorting, admin auth and vehicle CRUD
vehicle.js          Detail page: gallery switching, specs and not-found state
favicon.svg         Site icon
png/Ngato PNG.png   Brand logo
```

## Admin access

The Admin button in the header opens the login dialog. Admin authentication is a
client-side demo for this static site: credentials and session state live in the
browser (`script.js` / `sessionStorage`), so it is **not** real server-side
security. For production, move authentication and uploads to a backend.

## Contact

- Email: ngatoautomotors.ke@gmail.com
- Phone: +254(0)-712-293-052
