/* ---------- Inventory state (shared data loaded from inventory.js) ---------- */
const inventory = loadInventory();
const cars = inventory.cars;
const editedSeedIds = inventory.editedSeedIds;
const deletedSeedIds = inventory.deletedSeedIds;
let nextCarId = inventory.nextCarId;
let inventoryReady = false;

/* ---------- Elements ---------- */
const grid = document.getElementById("carGrid");
const filterControls = document.getElementById("filterControls");
const filterToggle = document.getElementById("filterToggle");
const filterActiveLabel = document.getElementById("filterActiveLabel");
const searchInput = document.getElementById("searchInput");
const emptyState = document.getElementById("emptyState");
const header = document.getElementById("siteHeader");
const priceMin = document.getElementById("priceMin");
const priceMax = document.getElementById("priceMax");
const yearMin = document.getElementById("yearMin");
const yearMax = document.getElementById("yearMax");
const sortSelect = document.getElementById("sortSelect");
const clearFilters = document.getElementById("clearFilters");
const adminDialog = document.getElementById("adminDialog");
const adminOpen = document.getElementById("adminOpen");
const adminLoginView = document.getElementById("adminLoginView");
const adminPanelView = document.getElementById("adminPanelView");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminUser = document.getElementById("adminUser");
const adminPass = document.getElementById("adminPass");
const passwordToggle = document.getElementById("passwordToggle");
const adminError = document.getElementById("adminError");
const adminLogout = document.getElementById("adminLogout");
const adminPanelTitle = document.getElementById("adminPanelTitle");
const vehicleForm = document.getElementById("vehicleForm");
const vehicleName = document.getElementById("vehicleName");
const vehicleYear = document.getElementById("vehicleYear");
const vehicleMileage = document.getElementById("vehicleMileage");
const vehiclePrice = document.getElementById("vehiclePrice");
const vehicleCategory = document.getElementById("vehicleCategory");
const vehicleLabel = document.getElementById("vehicleLabel");
const vehicleColor = document.getElementById("vehicleColor");
const vehiclePhoto = document.getElementById("vehiclePhoto");
const vehiclePhotoPreview = document.getElementById("vehiclePhotoPreview");
const vehiclePhotoCount = document.getElementById("vehiclePhotoCount");
const vehiclePhotoRemove = document.getElementById("vehiclePhotoRemove");
const vehiclePhotoHint = document.getElementById("vehiclePhotoHint");
const vehicleError = document.getElementById("vehicleError");
const vehicleSubmit = document.getElementById("vehicleSubmit");

/* ---------- Admin auth (demo, client-side only) ---------- */
const ADMIN_USER = "ngatoautomotors.ke@gmail.com";
const ADMIN_PASS = "@Gitonga2026";
const ADMIN_KEY = "ngato-admin";

function sessionGet(key) {
  try { return sessionStorage.getItem(key); } catch (_) { return null; }
}
function sessionSet(key, value) {
  try { sessionStorage.setItem(key, value); } catch (_) { /* storage unavailable */ }
}
function sessionRemove(key) {
  try { sessionStorage.removeItem(key); } catch (_) { /* storage unavailable */ }
}

/* ---------- Inventory persistence ---------- */
function saveInventory() {
  const edits = {};
  cars.forEach((car) => {
    if (seedIds.has(car.id) && editedSeedIds.has(car.id)) edits[car.id] = car;
  });
  const payload = {
    uploads: cars.filter((car) => !seedIds.has(car.id)),
    edits,
    deleted: [...deletedSeedIds],
    nextId: nextCarId,
  };
  const saved = storageSet(INVENTORY_KEY, JSON.stringify(payload));
  if (saved) {
    try { localStorage.removeItem(LEGACY_UPLOADS_KEY); } catch (_) { /* nothing to clean */ }
  }
  return saved;
}

function snapshotInventory() {
  return JSON.stringify({
    cars,
    edited: [...editedSeedIds],
    deleted: [...deletedSeedIds],
    nextCarId,
  });
}

