/* ---------- Vehicle detail page ---------- */
const detailRoot = document.getElementById("vehicleDetail");
const header = document.getElementById("siteHeader");

const formatMileage = (n) => Number(n).toLocaleString("en-US");
const formatPrice = (n) => "Ksh " + Number(n).toLocaleString("en-US");

/* Seed prices are shared from the home page for this tab so the price here
   matches the card the buyer clicked. Falls back to this load's prices. */
function readSharedSeedPrices() {
  try {
    const raw = JSON.parse(sessionStorage.getItem("ngato-seed-prices") || "null");
    return raw && typeof raw === "object" ? raw : null;
  } catch (_) {
    return null;
  }
}

const inventory = loadInventory(readSharedSeedPrices());
const params = new URLSearchParams(window.location.search);
const requestedId = Number(params.get("id"));
const car = Number.isInteger(requestedId) ? inventory.cars.find((c) => c.id === requestedId) : null;

const chevronLeftSVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 5 8 12 15 19"></polyline></svg>`;
const chevronRightSVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 5 16 12 9 19"></polyline></svg>`;
const arrowLeftSVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="11 6 5 12 11 18"></polyline></svg>`;

function renderNotFound() {
  document.title = "Vehicle Not Found — Ngato Auto Motors";
  detailRoot.innerHTML = `
    <section class="detail-missing">
      <p class="detail-missing-code">404</p>
      <h1>Vehicle not found</h1>
      <p>This vehicle may have been sold or removed from the inventory.</p>
      <a class="btn-primary" href="index.html#inventory">Back to inventory</a>
    </section>`;
}

function renderVehicle(car) {
  const photos = asSafePhotos(car.images);
  const name = escapeHTML(car.name);
  const category = escapeHTML(car.category);
  const label = escapeHTML(car.imageLabel);
  const color = asSafeColor(car.imageColor);
  const stock = "NG-" + String(car.id).padStart(4, "0");
  const photoCount = photos.length;

  document.title = `${car.name} — Ngato Auto Motors`;

  const subject = encodeURIComponent(`Enquiry: ${car.year} ${car.name} (${stock})`);
  const body = encodeURIComponent(
    `Hello Ngato Auto Motors,\n\nI'm interested in the ${car.year} ${car.name} (${stock}) listed at ${formatPrice(car.price)}. Please contact me with more details.\n\nThank you.`
  );

  detailRoot.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a class="back-link" href="index.html#inventory">${arrowLeftSVG}<span>Back to inventory</span></a>
    </nav>

    <div class="detail-layout">
      <section class="gallery" aria-label="Vehicle photos">
        <div class="gallery-stage${photoCount ? " has-photo" : " is-placeholder"}" id="galleryStage" style="--img-color: ${color}" tabindex="0" aria-label="Vehicle photo viewer">
          ${photoCount
            ? `<img class="gallery-main-img" id="galleryMain" src="${photos[0]}" alt="${escapeHTML(car.name)} — photo 1 of ${photoCount}">
               <span class="gallery-counter" id="galleryCounter" aria-live="polite">1 / ${photoCount}</span>
               ${photoCount > 1
                 ? `<button type="button" class="gallery-nav gallery-prev" id="galleryPrev" aria-label="Previous photo">${chevronLeftSVG}</button>
                    <button type="button" class="gallery-nav gallery-next" id="galleryNext" aria-label="Next photo">${chevronRightSVG}</button>`
                 : ""}`
            : `<div class="gallery-placeholder">${silhouetteSVG}<span class="car-image-label">${label}</span></div>`}
        </div>
        ${photoCount > 1
          ? `<div class="gallery-thumbs" id="galleryThumbs" role="group" aria-label="Photo thumbnails">
              ${photos.map((photo, index) => `
                <button type="button" class="gallery-thumb${index === 0 ? " is-active" : ""}" data-index="${index}" aria-label="View photo ${index + 1} of ${photoCount}"${index === 0 ? ' aria-current="true"' : ""}>
                  <img src="${photo}" alt="">
                </button>`).join("")}
            </div>`
          : ""}
        ${photoCount === 0
          ? `<p class="gallery-note">No photos uploaded for this vehicle yet. Contact us and we'll send more views.</p>`
          : photoCount === 1
            ? `<p class="gallery-note">1 photo available for this vehicle.</p>`
            : `<p class="gallery-note">${photoCount} photos available. Use the arrows, thumbnails or swipe to browse.</p>`}
      </section>

      <section class="detail-info" aria-labelledby="vehicleTitle">
        <span class="detail-category">${category}</span>
        <h1 class="detail-title" id="vehicleTitle">${name}</h1>
        <p class="detail-price">${formatPrice(car.price)}</p>

        <dl class="detail-specs">
          <div class="spec"><dt>Year</dt><dd>${car.year}</dd></div>
          <div class="spec"><dt>Mileage</dt><dd>${formatMileage(car.mileage)} mi</dd></div>
          <div class="spec"><dt>Body style</dt><dd>${category}</dd></div>
          <div class="spec"><dt>Stock no.</dt><dd>${stock}</dd></div>
        </dl>

        <p class="detail-desc">This ${car.year} ${name} is available now at Ngato Auto Motors. Review the photos, then get in touch to arrange a viewing at the yard.</p>

        <div class="detail-actions">
          <a class="btn-primary" id="enquireLink" href="mailto:ngatoautomotors.ke@gmail.com?subject=${subject}&amp;body=${body}">Enquire about this vehicle</a>
          <a class="btn-secondary" href="tel:+254712293052">Call +254(0)-712-293-052</a>
        </div>
        <p class="detail-note">Subject to availability. Visit the yard to inspect this vehicle in person.</p>
      </section>
    </div>`;

  if (photoCount > 1) setupGallery(car, photos);
}

function setupGallery(car, photos) {
  const stage = document.getElementById("galleryStage");
  const mainImg = document.getElementById("galleryMain");
  const counter = document.getElementById("galleryCounter");
  const thumbs = Array.from(document.querySelectorAll(".gallery-thumb"));
  let index = 0;

  function showPhoto(nextIndex) {
    index = (nextIndex + photos.length) % photos.length;
    mainImg.src = photos[index];
    mainImg.alt = `${car.name} — photo ${index + 1} of ${photos.length}`;
    counter.textContent = `${index + 1} / ${photos.length}`;
    thumbs.forEach((thumb, i) => {
      const active = i === index;
      thumb.classList.toggle("is-active", active);
      if (active) thumb.setAttribute("aria-current", "true");
      else thumb.removeAttribute("aria-current");
    });
  }

  document.getElementById("galleryPrev").addEventListener("click", () => showPhoto(index - 1));
  document.getElementById("galleryNext").addEventListener("click", () => showPhoto(index + 1));

  document.getElementById("galleryThumbs").addEventListener("click", (event) => {
    const thumb = event.target.closest(".gallery-thumb");
    if (!thumb) return;
    const next = Number(thumb.dataset.index);
    if (Number.isInteger(next)) showPhoto(next);
  });

  stage.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showPhoto(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showPhoto(index + 1);
    }
  });

  // Simple swipe support for touch screens.
  let startX = null;
  stage.addEventListener("pointerdown", (event) => {
    startX = event.target.closest(".gallery-nav") ? null : event.clientX;
  });
  stage.addEventListener("pointerup", (event) => {
    if (startX === null) return;
    const delta = event.clientX - startX;
    startX = null;
    if (Math.abs(delta) < 40) return;
    showPhoto(index + (delta < 0 ? 1 : -1));
  });
  stage.addEventListener("pointercancel", () => { startX = null; });
}

// Sticky header shadow on scroll
function updateHeader() {
  header.classList.toggle("scrolled", window.scrollY > 12);
}
window.addEventListener("scroll", updateHeader, { passive: true });

if (car) renderVehicle(car);
else renderNotFound();
updateHeader();
