/* ---------- Shared inventory data, persistence and helpers ---------- */
// Used by both the home page (script.js) and the vehicle detail page (vehicle.js).
// Prices are randomized once per page load, rounded to whole thousands.
// Admin edits to a vehicle are saved and keep their edited values on reload.
const PRICE_MIN = 600_000;
const PRICE_MAX = 5_890_000;
const randomPrice = () =>
  (Math.floor(Math.random() * ((PRICE_MAX - PRICE_MIN) / 1000 + 1)) + PRICE_MIN / 1000) * 1000;

const seedCars = [
  { id: 1,  name: "Toyota RAV4",        year: 2022, mileage: 28400,  price: randomPrice(), category: "SUV",       imageLabel: "RAV4",       imageColor: "#1e2326" },
  { id: 2,  name: "Honda Civic",        year: 2021, mileage: 41200,  price: randomPrice(), category: "Sedan",     imageLabel: "CIVIC",      imageColor: "#232026" },
  { id: 3,  name: "Ford F-150",         year: 2020, mileage: 56800,  price: randomPrice(), category: "Truck",     imageLabel: "F-150",      imageColor: "#20242a" },
  { id: 4,  name: "Mazda CX-5",         year: 2023, mileage: 18200,  price: randomPrice(), category: "SUV",       imageLabel: "CX-5",       imageColor: "#26221f" },
  { id: 5,  name: "Volkswagen Golf",    year: 2019, mileage: 63500,  price: randomPrice(), category: "Hatchback", imageLabel: "GOLF",       imageColor: "#1d2424" },
  { id: 6,  name: "Hyundai Elantra",    year: 2022, mileage: 33100,  price: randomPrice(), category: "Sedan",     imageLabel: "ELANTRA",    imageColor: "#242225" },
  { id: 7,  name: "Jeep Wrangler",      year: 2021, mileage: 39700,  price: randomPrice(), category: "SUV",       imageLabel: "WRANGLER",   imageColor: "#222620" },
  { id: 8,  name: "Toyota Tacoma",      year: 2018, mileage: 74200,  price: randomPrice(), category: "Truck",     imageLabel: "TACOMA",     imageColor: "#202325" },
  { id: 9,  name: "Honda Fit",          year: 2020, mileage: 46800,  price: randomPrice(), category: "Hatchback", imageLabel: "FIT",        imageColor: "#252322" },
  { id: 10, name: "Subaru Outback",     year: 2023, mileage: 14900,  price: randomPrice(), category: "SUV",       imageLabel: "OUTBACK",    imageColor: "#1f2426" }
];

const seedIds = new Set(seedCars.map((car) => car.id));
const CATEGORIES = new Set(["SUV", "Sedan", "Hatchback", "Truck"]);
const MAX_PHOTOS = 6;
const MAX_PHOTO_EDGE = 900;
const PHOTO_QUALITY = 0.8;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const INVENTORY_KEY = "ngato-inventory";
const LEGACY_UPLOADS_KEY = "ngato-uploads";

function storageGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (_) {
    return false;
  }
}

/* ---------- Helpers ---------- */
const escapeHTML = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

const asSafeColor = (value, fallback = "#1e2326") =>
  typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;

const asSafePhoto = (value) =>
  typeof value === "string" && /^data:image\/(jpeg|png|webp);base64,/i.test(value) ? value : "";

const asSafePhotos = (value) => {
  if (!Array.isArray(value)) return [];
  const photos = [];
  value.forEach((photo) => {
    const safe = asSafePhoto(photo);
    if (safe) photos.push(safe);
  });
  return photos.slice(0, MAX_PHOTOS);
};

