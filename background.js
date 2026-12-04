let setMap = {};
const REMOTE_SET_MAP_URL = "https://mtgwishboard.vercel.app/setnames.json";
const LOCAL_SET_MAP_URL = "http://localhost:5173/setnames.json";

// Load set names mapping
async function loadSetMap() {
  if (Object.keys(setMap).length > 0) return;

  try {
    // Try to get from storage first
    const data = await chrome.storage.local.get(['setMap', 'setMapTimestamp']);
    const oneDay = 24 * 60 * 60 * 1000;
    
    if (data.setMap && data.setMapTimestamp && (Date.now() - data.setMapTimestamp < oneDay)) {
      setMap = data.setMap;
      return;
    }

    // Try Remote Vercel
    try {
      const response = await fetch(REMOTE_SET_MAP_URL);
      if (response.ok) {
        const rawMap = await response.json();
        setMap = { ...rawMap };
        for (const [name, code] of Object.entries(rawMap)) {
          setMap[name.toLowerCase()] = code;
        }
        await chrome.storage.local.set({ setMap: setMap, setMapTimestamp: Date.now() });
        return;
      }
    } catch (e) {}

    // Try Localhost (Dev fallback)
    try {
      const response = await fetch(LOCAL_SET_MAP_URL);
      if (response.ok) {
        const rawMap = await response.json();
        setMap = { ...rawMap };
        for (const [name, code] of Object.entries(rawMap)) {
          setMap[name.toLowerCase()] = code;
        }
        return;
      }
    } catch (e) {}

  } catch (e) {
    console.error("Critical failure in loadSetMap", e);
  }
}