function restoreInventory(snapshot) {
  const data = JSON.parse(snapshot);
  cars.length = 0;
  cars.push(...data.cars);
  editedSeedIds.clear();
  data.edited.forEach((id) => editedSeedIds.add(id));
  deletedSeedIds.clear();
  data.deleted.forEach((id) => deletedSeedIds.add(id));
  nextCarId = data.nextCarId;
}

/* ---------- Admin UI state ---------- */
let isAdmin = sessionGet(ADMIN_KEY) === "1";
let editingId = null;
let pendingImages = [];
let photoTask = null;
let photoRequestId = 0;
let photoFailed = false;

function resetPasswordVisibility() {
  adminPass.type = "password";
  passwordToggle.setAttribute("aria-pressed", "false");
  passwordToggle.setAttribute("aria-label", "Show password");
}

function renderAdminState() {
  resetPasswordVisibility();
  adminLoginView.hidden = isAdmin;
  adminPanelView.hidden = !isAdmin;
  adminError.hidden = true;
  vehicleError.hidden = true;
  document.body.classList.toggle("has-admin", isAdmin);
}

function updatePhotoPreview() {
  vehiclePhotoPreview.innerHTML = pendingImages.map((src, index) => `
    <div class="photo-thumb">
      <img src="${escapeHTML(src)}" alt="Vehicle photo ${index + 1}">
      <button type="button" class="photo-thumb-remove" data-index="${index}" aria-label="Remove photo ${index + 1}" title="Remove photo">&times;</button>
    </div>
  `).join("");
  vehiclePhotoPreview.hidden = pendingImages.length === 0;
  vehiclePhotoRemove.hidden = pendingImages.length === 0;
  vehiclePhotoCount.textContent = `${pendingImages.length}/${MAX_PHOTOS}`;
  vehiclePhotoHint.textContent = pendingImages.length
    ? `${pendingImages.length} photo${pendingImages.length === 1 ? "" : "s"} attached. Add more or remove any you don't want.`
    : `Up to ${MAX_PHOTOS} photos. JPG, PNG, WebP or GIF. Resized automatically.`;
}

function setEditingMode(car) {
  editingId = car ? car.id : null;
  pendingImages = car ? asSafePhotos(car.images) : [];
  photoTask = null;
  photoRequestId++;
  photoFailed = false;
  vehiclePhoto.value = "";
  vehicleError.hidden = true;

  adminPanelTitle.textContent = car ? "Edit Vehicle" : "Upload Vehicle";
  vehicleSubmit.textContent = car ? "Save changes" : "Add vehicle";

  if (car) {
    vehicleName.value = car.name;
    vehicleYear.value = car.year;
    vehicleMileage.value = car.mileage;
    vehiclePrice.value = car.price;
    vehicleCategory.value = CATEGORIES.has(car.category) ? car.category : "SUV";
    vehicleLabel.value = car.imageLabel || "";
    vehicleColor.value = asSafeColor(car.imageColor);
  } else {
    vehicleForm.reset();
    vehicleColor.value = "#1e2326";
  }
  updatePhotoPreview();
}