function normalizeStoredCar(raw, fallbackId) {
  if (!raw || typeof raw !== "object") return null;
  const id = Number(raw.id) || fallbackId;
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  const year = Number(raw.year);
  const mileage = Number(raw.mileage);
  const price = Number(raw.price);
  if (!id || !name || !Number.isFinite(year) || !Number.isFinite(mileage) || !Number.isFinite(price)) return null;

  const car = {
    id,
    name,
    year: Math.round(year),
    mileage: Math.max(0, Math.round(mileage)),
    price: Math.max(0, Math.round(price)),
    category: CATEGORIES.has(raw.category) ? raw.category : "SUV",
    imageLabel: (typeof raw.imageLabel === "string" && raw.imageLabel.trim()
      ? raw.imageLabel.trim()
      : name.split(/\s+/)[0]).toUpperCase().slice(0, 12),
    imageColor: asSafeColor(raw.imageColor),
  };

  let photos = asSafePhotos(raw.images);
  if (!photos.length) {
    // Backwards compatibility with the earlier single-photo format.
    const legacy = asSafePhoto(raw.image);
    if (legacy) photos = [legacy];
  }
  if (photos.length) car.images = photos;
  return car;
}

/* ---------- Load inventory (seeds + admin changes from localStorage) ---------- */
// Saved shape: { uploads: [...], edits: { [seedId]: car }, deleted: [seedId], nextId }
// Optional seedPrices keeps seed prices consistent when moving from the home
// page to a vehicle detail page within the same browser tab.
function loadInventory(seedPrices) {
  const priceFor = (car) => {
    const shared = seedPrices && Number(seedPrices[car.id]);
    return Number.isFinite(shared) && shared >= PRICE_MIN && shared <= PRICE_MAX ? shared : car.price;
  };
  const cars = seedCars.map((car) => ({ ...car, price: priceFor(car) }));
  const editedSeedIds = new Set();
  const deletedSeedIds = new Set();
  let nextCarId = Math.max(...seedCars.map((car) => car.id)) + 1;

  let saved = null;
  try {
    saved = JSON.parse(storageGet(INVENTORY_KEY) || "null");
  } catch (_) {
    saved = null;
  }

  // One-time migration of uploads saved by the earliest version of the site.
  if (!saved || typeof saved !== "object") {
    let legacy = [];
    try {
      legacy = JSON.parse(storageGet(LEGACY_UPLOADS_KEY) || "[]");
    } catch (_) {
      legacy = [];
    }
    saved = { uploads: Array.isArray(legacy) ? legacy : [], edits: {}, deleted: [], nextId: 0 };
  }

  (Array.isArray(saved.deleted) ? saved.deleted : []).forEach((rawId) => {
    const id = Number(rawId);
    if (!seedIds.has(id)) return;
    deletedSeedIds.add(id);
    const index = cars.findIndex((car) => car.id === id);
    if (index !== -1) cars.splice(index, 1);
  });

  if (saved.edits && typeof saved.edits === "object") {
    Object.keys(saved.edits).forEach((key) => {
      const id = Number(key);
      if (!seedIds.has(id)) return;
      const current = cars.find((car) => car.id === id);
      const edited = normalizeStoredCar(saved.edits[key], id);
      if (!current || !edited) return;
      edited.id = id;
      Object.assign(current, edited);
      editedSeedIds.add(id);
    });
  }

  (Array.isArray(saved.uploads) ? saved.uploads : []).forEach((raw) => {
    const id = raw && Number(raw.id);
    if (!id || cars.some((car) => car.id === id)) return;
    const car = normalizeStoredCar(raw, id);
    if (car) cars.push(car);
  });

  // saved.nextId is the next free id; never reuse an id already in use.
  nextCarId = Math.max(
    Number(saved.nextId) || 0,
    ...seedCars.map((car) => car.id + 1),
    ...cars.map((car) => car.id + 1)
  );

  return { cars, editedSeedIds, deletedSeedIds, nextCarId };
}

/* Simple car silhouette used when a vehicle has no uploaded photos */
const silhouetteSVG = `
  <svg class="car-silhouette" viewBox="0 0 120 52" aria-hidden="true">
    <path d="M6 36 L10 24 Q13 19 22 18 L38 17 L50 8 Q53 6 60 6 L82 6 Q88 6 92 10 L102 19 L110 21 Q115 22 115 28 L115 36 M6 36 L115 36" />
    <path d="M39 17 L50 9 L60 9 L60 17 M64 9 L82 9 Q87 9 90 13 L97 18 L64 18 Z" />
    <circle cx="32" cy="37" r="8" />
    <circle cx="32" cy="37" r="3" />
    <circle cx="92" cy="37" r="8" />
    <circle cx="92" cy="37" r="3" />
  </svg>`;