function normalizeName(str) {
  if (!str) return "";
  return str.toLowerCase()
    .replace(/-/g, ' ')
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NON_MTG_GAME_REGEX = /\b(pok[eé]mon|yu-?gi-?oh|one piece|lorcana|flesh and blood|star wars|digimon|dragon ball|union arena|weiss schwarz|vanguard|riftbound|gundam|shadowverse|metazoo|grand archive|warhammer|dungeons and dragons|board game|miniature|comic|trade paperback|manga|graphic novel)\b/i;
const SEALED_OR_SUPPLY_TYPE_REGEX = /\b(sealed|booster|box|sleeve|playmat|binder|deck box|supplies|apparel|accessory|accessories)\b/i;

function isLikelyNonMtgSingle(product, queryText) {
  const type = String(product.type || "");
  const vendor = String(product.vendor || "");
  const title = String(product.title || "");
  const tagsText = Array.isArray(product.tags) ? product.tags.join(" ") : "";

  // Filter out Art Series / Art Cards across all stores (even when product_type is "Magic: The Gathering Singles")
  const wantsArtSeries = /\b(art\s+card|art\s+series)\b/i.test(queryText || "");
  if (
    !wantsArtSeries &&
    (/\b(art\s+card|art\s+series)\b/i.test(title) ||
      /\b(art\s+card|art\s+series)\b/i.test(vendor) ||
      /\b(art\s+card|art\s+series)\b/i.test(type) ||
      /\b(art\s+card|art\s+series)\b/i.test(tagsText))
  ) {
    return true;
  }

  const explicitlyMtgSingle = /\b(mtg|magic)\b/i.test(type) && /\bsingles?\b/i.test(type);
  if (explicitlyMtgSingle) {
    return false;
  }

  if (NON_MTG_GAME_REGEX.test(type) || NON_MTG_GAME_REGEX.test(vendor)) {
    return true;
  }
  if (SEALED_OR_SUPPLY_TYPE_REGEX.test(type)) {
    return true;
  }
  return false;
}

const CONDITION_RANK = {
  NM: 0,
  LP: 1,
  MP: 2,
  HP: 3,
  DMG: 4
};

const SPECIAL_FOIL_PATTERNS = [
  { regex: /\bdouble\s+rainbow\s+foil\b/i, label: "Double Rainbow Foil" },
  { regex: /\bstep[- ]and[- ]compleat\s+foil\b/i, label: "Step-and-Compleat Foil" },
  { regex: /\boil\s+slick\s+raised\s+foil\b/i, label: "Oil Slick Raised Foil" },
  { regex: /\boil\s+slick\s+foil\b/i, label: "Oil Slick Foil" },
  { regex: /\bfirst[- ]place\s+foil\b/i, label: "First-Place Foil" },
  { regex: /\binvisible\s+ink\s+foil\b/i, label: "Invisible Ink Foil" },
  { regex: /\bneon\s+ink\s+foil\b/i, label: "Neon Ink Foil" },
  { regex: /\bconfetti\s+foil\b/i, label: "Confetti Foil" },
  { regex: /\bfracture\s+foil\b/i, label: "Fracture Foil" },
  { regex: /\btextured\s+foil\b/i, label: "Textured Foil" },
  { regex: /\bsurge\s+foil\b/i, label: "Surge Foil" },
  { regex: /\bgalaxy\s+foil\b/i, label: "Galaxy Foil" },
  { regex: /\bhalo\s+foil\b/i, label: "Halo Foil" },
  { regex: /\braised\s+foil\b/i, label: "Raised Foil" },
  { regex: /\brainbow\s+foil\b/i, label: "Rainbow Foil" },
  { regex: /\bripple\s+foil\b/i, label: "Ripple Foil" },
  { regex: /\bgilded\s+foil\b/i, label: "Gilded Foil" },
  { regex: /\bmana\s+foil\b/i, label: "Mana Foil" },
  { regex: /\bsilver\s+foil\b/i, label: "Silver Foil" },
  { regex: /\bshattered\s+foil\b/i, label: "Shattered Foil" },
  { regex: /\b(?:foil[- ]?etched|etched[- ]?foil)\b/i, label: "Etched Foil" },
  { regex: /\bserialized\b/i, label: "Serialized Foil" }
];

function mapCondition(rawText) {
  if (!rawText) return "";
  const text = String(rawText).trim();
  if (!text || /^default title$/i.test(text)) return "";

  // Order matters: check specific "* Played" terms before generic "Played" / "PL"
  if (/\b(slightly\s*played|lightly\s*played|sp|lp|ex|excellent)\b/i.test(text)) {
    return "LP";
  }
  if (/\b(moderately\s*played|mp)\b/i.test(text)) {
    return "MP";
  }
  if (/\b(heavily\s*played|hp)\b/i.test(text)) {
    return "HP";
  }
  if (/\b(damaged|dmg|poor)\b/i.test(text)) {
    return "DMG";
  }
  if (/\b(near\s*mint|nm-mint|nm|mint)\b/i.test(text)) {
    return "NM";
  }
  // Face to Face uses "PL" / "Played" -> map to MP
  if (/\b(played|pl)\b/i.test(text)) {
    return "MP";
  }
  return "";
}

function parseFoilFrom401(title, tags) {
  let foilTagVal = "";
  let finishTagVal = "";
  if (Array.isArray(tags)) {
    for (const tag of tags) {
      if (typeof tag !== "string") continue;
      if (/^foil or non-foil_/i.test(tag)) {
        foilTagVal = tag.replace(/^foil or non-foil_/i, "").trim();
      } else if (/^finish_/i.test(tag)) {
        finishTagVal = tag.replace(/^finish_/i, "").trim();
      }
    }
  }

  // Non-Foil tag -> leave blank
  if (/\bnon[- ]?foil\b/i.test(foilTagVal) || /^normal$/i.test(finishTagVal)) {
    return "";
  }

  const isFoil =
    (foilTagVal && /\bfoil\b/i.test(foilTagVal)) ||
    (finishTagVal && !/^normal$/i.test(finishTagVal));

  if (!isFoil) return "";

  // Check Finish_ tag for special finishes (e.g. Finish_Etched -> "Etched Foil")
  if (finishTagVal && !/^foil$/i.test(finishTagVal)) {
    if (/^etched$/i.test(finishTagVal)) return "Etched Foil";
    if (/\bfoil\b/i.test(finishTagVal)) return finishTagVal;
    return `${finishTagVal} Foil`;
  }

  // For special foils tagged as Finish_Foil (e.g. Surge Foil), check parenthesized label in title
  if (title) {
    const parenMatches = title.match(/\(([^)]+)\)/g) || [];
    for (const seg of parenMatches) {
      const inner = seg.slice(1, -1).trim();
      if (/\bnon[- ]?foil\b/i.test(inner)) continue;
      if (/^etched$/i.test(inner)) return "Etched Foil";
      if (/\bfoil\b/i.test(inner) && !/^(?:traditional\s+)?foil$/i.test(inner)) {
        return inner;
      }
    }
  }

  return "Foil";
}