/* Downscale a chosen photo and turn it into a compact JPEG data URL. */
function processPhotoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !PHOTO_TYPES.includes(file.type)) {
      reject(new Error("Please choose JPG, PNG, WebP or GIF images."));
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      reject(new Error("That image is too large. Choose one under 25 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image. Please try another file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not read that image. Please try another file."));
      img.onload = () => {
        const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Your browser cannot process images."));
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", PHOTO_QUALITY));
        } catch (_) {
          reject(new Error("Could not process that image."));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- Filters & sorting state ---------- */
let searchTerm = "";
let minPrice = null;
let maxPrice = null;
let minYear = null;
let maxYear = null;
let sortMode = "featured";

const readNumber = (input) => {
  const value = input.value.trim();
  if (value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

function matchesFilters(car) {
  const searchMatch = car.name.toLowerCase().includes(searchTerm);
  const priceMatch = (minPrice === null || car.price >= minPrice) && (maxPrice === null || car.price <= maxPrice);
  const yearMatch = (minYear === null || car.year >= minYear) && (maxYear === null || car.year <= maxYear);
  return searchMatch && priceMatch && yearMatch;
}

const editIconSVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/>
    <path d="M13.5 6.5l3 3"/>
  </svg>`;

const deleteIconSVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 7h16"/>
    <path d="M9 7V5h6v2"/>
    <path d="M6 7l1 13h10l1-13"/>
    <path d="M10 11v6M14 11v6"/>
  </svg>`;

const formatMileage = (n) => n.toLocaleString("en-US");
const formatPrice = (n) => "Ksh " + n.toLocaleString("en-US");

/* ---------- Render cards; toggling visibility handles filtering ---------- */
function cardHTML(car, index) {
  const name = escapeHTML(car.name);
  const label = escapeHTML(car.imageLabel);
  const category = escapeHTML(car.category);
  const color = asSafeColor(car.imageColor);
  const photos = asSafePhotos(car.images);
  const photo = photos[0] || "";

  return `
    <article class="car-card" data-id="${Number(car.id)}" data-category="${category}" style="--delay: ${index * 50}ms">
      <div class="car-image${photo ? " has-photo" : ""}" style="--img-color: ${color}">
        <span class="category-tag">${category}</span>
        <div class="card-admin">
          <button type="button" class="card-admin-btn edit-car" data-id="${Number(car.id)}" aria-label="Edit ${name}" title="Edit vehicle">${editIconSVG}</button>
          <button type="button" class="card-admin-btn delete-car" data-id="${Number(car.id)}" aria-label="Delete ${name}" title="Delete vehicle">${deleteIconSVG}</button>
        </div>
        ${photo
          ? `<img class="car-photo" src="${photo}" alt="${name}">`
          : `<div class="car-image-inner">${silhouetteSVG}<span class="car-image-label">${label}</span></div>`}
      </div>
      <div class="card-body">
        <h2 class="car-name">${name}</h2>
        <p class="car-meta">${car.year} &nbsp;·&nbsp; ${formatMileage(car.mileage)} mi</p>
        <p class="car-price">${formatPrice(car.price)}</p>
        <button class="view-details" type="button" data-id="${Number(car.id)}">View Details</button>
      </div>
    </article>
  `;
}

function renderCards() {
  grid.innerHTML = cars.map(cardHTML).join("");
  // After the first paint, re-rendered cards skip the staggered entrance.
  if (inventoryReady) {
    grid.querySelectorAll(".car-card").forEach((card) => card.classList.add("is-entered"));
  }
}

/* Re-render after an admin add/edit/delete and re-apply the current view state. */
function renderInventory() {
  renderCards();
  applySort();
  let visibleCount = 0;
  Array.from(grid.children).forEach((card) => {
    const car = cars.find((c) => c.id === Number(card.dataset.id));
    const shouldShow = car ? matchesFilters(car) : false;
    if (shouldShow) {
      visibleCount++;
      card.hidden = false;
      card.classList.remove("is-hiding");
    } else {
      card.hidden = true;
      card.classList.add("is-hiding");
    }
  });
  emptyState.hidden = visibleCount !== 0;
}

/* ---------- Grid actions ---------- */
grid.addEventListener("click", (event) => {
  const detailsButton = event.target.closest(".view-details");
  if (detailsButton) {
    const car = cars.find((c) => c.id === Number(detailsButton.dataset.id));
    if (car) {
      // Share this load's seed prices with the detail page so its price matches the card.
      sessionSet("ngato-seed-prices", JSON.stringify(Object.fromEntries(seedCars.map((c) => [c.id, c.price]))));
      window.location.href = `vehicle.html?id=${encodeURIComponent(car.id)}`;
    }
    return;
  }

  const editButton = event.target.closest(".edit-car");
  if (editButton) {
    if (!isAdmin) return;
    const car = cars.find((c) => c.id === Number(editButton.dataset.id));
    if (!car) return;
    renderAdminState();
    setEditingMode(car);
    if (!adminDialog.open) adminDialog.showModal();
    vehicleName.focus();
    return;
  }

  const deleteButton = event.target.closest(".delete-car");
  if (deleteButton) {
    if (!isAdmin) return;
    deleteCar(Number(deleteButton.dataset.id));
  }
});

function deleteCar(id) {
  const car = cars.find((c) => c.id === id);
  if (!car) return;
  if (!window.confirm(`Delete ${car.name} from the inventory?`)) return;

  const snapshot = snapshotInventory();
  cars.splice(cars.indexOf(car), 1);
  if (seedIds.has(id)) {
    deletedSeedIds.add(id);
    editedSeedIds.delete(id);
  }
  if (!saveInventory()) {
    restoreInventory(snapshot);
    window.alert("Could not save the change: browser storage is full. Try removing a photo or another vehicle.");
    return;
  }
  renderInventory();
}

// The staggered entrance should only play on first paint. Without this, a card
// hidden by filters would replay the entrance (and its delay) when shown again.
grid.addEventListener("animationend", (event) => {
  if (event.animationName !== "card-enter") return;
  const card = event.target.closest(".car-card");
  if (card) card.classList.add("is-entered");
});

/* ---------- Sorting: CSS order keeps cards in place (no animation restart) ---------- */
function applySort() {
  const sorted = [...cars];

  switch (sortMode) {
    case "price-asc":    sorted.sort((a, b) => a.price - b.price); break;
    case "price-desc":   sorted.sort((a, b) => b.price - a.price); break;
    case "year-desc":    sorted.sort((a, b) => b.year - a.year); break;
    case "year-asc":     sorted.sort((a, b) => a.year - b.year); break;
    case "mileage-asc":  sorted.sort((a, b) => a.mileage - b.mileage); break;
  }

  sorted.forEach((car, index) => {
    const card = grid.querySelector(`.car-card[data-id="${car.id}"]`);
    if (card) card.style.order = sortMode === "featured" ? "" : String(index);
  });
}

/* ---------- Filtering: fade out hidden cards, fade matching cards back in ---------- */
function applyFilters() {
  const cards = Array.from(grid.children);
  let visibleCount = 0;

  cards.forEach((card) => {
    const car = cars.find((c) => c.id === Number(card.dataset.id));
    const shouldShow = car ? matchesFilters(car) : false;
    const isVisible = !card.classList.contains("is-hiding");

    if (shouldShow) visibleCount++;

    // Skip only when already settled in the requested state.
    if (shouldShow === isVisible && !card._hideTimer && !card._showFrame) return;
    if (shouldShow && card._showFrame) return;
    if (!shouldShow && card._hideTimer) return;

    // Cancel whichever pending transition is now obsolete.
    if (card._hideTimer) {
      window.clearTimeout(card._hideTimer);
      card._hideTimer = null;
    }
    if (card._showFrame) {
      window.cancelAnimationFrame(card._showFrame);
      card._showFrame = null;
    }

    if (shouldShow) {
      card.hidden = false;
      // Let the hidden attribute clear before transitioning back in.
      card._showFrame = requestAnimationFrame(() => {
        card.classList.remove("is-hiding");
        card._showFrame = null;
      });
    } else {
      card.classList.add("is-hiding");
      // Remove from layout after the fade-out completes.
      card._hideTimer = window.setTimeout(() => {
        if (card.classList.contains("is-hiding")) card.hidden = true;
        card._hideTimer = null;
      }, 260);
    }
  });

  emptyState.hidden = visibleCount !== 0;
}

/* ---------- Events ---------- */
function countActiveFilters() {
  let count = 0;
  if (searchTerm) count++;
  if (minPrice !== null || maxPrice !== null) count++;
  if (minYear !== null || maxYear !== null) count++;
  if (sortMode !== "featured") count++;
  return count;
}

function updateCollapsedLabel() {
  const count = countActiveFilters();
  filterActiveLabel.hidden = !filterControls.classList.contains("collapsed") || count === 0;
  filterActiveLabel.textContent = `${count} active`;
}

filterToggle.addEventListener("click", () => {
  const collapsed = filterControls.classList.toggle("collapsed");
  filterToggle.classList.toggle("collapsed", collapsed);
  filterToggle.setAttribute("aria-expanded", String(!collapsed));
  updateCollapsedLabel();
});

searchInput.addEventListener("input", () => {
  searchTerm = searchInput.value.trim().toLowerCase();
  applyFilters();
  updateCollapsedLabel();
});

[priceMin, priceMax, yearMin, yearMax].forEach((input) => {
  input.addEventListener("input", () => {
    minPrice = readNumber(priceMin);
    maxPrice = readNumber(priceMax);
    minYear = readNumber(yearMin);
    maxYear = readNumber(yearMax);
    applyFilters();
    updateCollapsedLabel();
  });
});

sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  applySort();
  updateCollapsedLabel();
});

clearFilters.addEventListener("click", () => {
  searchTerm = "";
  minPrice = maxPrice = minYear = maxYear = null;
  sortMode = "featured";

  searchInput.value = "";
  [priceMin, priceMax, yearMin, yearMax].forEach((input) => { input.value = ""; });
  sortSelect.value = "featured";
  applySort();
  applyFilters();
  updateCollapsedLabel();
});

/* ---------- Admin events ---------- */
adminOpen.addEventListener("click", () => {
  renderAdminState();
  if (isAdmin) {
    setEditingMode(null);
    vehicleName.focus();
  } else {
    adminUser.focus();
  }
  adminDialog.showModal();
});

adminDialog.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => adminDialog.close());
});

