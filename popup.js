function formatFoilCell(foil) {
  if (!foil) return '';
  const trimmed = String(foil).trim();
  let display = '🎇';
  if (/^foil$/i.test(trimmed)) display = '⭐';
  else if (/\betched\b/i.test(trimmed)) display = '💫';
  else if (/\bsurge\b/i.test(trimmed)) display = '🌠';
  const safeTitle = trimmed.replace(/"/g, '&quot;');
  return `<span class="foil-badge" title="${safeTitle}">${display}</span>`;
}

const TABLE_COLUMNS = [
  { header: "Vendor", key: "vendor", render: (item) => `<div class="vendor-cell">${item.vendor}</div>` },
  { header: "Set", key: "setCode", render: (item) => `<div class="set-cell">${item.setCode}</div>` },
  { header: "Foil", key: "foil", render: (item) => `<div class="foil-cell">${formatFoilCell(item.foil)}</div>` },
  { header: "Art", key: "art", render: (item) => `<div class="art-cell">${item.art || ''}</div>` },
  { header: "Condition", key: "condition", render: (item) => `<div class="condition-cell">${item.condition || ''}</div>` },
  { header: "Availability", key: "available", render: (item) => item.available ? '<span class="status-in">In Stock</span>' : '<span class="status-out">Out of Stock</span>' },
  { header: "Price", key: "price", render: (item) => `<span class="price-cell">$${item.price.toFixed(2)}</span>` },
  { header: "", key: "url", render: (item) => `<a href="${item.url}" target="_blank" class="buy-btn">Buy</a>` }
];

const CONDITION_RANK = {
  NM: 0,
  LP: 1,
  MP: 2,
  HP: 3,
  DMG: 4
};

function buildVariantUrl(productUrl, variantId) {
  if (!variantId || !productUrl || !productUrl.includes('/products/')) return productUrl;
  const base = productUrl.split('?')[0];
  return `${base}?variant=${variantId}`;
}

function resolveResultForCondition(item, minCondition = 'DMG') {
  if (!item.variants || item.variants.length === 0) {
    return item;
  }

  const maxRank = CONDITION_RANK[minCondition] ?? 4;
  const hasKnownConditions = item.variants.some(v => v.condition && CONDITION_RANK[v.condition] !== undefined);
  const qualifying = hasKnownConditions
    ? item.variants.filter(v => v.condition && CONDITION_RANK[v.condition] <= maxRank)
    : item.variants;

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
      price: best.price,
      available: true,
      condition: best.condition || "",
      variantId: best.id,
      url: buildVariantUrl(item.baseUrl || item.url, best.id)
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
      price: fallback.price,
      available: false,
      condition: fallback.condition || "",
      variantId: fallback.id,
      url: buildVariantUrl(item.baseUrl || item.url, fallback.id)
    };
  }

  return {
    ...item,
    available: false,
    condition: ""
  };
}

const DEFAULT_VENDORS = [
  { id: "store_401", name: "401 Games", url: "https://store.401games.ca" },
  { id: "store_f2f", name: "Face to Face", url: "https://facetofacegames.com" },
  { id: "store_emmetts", name: "Emmett's Toy Stop", url: "https://emmettstoystop.com" },
  { id: "store_hobbiesville", name: "Hobbiesville", url: "https://hobbiesville.com" },
  { id: "store_houseofcards", name: "House of Cards", url: "https://houseofcards.ca" }
];

let vendors = [...DEFAULT_VENDORS];
let currentRequestId = 0;
let lastResults = [];
let lastQuery = "";

const DASHBOARD_URL = "https://mtgwishboard.vercel.app";