function parseFoilFromF2F(title) {
  if (!title) return "";
  const bracketMatches = title.match(/\[([^\]]+)\]/g) || [];
  for (const seg of bracketMatches) {
    const inner = seg.slice(1, -1).trim();
    if (/foil/i.test(inner)) {
      if (/^non[- ]?foil$/i.test(inner)) return "";
      return inner;
    }
  }
  return "";
}

function parseFoilFromVariantName(variantText) {
  if (!variantText) return "";
  if (/\bnon[- ]?foil\b/i.test(variantText)) return "";
  if (!/\b(foil|etched)\b/i.test(variantText)) return "";

  for (const { regex, label } of SPECIAL_FOIL_PATTERNS) {
    if (regex.test(variantText)) return label;
  }
  if (/\betched\b/i.test(variantText)) return "Etched Foil";
  return "Foil";
}

function parseProductFoil(title, tags, storeId) {
  // 401 Games: parse from tags ("Foil or Non-Foil_" + "Finish_"), with title parenthetical for Surge/special foils
  if (storeId === "store_401") {
    return parseFoilFrom401(title, tags);
  }
  // Face to Face: parse the square bracket containing "foil" in title
  if (storeId === "store_f2f") {
    return parseFoilFromF2F(title);
  }
  // House of Cards: foil comes strictly from product .js variant names; leave blank if no .js
  if (storeId === "store_houseofcards") {
    return "";
  }

  // Generic fallback for secondary retailers (no nameRegex dependency)
  if (Array.isArray(tags)) {
    for (const tag of tags) {
      if (typeof tag !== "string") continue;
      if (/^(?:foil or non-foil|finish)[_:]/i.test(tag)) {
        const val = tag.replace(/^(?:foil or non-foil|finish)[_:]/i, "").trim();
        if (/\b(non[- ]?foil|normal)\b/i.test(val)) return "";
        if (/^etched$/i.test(val)) return "Etched Foil";
        if (/foil/i.test(val)) return /^foil$/i.test(val) ? "Foil" : val;
      }
    }
  }
  const fromBracket = parseFoilFromF2F(title);
  if (fromBracket) return fromBracket;
  const parenMatches = (title || "").match(/\(([^)]+)\)/g) || [];
  for (const seg of parenMatches) {
    const inner = seg.slice(1, -1).trim();
    if (/\bnon[- ]?foil\b/i.test(inner)) return "";
    if (/foil/i.test(inner)) return /^foil$/i.test(inner) ? "Foil" : inner;
  }
  return "";
}

function parseProductArt(title, baseName, rawSet) {
  let meta = title || "";
  if (baseName && meta.toLowerCase().startsWith(baseName.toLowerCase())) {
    meta = meta.slice(baseName.length);
  }
  if (rawSet) {
    const escapedSet = rawSet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    meta = meta.replace(new RegExp(`\\[\\s*${escapedSet}\\s*\\]|\\(\\s*${escapedSet}\\s*\\)`, 'i'), '');
  }
  if (/\bextended[- ]?art\b/i.test(meta)) return "Extended Art";
  if (/\bborderless\b/i.test(meta)) {
    if (/\banime\b/i.test(meta)) return "Borderless Anime";
    if (/\bposter\b/i.test(meta)) return "Borderless Poster";
    return "Borderless";
  }
  if (/\bshowcase\b/i.test(meta)) return "Showcase";
  if (/\b(?:retro[- ]?frame|old[- ]?border|timeshifted)\b/i.test(meta)) return "Retro Frame";
  if (/\bfull[- ]?art\b/i.test(meta)) return "Full Art";
  if (/\b(?:alternate[- ]?art|alt[- ]?art|anime|manga|poster)\b/i.test(meta)) return "Alt Art";
  if (/\btextless\b/i.test(meta)) return "Textless";
  return "";
}

function buildVariantUrl(productUrl, variantId) {
  if (!productUrl) return "";
  if (!variantId || !productUrl.includes('/products/')) return productUrl;
  const base = productUrl.split('?')[0];
  return `${base}?variant=${variantId}`;
}

function buildUbeCardsUrl(product, baseName) {
  const img = product.image || product.featured_image?.url || "";
  const idMatch = String(img).match(/\/files\/(\d+)[-_.\s]/);
  if (idMatch) {
    const pid = idMatch[1];
    const setSlug = (product.vendor || "mtg")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "mtg";
    const cardSlug = (baseName || product.handle || "card")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "card";
    return `https://www.ubecards.com/mtg/singles/${setSlug}/${cardSlug}-p${pid}`;
  }
  return `https://www.ubecards.com/search?q=${encodeURIComponent(baseName || product.title || "")}`;
}