adminDialog.addEventListener("click", (event) => {
  if (event.target === adminDialog) adminDialog.close();
});

passwordToggle.addEventListener("click", (event) => {
  event.preventDefault();
  const show = adminPass.type === "password";
  adminPass.type = show ? "text" : "password";
  passwordToggle.setAttribute("aria-pressed", String(show));
  passwordToggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
});

adminLoginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const enteredEmail = adminUser.value.trim().toLowerCase();
  const ok = enteredEmail === ADMIN_USER && adminPass.value === ADMIN_PASS;
  if (!ok) {
    adminError.hidden = false;
    adminPass.select();
    return;
  }
  isAdmin = true;
  sessionSet(ADMIN_KEY, "1");
  adminLoginForm.reset();
  renderAdminState();
  setEditingMode(null);
  vehicleName.focus();
});

adminLogout.addEventListener("click", () => {
  isAdmin = false;
  sessionRemove(ADMIN_KEY);
  editingId = null;
  pendingImages = [];
  photoTask = null;
  photoFailed = false;
  photoRequestId++;
  renderAdminState();
  adminUser.focus();
});

vehiclePhoto.addEventListener("change", () => {
  const files = Array.from(vehiclePhoto.files || []);
  vehiclePhoto.value = "";
  if (!files.length) return;

  const room = MAX_PHOTOS - pendingImages.length;
  if (room <= 0) {
    vehicleError.textContent = `You can add up to ${MAX_PHOTOS} photos per vehicle.`;
    vehicleError.hidden = false;
    return;
  }

  const batch = files.slice(0, room);
  const skipped = files.length - batch.length;
  vehicleError.hidden = true;
  photoFailed = false;
  const requestId = ++photoRequestId;
  vehiclePhotoHint.textContent = "Processing photos…";

  photoTask = (async () => {
    for (const file of batch) {
      const dataUrl = await processPhotoFile(file);
      if (requestId !== photoRequestId) return;
      pendingImages.push(dataUrl);
      updatePhotoPreview();
    }
    if (requestId === photoRequestId) {
      updatePhotoPreview();
      if (skipped > 0) {
        vehiclePhotoHint.textContent = `Added ${batch.length} photo${batch.length === 1 ? "" : "s"} (${MAX_PHOTOS} max). ${skipped} skipped.`;
      }
    }
  })()
    .catch((error) => {
      if (requestId !== photoRequestId) return;
      photoFailed = true;
      vehicleError.textContent = error.message;
      vehicleError.hidden = false;
      updatePhotoPreview();
    })
    .finally(() => {
      if (requestId === photoRequestId) photoTask = null;
    });
});