// Reusable search function
async function performSearch(queryInput, forceRefresh = false) {
  const input = document.getElementById('cardName');
  const rawQuery = (queryInput !== undefined ? queryInput : input.value).trim();
  const resultsDiv = document.getElementById('results');

  if (!rawQuery) {
    resultsDiv.innerHTML = '';
    lastResults = [];
    lastQuery = "";
    return;
  }

  if (queryInput !== undefined) input.value = rawQuery;

  const requestId = ++currentRequestId;
  const showCheapestVendor = document.getElementById('toggleCheapestVendor').checked;
  const showCheapestVersion = document.getElementById('toggleCheapestVersion').checked;
  const showInStockOnly = document.getElementById('toggleInStock').checked;
  const nonFoilOnly = document.getElementById('toggleNonFoil').checked;
  const minCondition = document.getElementById('minConditionSelect').value || 'DMG';

  // Build enabledStores map dynamically
  const enabledStores = {};
  vendors.forEach(v => {
    const el = document.getElementById(v.id);
    enabledStores[v.name] = el ? el.checked : true;
  });

  // Use cache if query is the same and we aren't forcing a refresh
  if (!forceRefresh && rawQuery.toLowerCase() === lastQuery.toLowerCase() && lastResults.length > 0) {
    displayResults(lastResults, showCheapestVendor, showCheapestVersion, showInStockOnly, nonFoilOnly, minCondition, enabledStores, requestId);
    return;
  }

  resultsDiv.innerHTML = `<div style="color: #666;">Searching for "<strong>${rawQuery}</strong>"...</div>`;

  try {
    const stores = Object.keys(enabledStores).filter(name => enabledStores[name]);
    
    chrome.runtime.sendMessage({ 
      action: "performSearch", 
      query: rawQuery, 
      options: { onlyStores: stores, fetchVariants: true, minCondition } 
    }, (response) => {
      if (requestId !== currentRequestId) return;

      if (response && response.success) {
        lastResults = response.results;
        lastQuery = rawQuery;
        displayResults(lastResults, showCheapestVendor, showCheapestVersion, showInStockOnly, nonFoilOnly, minCondition, enabledStores, requestId);
      } else {
        resultsDiv.innerHTML = `<div style="color: red;">Search error: ${response?.error || 'Unknown error'}</div>`;
      }
    });
  } catch (err) {
    resultsDiv.innerHTML = '<div style="color: red;">Search error. Check console.</div>';
  }
}

function displayResults(results, showCheapestVendor, showCheapestVersion, showInStockOnly, nonFoilOnly, minCondition, enabledStores, requestId) {
  const resultsDiv = document.getElementById('results');
  
  // Apply vendor, finish, condition, and stock filters
  let filtered = results
    .filter(item => enabledStores[item.vendor])
    .filter(item => !nonFoilOnly || !item.foil)
    .map(item => resolveResultForCondition(item, minCondition))
    .filter(item => !showInStockOnly || item.available);

  filtered.sort((a, b) => {
    if (a.available !== b.available) {
      return a.available ? -1 : 1;
    }
    return a.price - b.price;
  });
  
  if (showCheapestVendor && showCheapestVersion) {
    filtered = filtered.length > 0 ? [filtered[0]] : [];
  } else if (showCheapestVendor) {
    const grouped = new Map();
    filtered.forEach(item => {
      const key = item.standardizedTitle.toLowerCase();
      if (!grouped.has(key)) grouped.set(key, item);
    });
    filtered = Array.from(grouped.values());
  } else if (showCheapestVersion) {
    const grouped = new Map();
    filtered.forEach(item => {
      const key = item.vendor.toLowerCase();
      if (!grouped.has(key)) grouped.set(key, item);
    });
    filtered = Array.from(grouped.values());
  }

  if (filtered.length > 0) {
    const tableHeaders = TABLE_COLUMNS.map(col => `<th>${col.header}</th>`).join('');
    const tableRows = filtered.map(item => {
      const cells = TABLE_COLUMNS.map(col => `<td>${col.render(item)}</td>`).join('');
      return `<tr>${cells}</tr>`;
    }).join('');

    resultsDiv.innerHTML = `<table><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table>`;
  } else {
    resultsDiv.innerHTML = `<div style="padding: 10px; color: #888;">No matches found for the current filters.</div>`;
  }
}

async function saveSettings() {
  const settings = {
    showCheapestVendor: document.getElementById('toggleCheapestVendor').checked,
    showCheapestVersion: document.getElementById('toggleCheapestVersion').checked,
    showInStockOnly: document.getElementById('toggleInStock').checked,
    nonFoilOnly: document.getElementById('toggleNonFoil').checked,
    minCondition: document.getElementById('minConditionSelect').value || 'DMG'
  };
  
  vendors.forEach(v => {
    const el = document.getElementById(v.id);
    if (el) {
      settings[v.id] = el.checked;
    }
  });

  chrome.runtime.sendMessage({ action: "saveSettings", settings });
}