function resolveItemFromVariants(item, variants, foilLabel, minCondition = 'DMG') {
  const maxRank = CONDITION_RANK[minCondition] ?? 4;
  const hasKnownConditions = variants.some(v => v.condition && CONDITION_RANK[v.condition] !== undefined);
  const qualifying = hasKnownConditions
    ? variants.filter(v => v.condition && CONDITION_RANK[v.condition] <= maxRank)
    : variants;

  const inStockQualifying = qualifying
    .filter(v => v.available)
    .sort((a, b) => {
      if (a.price !== b.price) return a.price - b.price;
      return (CONDITION_RANK[a.condition] ?? 99) - (CONDITION_RANK[b.condition] ?? 99);
    });

  if (inStockQualifying.length > 0) {
    const best = inStockQualifying[0];
    return {
      ...item,
      foil: foilLabel,
      price: best.price,
      available: true,
      condition: best.condition || "",
      variantId: best.id,
      url: buildVariantUrl(item.baseUrl || item.url, best.id),
      variants
    };
  }

  const sortedQualifying = [...qualifying].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    return (CONDITION_RANK[a.condition] ?? 99) - (CONDITION_RANK[b.condition] ?? 99);
  });

  if (sortedQualifying.length > 0) {
    const fallback = sortedQualifying[0];
    return {
      ...item,
      foil: foilLabel,
      price: fallback.price,
      available: false,
      condition: fallback.condition || "",
      variantId: fallback.id,
      url: buildVariantUrl(item.baseUrl || item.url, fallback.id),
      variants
    };
  }

  return {
    ...item,
    foil: foilLabel,
    available: false,
    condition: "",
    variants
  };
}

const productJsCache = new Map();
const PRODUCT_JS_CACHE_TTL = 5 * 60 * 1000;

async function fetchProductJs(productUrl) {
  try {
    const baseUrl = productUrl.split('?')[0];
    const jsUrl = baseUrl + ".js";
    const cached = productJsCache.get(jsUrl);
    if (cached && (Date.now() - cached.timestamp < PRODUCT_JS_CACHE_TTL)) {
      return cached.data;
    }

    const res = await fetch(jsUrl);
    if (!res.ok) {
      console.warn(`Variant fetch skipped (${res.status}) for ${jsUrl}`);
      return null;
    }
    const data = await res.json();
    productJsCache.set(jsUrl, { data, timestamp: Date.now() });
    return data;
  } catch (e) {
    console.warn(`Variant fetch failed for ${productUrl}:`, e);
    return null;
  }
}

async function enrichItemWithVariants(item, minCondition = 'DMG') {
  const productData = await fetchProductJs(item.apiUrl || item.baseUrl || item.url);
  if (!productData || !Array.isArray(productData.variants) || productData.variants.length === 0) {
    return [item];
  }

  const parsedVariants = productData.variants.map(v => {
    const labelText = [v.title, v.option1, v.option2, v.option3].filter(Boolean).join(' ');
    const price = typeof v.price === 'number' ? v.price / 100 : parseFloat(v.price);
    const variantFoilLabel = parseFoilFromVariantName(labelText);
    const isVariantFoil = Boolean(variantFoilLabel);
    return {
      id: v.id,
      title: v.title || "",
      condition: mapCondition(labelText),
      price: Number.isFinite(price) ? price : item.price,
      available: Boolean(v.available),
      isVariantFoil,
      variantFoilLabel
    };
  });

  const foilVariants = parsedVariants.filter(v => v.isVariantFoil);
  const nonFoilVariants = parsedVariants.filter(v => !v.isVariantFoil);
  const isMultiFinish = foilVariants.length > 0 && nonFoilVariants.length > 0;

  if (isMultiFinish) {
    // e.g. House of Cards combines Non-Foil and Foil variants under one listing -> split into 2 rows
    const foilLabel = item.foil || foilVariants.find(v => v.variantFoilLabel)?.variantFoilLabel || "Foil";
    const nonFoilClean = nonFoilVariants.map(({ id, title, condition, price, available }) => ({
      id, title, condition, price, available
    }));
    const foilClean = foilVariants.map(({ id, title, condition, price, available }) => ({
      id, title, condition, price, available
    }));
    return [
      resolveItemFromVariants(item, nonFoilClean, "", minCondition),
      resolveItemFromVariants(item, foilClean, foilLabel, minCondition)
    ];
  }

  const resolvedFoil = foilVariants.length > 0
    ? (item.foil || foilVariants.find(v => v.variantFoilLabel)?.variantFoilLabel || "Foil")
    : item.foil;
  const cleanVariants = parsedVariants.map(({ id, title, condition, price, available }) => ({
    id, title, condition, price, available
  }));

  return [resolveItemFromVariants(item, cleanVariants, resolvedFoil, minCondition)];
}