vehiclePhotoPreview.addEventListener("click", (event) => {
  const button = event.target.closest(".photo-thumb-remove");
  if (!button) return;
  const index = Number(button.dataset.index);
  if (!Number.isInteger(index) || index < 0 || index >= pendingImages.length) return;
  pendingImages.splice(index, 1);
  vehicleError.hidden = true;
  updatePhotoPreview();
});

vehiclePhotoRemove.addEventListener("click", () => {
  photoRequestId++;
  photoTask = null;
  photoFailed = false;
  pendingImages = [];
  vehiclePhoto.value = "";
  vehicleError.hidden = true;
  updatePhotoPreview();
});

vehicleForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdmin) return;

  if (photoTask) {
    try { await photoTask; } catch (_) { /* handled in the photo handler */ }
  }
  if (photoFailed) {
    vehicleError.hidden = false;
    return;
  }

  const name = vehicleName.value.trim();
  const year = Number(vehicleYear.value);
  const mileage = Number(vehicleMileage.value);
  const price = Number(vehiclePrice.value);
  const category = vehicleCategory.value;
  const label = vehicleLabel.value.trim();
  const color = asSafeColor(vehicleColor.value);

  const valid = name !== "" && Number.isFinite(year) && year >= 1990 && year <= 2030 &&
    Number.isFinite(mileage) && mileage >= 0 && Number.isFinite(price) && price >= 0 &&
    CATEGORIES.has(category);

  if (!valid) {
    vehicleError.textContent = "Please fill in all required fields correctly.";
    vehicleError.hidden = false;
    return;
  }

  const snapshot = snapshotInventory();
  const existing = editingId !== null ? cars.find((car) => car.id === editingId) : null;
  const fields = {
    name,
    year: Math.round(year),
    mileage: Math.round(mileage),
    price: Math.round(price),
    category,
    imageLabel: (label || name.split(/\s+/)[0]).toUpperCase().slice(0, 12),
    imageColor: color,
  };

  let savedCar;
  if (existing) {
    Object.assign(existing, fields);
    if (pendingImages.length) existing.images = pendingImages.slice();
    else delete existing.images;
    delete existing.image; // legacy single-photo field
    if (seedIds.has(existing.id)) editedSeedIds.add(existing.id);
    savedCar = existing;
  } else {
    savedCar = { id: nextCarId++, ...fields };
    if (pendingImages.length) savedCar.images = pendingImages.slice();
    cars.push(savedCar);
  }

  if (!saveInventory()) {
    restoreInventory(snapshot);
    vehicleError.textContent = "Browser storage is full. Try fewer or smaller photos, or remove another vehicle.";
    vehicleError.hidden = false;
    return;
  }

  const wasEditing = Boolean(existing);
  const savedId = savedCar.id;
  adminDialog.close();
  renderInventory();

  if (!wasEditing) {
    // Reset filters/sort so the new vehicle is immediately visible, then show it.
    clearFilters.click();
  }
  const card = grid.querySelector(`.car-card[data-id="${savedId}"]`);
  if (card && !card.hidden) {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }
});

// Sticky header shadow on scroll
function updateHeader() {
  header.classList.toggle("scrolled", window.scrollY > 12);
}
window.addEventListener("scroll", updateHeader, { passive: true });

/* ---------- Init ---------- */
renderCards();
inventoryReady = true;
renderAdminState();
updateHeader();