async function loadSettings() {
  chrome.runtime.sendMessage({ action: "getSettings" }, (response) => {
    if (response && response.success && response.settings) {
      const s = response.settings;
      document.getElementById('toggleCheapestVendor').checked = s.showCheapestVendor ?? false;
      document.getElementById('toggleCheapestVersion').checked = s.showCheapestVersion ?? false;
      document.getElementById('toggleInStock').checked = s.showInStockOnly ?? true;
      document.getElementById('toggleNonFoil').checked = s.nonFoilOnly ?? false;
      document.getElementById('minConditionSelect').value = (s.minCondition && CONDITION_RANK[s.minCondition] !== undefined) ? s.minCondition : 'DMG';
      
      vendors.forEach(v => {
        const el = document.getElementById(v.id);
        if (el) {
          el.checked = s[v.id] ?? true;
        }
      });
    }
  });
}

function renderVendorCheckboxes() {
  const listDiv = document.getElementById('vendorCheckboxesList');
  if (!listDiv) return;
  listDiv.innerHTML = '';

  const origins = vendors.map(v => v.url);
  chrome.runtime.sendMessage({ action: "checkPermissions", origins }, (response) => {
    const permissionsMap = {};
    if (response && response.success) {
      response.results.forEach(res => {
        permissionsMap[res.origin] = res.granted;
      });
    }

    // Check for ungranted optional permissions
    const ungrantedVendors = vendors.filter(v => !(permissionsMap[v.url] ?? false));
    const permissionBanner = document.getElementById('permissionBanner');
    const permissionStoresList = document.getElementById('permissionStoresList');
    const grantPermissionsBtn = document.getElementById('grantPermissionsBtn');

    if (permissionBanner && ungrantedVendors.length > 0) {
      permissionBanner.style.display = 'block';
      if (permissionStoresList) {
        permissionStoresList.textContent = ungrantedVendors.map(v => v.name).join(', ');
      }
      if (grantPermissionsBtn) {
        grantPermissionsBtn.onclick = () => {
          const reqOrigins = ungrantedVendors.map(v => v.url + '/*');
          chrome.permissions.request({ origins: reqOrigins }, (granted) => {
            if (granted) {
              renderVendorCheckboxes();
              performSearch();
            }
          });
        };
      }
    } else if (permissionBanner) {
      permissionBanner.style.display = 'none';
    }

    vendors.forEach(v => {
      const hasPermission = permissionsMap[v.url] ?? false;
      
      const toggleGroup = document.createElement('div');
      toggleGroup.className = 'toggle-group';
      
      const label = document.createElement('label');
      label.setAttribute('for', v.id);
      
      if (hasPermission) {
        label.innerText = v.name;
      } else {
        label.innerHTML = `${v.name} <span style="font-size:0.75em;color:#ff9900;font-weight:bold;">(Needs Approval)</span>`;
      }

      const switchLabel = document.createElement('label');
      switchLabel.className = 'switch';
      
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = v.id;
      checkbox.checked = true;

      const slider = document.createElement('span');
      slider.className = 'slider';
      
      switchLabel.appendChild(checkbox);
      switchLabel.appendChild(slider);
      toggleGroup.appendChild(label);
      toggleGroup.appendChild(switchLabel);
      listDiv.appendChild(toggleGroup);

      checkbox.addEventListener('change', () => {
        if (checkbox.checked && !hasPermission) {
          chrome.permissions.request({ origins: [v.url + '/*'] }, (granted) => {
            if (granted) {
              renderVendorCheckboxes();
              saveSettings();
              performSearch();
            } else {
              checkbox.checked = false;
            }
          });
        } else {
          saveSettings();
          performSearch();
        }
      });
    });

    loadSettings();
  });
}

// Setup UI listeners
document.addEventListener('DOMContentLoaded', async () => {
  chrome.runtime.sendMessage({ action: "getVendors" }, (response) => {
    if (response && response.success && response.vendors) {
      vendors = response.vendors;
    }
    renderVendorCheckboxes();
  });

  document.getElementById('searchBtn').addEventListener('click', () => performSearch(undefined, true));
  
  document.getElementById('cardName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      performSearch(undefined, true);
    }
  });

  document.getElementById('openDashboard').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: DASHBOARD_URL });
  });

  const standardToggles = ['toggleCheapestVendor', 'toggleCheapestVersion', 'toggleInStock', 'toggleNonFoil', 'minConditionSelect'];
  standardToggles.forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      saveSettings();
      performSearch();
    });
  });
  
  // Check for search parameter in URL
  const params = new URLSearchParams(window.location.search);
  const searchQuery = params.get('search');
  
  if (searchQuery) {
    const input = document.getElementById('cardName');
    if (input) {
      input.value = searchQuery;
    }
    setTimeout(() => performSearch(searchQuery, true), 100);
  }
});