const DEFAULT_VENDORS = [
  {
    "id": "store_401",
    "name": "401 Games",
    "url": "https://store.401games.ca",
    "queryTemplate": "product_type:\"Magic: The Gathering Singles\" {rawQuery}",
    "parser": {
      "type": "vendor_set",
      "nameRegex": "^(.+?)(?:\\s+[\\(-]|$)"
    }
  },
  {
    "id": "store_f2f",
    "name": "Face to Face",
    "url": "https://facetofacegames.com",
    "queryTemplate": "vendor:Magic {normalizedQuery}",
    "parser": {
      "type": "title_brackets_ftf",
      "nameRegex": "^([^\\[]+)",
      "setRegex": "\\[([^\\]]+)\\]"
    }
  },
  {
    "id": "store_emmetts",
    "name": "Emmett's Toy Stop",
    "url": "https://emmettstoystop.com",
    "queryTemplate": "\"{rawQuery}\" product_type:\"MTG Single\"",
    "parser": {
      "type": "title_brackets_or_paren",
      "nameRegex": "^(.+?)(?:\\s+\\()",
      "setRegex": "\\[([^\\]]+)\\]",
      "fallbackSetRegex": "\\(([^)]+)\\)"
    }
  },
  {
    "id": "store_hobbiesville",
    "name": "Hobbiesville",
    "url": "https://hobbiesville.com",
    "queryTemplate": "tag:Brands_Magicthegathering product_type:Single {rawQuery}",
    "parser": {
      "type": "vendor_set",
      "nameRegex": "^(.+?)(?:\\s+[\\(-]|$)"
    }
  },
  {
    "id": "store_houseofcards",
    "name": "House of Cards",
    "url": "https://houseofcards.ca",
    "queryTemplate": "product_type:\"MTG Single\" {rawQuery}",
    "parser": {
      "type": "title_brackets",
      "nameRegex": "^([^(\\[]+)",
      "setRegex": "\\[([^\\]]+)\\]"
    }
  }
];

let vendorsConfig = [...DEFAULT_VENDORS];
const REMOTE_VENDORS_URL = "https://mtgwishboard.vercel.app/vendors.json";
const LOCAL_VENDORS_URL = "http://localhost:5173/vendors.json";

async function loadVendorsConfig(force = false) {
  try {
    const data = await chrome.storage.local.get(['vendorsConfig', 'vendorsConfigTimestamp']);
    const fiveMinutes = 5 * 60 * 1000;
    
    if (!force && data.vendorsConfig && data.vendorsConfigTimestamp && (Date.now() - data.vendorsConfigTimestamp < fiveMinutes)) {
      vendorsConfig = data.vendorsConfig;
      return;
    }

    const cb = `?_cb=${Date.now()}`;

    // Try Localhost (Dev)
    try {
      const response = await fetch(LOCAL_VENDORS_URL + cb);
      if (response.ok) {
        vendorsConfig = await response.json();
        await chrome.storage.local.set({ vendorsConfig: vendorsConfig, vendorsConfigTimestamp: Date.now() });
        return;
      }
    } catch (e) {}

    // Try Remote Vercel
    try {
      const response = await fetch(REMOTE_VENDORS_URL + cb);
      if (response.ok) {
        vendorsConfig = await response.json();
        await chrome.storage.local.set({ vendorsConfig: vendorsConfig, vendorsConfigTimestamp: Date.now() });
        return;
      }
    } catch (e) {}

    if (data.vendorsConfig && data.vendorsConfig.length >= DEFAULT_VENDORS.length) {
      vendorsConfig = data.vendorsConfig;
    } else {
      vendorsConfig = [...DEFAULT_VENDORS];
    }
  } catch (e) {
    console.error("Failure loading vendors config", e);
  }
}

