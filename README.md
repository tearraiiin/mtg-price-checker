# Merchant Scroll (Extension v1.3.0)

The data-fetching engine and on-page integration for the MTG Price Checker ecosystem. Built with Manifest V3.

## Features
- **Condition, Foil & Art Detection (v1.3.0):** Displays normalized card conditions (`NM`, `LP`, `MP`, `HP`, `DMG`), art treatments (`Extended Art`, `Borderless`, `Showcase`, etc.), and foil finishes (`⭐` Foil, `💫` Etched, `🌠` Surge, `🎇` Special Foil) with hover tooltips, using top-2 product `.js` variant lookups per vendor for stock-accurate pricing.
- **Minimum Condition & Non-Foil Filters:** Filter search results by minimum condition and toggle **Non-Foil Only**, synced automatically with the MTG Wishboard dashboard.
- **Moxfield Integration:** Injects "Check Canadian Price" buttons into Moxfield's card dropdown menus for instant results.
- **Quick Search Popup:** A compact popup for fast price checks across supported retailers.
- **CORS Proxy & Bulk Decklist Support:** Acts as a secure bridge between the [MTG Wishboard Web Dashboard](../mtg-price-checker-web/) and retailer Shopify APIs, including multi-vendor Bulk Search and Shopify Cart Permalink generation.
- **Dynamic Retailers & Set Mapping:** Dynamically fetches and caches retailer configurations (`vendors.json`) and MTG set name mappings (`setnames.json`) from the web dashboard.

## Supported Retailers
- **Main Retailers:** **401 Games** (`store.401games.ca`), **Face to Face Games** (`facetofacegames.com`), and **House of Cards** (`houseofcards.ca`) — including automatic Non-Foil/Foil splitting for House of Cards' combined listings and normalized condition mapping (`SP` → `LP` on 401 Games, `PL` → `MP` on Face to Face).
- **Additional Retailers:** Supports additional Canadian stores configured dynamically via `vendors.json` using on-demand `optional_host_permissions`.

## Installation
1. Download or clone this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer Mode** (toggle in the top right).
4. Click **Load unpacked**.
5. Select this folder (`mtg-price-checker`).

## Usage
- **Moxfield Integration:**
  - **Contextual Search:** Right-click or left-click any card on [moxfield.com](https://www.moxfield.com/) (in Deck List, Visual, or Explorer views) to open its native menu.
  - **Injection:** The extension identifies legitimate card menus by looking for items like "Add to Collection" or "Switch Printing" and injects a **"Check Canadian Price"** button at the bottom.
  - **Direct Search:** Clicking the button instantly opens a price check popup for that specific card.
- **Quick Search:** Click the extension icon in your browser toolbar to perform a fast manual search with condition and foil filters without leaving your current page.
- **Dashboard:** Open the [MTG Wishboard Dashboard](https://mtgwishboard.vercel.app/) for a full-screen experience with aggregate searching, bulk decklist comparison, and watchlist management.

## Permissions & Privacy
- **Privacy Policy:** [PRIVACY.md](./PRIVACY.md)
- **Disclaimer:** [DISCLAIMER.md](./DISCLAIMER.md)
- **Permissions:**
  - `storage`: For caching set names, vendor configs, and synced user preferences.
  - `host_permissions` & `optional_host_permissions`: To perform API requests to our main retailers (**401 Games**, **Face to Face Games**, and **House of Cards**), additional supported retailers approved by the user, `moxfield.com`, and the MTG Wishboard dashboard.