async function resolveVariant(storeUrl, productUrl) {
  try {
    // Construct the correct absolute URL for the .js endpoint
    let baseUrl = productUrl;
    if (productUrl.startsWith('/')) {
      baseUrl = storeUrl.replace(/\/$/, '') + productUrl;
    }
    
    const jsUrl = baseUrl.split('?')[0] + ".js";
    console.log("Resolving variant from:", jsUrl);
    
    const res = await fetch(jsUrl);
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    
    const product = await res.json();
    
    // Pick the first available variant, or first variant if none are available
    const variant = product.variants.find(v => v.available) || product.variants[0];
    
    if (variant) {
      console.log("Found variant ID:", variant.id, "for", baseUrl);
      return variant.id;
    }
    return null;
  } catch (e) {
    console.error("Error resolving variant for", productUrl, e);
    return null;
  }
}

async function internalSearch(query, options = {}) {
  await loadSetMap();
  await loadVendorsConfig();
  const rawQuery = query.trim();
  const frontFaceQuery = rawQuery.split(/\s+\/\/\s+/)[0].trim();
  const normalizedQuery = normalizeName(rawQuery);
  const normalizedFrontFace = normalizeName(frontFaceQuery);

  // Load store settings
  const storageData = await chrome.storage.local.get(['settings']);
  const settings = storageData.settings || {};
  const useScryfall = settings.useScryfall !== false;

  const enabledStores = {};
  vendorsConfig.forEach(store => {
    if (options.onlyStores) {
      enabledStores[store.name] = options.onlyStores.includes(store.name);
    } else {
      enabledStores[store.name] = settings[store.id] ?? true;
    }
  });

  const searchTasks = [];
  for (const store of vendorsConfig) {
    if (enabledStores[store.name]) {
      const origin = store.url;
      const hasPerm = await new Promise((resolve) => {
        chrome.permissions.contains({ origins: [origin + '/*'] }, (result) => {
          resolve(!!result);
        });
      });

      if (hasPerm) {
        // Send plain card name (no product_type:/tag:/vendor: operators) to avoid Shopify WAF HTML challenges
        const q = frontFaceQuery || rawQuery;
        searchTasks.push({ store, q });
      } else {
        console.warn(`No permission for origin: ${origin}, skipping search.`);
      }
    }
  }

  if (searchTasks.length === 0) return [];

  const fetchPromises = searchTasks.map(async ({ store, q }) => {
    try {
      const cacheBuster = `&_cb=${Date.now()}`;
      const res = await fetch(`${store.url}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product${cacheBuster}`);
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        console.warn(`Skipping ${store.name}: HTTP ${res.status} (${contentType || 'non-JSON response'})`);
        return [];
      }
      const data = await res.json();
      const rawProducts = data.resources?.results?.products || [];
      const products = useScryfall
        ? rawProducts.filter(p => !isLikelyNonMtgSingle(p, rawQuery))
        : rawProducts;

      return products.map(p => {
        let baseName = p.title;
        let setCode = "???";
        let rawSet = "";

        const parser = store.parser || {};
        if (parser.type === "vendor_set") {
          const nameRegex = new RegExp(parser.nameRegex || "^(.+?)(?:\\s+[\\(-]|$)");
          const nameMatch = p.title.match(nameRegex);
          if (nameMatch) baseName = nameMatch[1].trim();
          rawSet = p.vendor || "";
          if (rawSet.toLowerCase() === store.name.toLowerCase() && p.type && p.type.includes(" - ")) {
            const parts = p.type.split(" - ");
            rawSet = parts[parts.length - 1].trim();
          }
          setCode = setMap[rawSet] || setMap[rawSet.toLowerCase()] || rawSet;
        } else if (parser.type === "title_brackets_ftf") {
          const nameRegex = new RegExp(parser.nameRegex || "^([^[]+)");
          const nameMatch = p.title.match(nameRegex);
          if (nameMatch) baseName = nameMatch[1].trim();
          const matches = p.title.match(/\[([^\]]+)\]/g);
          if (matches && matches.length >= 2) {
            rawSet = matches[matches.length - 2].substring(1, matches[matches.length - 2].length - 1);
            setCode = setMap[rawSet] || setMap[rawSet.toLowerCase()] || rawSet;
          }
        } else if (parser.type === "title_brackets_or_paren") {
          const nameRegex = new RegExp(parser.nameRegex || "^(.+?)(?:\\s+\\()");
          const nameMatch = p.title.match(nameRegex);
          if (nameMatch) baseName = nameMatch[1].trim();
          const bracketMatch = p.title.match(new RegExp(parser.setRegex || "\\[([^\\]]+)\\]"));
          if (bracketMatch) {
            rawSet = bracketMatch[1];
            setCode = setMap[rawSet] || setMap[rawSet.toLowerCase()] || rawSet;
          } else {
            const parenMatch = p.title.match(new RegExp(parser.fallbackSetRegex || "\\(([^)]+)\\)"));
            if (parenMatch) {
              rawSet = parenMatch[1];
              setCode = parenMatch[1].split('-')[0];
            }
          }
        } else if (parser.type === "title_brackets") {
          const nameRegex = new RegExp(parser.nameRegex || "^([^\\[]+)");
          const nameMatch = p.title.match(nameRegex);
          if (nameMatch) baseName = nameMatch[1].trim();
          const bracketMatch = p.title.match(new RegExp(parser.setRegex || "\\[([^\\]]+)\\]"));
          if (bracketMatch) {
            rawSet = bracketMatch[1];
            setCode = setMap[rawSet] || setMap[rawSet.toLowerCase()] || rawSet;
          } else if (p.body) {
            // Fallback for stores like Knowhere Comics that embed "<b>Set: </b>TMC #59" in body HTML
            const bodySetMatch = p.body.match(/Set:\s*<\/(?:b|strong|td)>\s*(?:<td[^>]*>\s*)?([A-Za-z0-9]{2,6})\b/i);
            if (bodySetMatch) {
              rawSet = bodySetMatch[1].trim();
              setCode = setMap[rawSet] || setMap[rawSet.toLowerCase()] || rawSet.toUpperCase();
            }
          }
        }

        const shopifyUrl = store.url + p.url;
        const buyUrl = store.id === "store_ubecard" ? buildUbeCardsUrl(p, baseName) : shopifyUrl;
        const priceMax = parseFloat(p.price_max);
        const priceMin = parseFloat(p.price_min);

        return {
          fullTitle: p.title,
          standardizedTitle: `${baseName}-${setCode}`,
          baseName: baseName,
          setCode: setCode,
          price: Number.isFinite(priceMax) ? priceMax : 0,
          priceMin: Number.isFinite(priceMin) ? priceMin : (Number.isFinite(priceMax) ? priceMax : 0),
          available: p.available,
          vendor: store.name,
          url: buyUrl,
          baseUrl: buyUrl.split('?')[0],
          apiUrl: shopifyUrl.split('?')[0],
          foil: parseProductFoil(p.title, p.tags, store.id),
          art: parseProductArt(p.title, baseName, rawSet),
          condition: ""
        };
      });
    } catch (e) {
      console.error(`Error querying store ${store.name}:`, e);
      return [];
    }
  });

  let allResults = (await Promise.all(fetchPromises)).flat();
  const seenUrls = new Set();

  const superClean = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanQuery = superClean(query);

  allResults = allResults.filter(item => {
    if (seenUrls.has(item.url)) return false;
    seenUrls.add(item.url);

    if (!useScryfall) {
      const cleanTitle = superClean(item.fullTitle);
      return cleanTitle.includes(cleanQuery);
    }

    const normalizedBaseName = normalizeName(item.baseName);
    const segments = item.baseName.split(/\s+\/\/\s+|\s+\/\s+|\s+-\s+/);
    const matchesTarget = (val) => val === normalizedQuery || val === normalizedFrontFace;
    return matchesTarget(normalizedBaseName) || segments.some(seg => matchesTarget(normalizeName(seg)));
  });

  // Per-vendor in-stock filtering + optional top-2 product .js enrichment
  const resultsByVendor = {};
  allResults.forEach(item => {
    if (!resultsByVendor[item.vendor]) resultsByVendor[item.vendor] = [];
    resultsByVendor[item.vendor].push(item);
  });

  const minCondition = options.minCondition || settings.minCondition || 'DMG';
  const shouldFetchVariants = Boolean(options.fetchVariants);
  const topNPerVendor = options.maxVariantsPerVendor ?? 2;

  const vendorEnrichmentPromises = Object.keys(resultsByVendor).map(async (vendor) => {
    const vendorResults = resultsByVendor[vendor];
    const inStock = vendorResults.filter(r => r.available);
    const chosen = inStock.length > 0 ? inStock : vendorResults;

    // Sort by availability then lowest price_min so top 2 .js fetches target the most competitive printings
    chosen.sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      const aMin = a.priceMin ?? a.price;
      const bMin = b.priceMin ?? b.price;
      if (aMin !== bMin) return aMin - bMin;
      return a.price - b.price;
    });

    if (!shouldFetchVariants) {
      return chosen;
    }

    const topItems = chosen.slice(0, topNPerVendor);
    const restItems = chosen.slice(topNPerVendor);
    const enrichedTop = [];

    // Fetch top 2 sequentially per vendor to avoid rate-limiting any single store
    for (let i = 0; i < topItems.length; i++) {
      if (i > 0) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      const expanded = await enrichItemWithVariants(topItems[i], minCondition);
      enrichedTop.push(...expanded);
    }

    return [...enrichedTop, ...restItems];
  });

  allResults = (await Promise.all(vendorEnrichmentPromises)).flat();

  allResults.sort((a, b) => {
    if (a.available !== b.available) {
      return a.available ? -1 : 1;
    }
    return a.price - b.price;
  });

  // If requested, resolve variant IDs for the top matches
  if (options.resolveVariantIds) {
    const resolutionTasks = allResults.map(async (item) => {
      const store = vendorsConfig.find(s => s.name === item.vendor);
      if (store) {
        item.variantId = await resolveVariant(store.url, item.url);
      }
      return item;
    });
    return await Promise.all(resolutionTasks);
  }

  return allResults;
}

// Handler for messages from the website (Dashboard)
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (message.action === "checkExtension") {
    sendResponse({ installed: true, version: chrome.runtime.getManifest().version });
    return true;
  } else if (message.action === "getSettings") {
    chrome.storage.local.get(['settings']).then(data => {
      sendResponse({ success: true, settings: data.settings || {} });
    });
    return true;
  } else if (message.action === "saveSettings") {
    chrome.storage.local.get(['settings']).then(data => {
      const merged = { ...(data.settings || {}), ...(message.settings || {}) };
      return chrome.storage.local.set({ settings: merged });
    }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  } else if (message.action === "openPriceCheck") {
    const cardName = message.cardName;
    const url = chrome.runtime.getURL(`popup.html?search=${encodeURIComponent(cardName)}`);
    chrome.windows.create({
      url: url,
      type: "popup",
      width: 650,
      height: 580
    });
    sendResponse({ success: true });
    return true;
  } else if (message.action === "performSearch") {
    internalSearch(message.query, message.options).then(results => {
      sendResponse({ success: true, results });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === "resolveVariant") {
    resolveVariant(message.storeUrl, message.productUrl).then(variantId => {
      sendResponse({ success: true, variantId });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === "checkPermissions") {
    const checkPromises = message.origins.map(origin => {
      return new Promise((resolve) => {
        chrome.permissions.contains({ origins: [origin + '/*'] }, (result) => {
          resolve({ origin, granted: !!result });
        });
      });
    });
    Promise.all(checkPromises).then(results => {
      sendResponse({ success: true, results });
    });
    return true;
  } else if (message.action === "getVendors") {
    loadVendorsConfig(true).then(() => {
      sendResponse({ success: true, vendors: vendorsConfig });
    });
    return true;
  }
});

// Handler for messages within the extension (Popup, Content Scripts)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "openPriceCheck") {
    const cardName = message.cardName;
    const url = chrome.runtime.getURL(`popup.html?search=${encodeURIComponent(cardName)}`);
    console.log("Opening internal price check for:", cardName, "URL:", url);
    chrome.windows.create({
      url: url,
      type: "popup",
      width: 650,
      height: 580
    });
    sendResponse({ success: true });
  } else if (message.action === "performSearch") {
    internalSearch(message.query, message.options).then(results => {
      sendResponse({ success: true, results });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === "resolveVariant") {
    resolveVariant(message.storeUrl, message.productUrl).then(variantId => {
      sendResponse({ success: true, variantId });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === "getSettings") {
    chrome.storage.local.get(['settings']).then(data => {
      sendResponse({ success: true, settings: data.settings || {} });
    });
    return true;
  } else if (message.action === "saveSettings") {
    chrome.storage.local.get(['settings']).then(data => {
      const merged = { ...(data.settings || {}), ...(message.settings || {}) };
      return chrome.storage.local.set({ settings: merged });
    }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  } else if (message.action === "checkPermissions") {
    const checkPromises = message.origins.map(origin => {
      return new Promise((resolve) => {
        chrome.permissions.contains({ origins: [origin + '/*'] }, (result) => {
          resolve({ origin, granted: !!result });
        });
      });
    });
    Promise.all(checkPromises).then(results => {
      sendResponse({ success: true, results });
    });
    return true;
  } else if (message.action === "getVendors") {
    loadVendorsConfig(true).then(() => {
      sendResponse({ success: true, vendors: vendorsConfig });
    });
    return true;
  }
});
