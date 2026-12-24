# PaisaLedger — Offline Personal Finance (iPhone PWA & Desktop)

An offline-first personal finance app built with **React + TypeScript + SQLite (`sql.js`)**. Runs as an **installable offline PWA on iPhone (iOS Safari → Add to Home Screen)** with zero Mac/Xcode/App Store required, and also ships with an **Electron desktop wrapper** for Windows, macOS, and Linux.

All records stay **100% on-device** inside a real SQLite database (stored in IndexedDB on iPhone with Files/iCloud Drive `.sqlite` backup sharing, or a single `paisaledger.sqlite` file on desktop).

## Install on Your iPhone (Offline PWA)

1. Build the static offline bundle:
   ```bash
   cd paisaledger
   npm install
   npm run build
   ```
   This outputs a self-contained `dist/` folder including `index.html`, `manifest.webmanifest`, `icons/`, `sql-wasm.wasm`, and an auto-generated `sw.js` offline precache Service Worker.
2. Host the `dist/` folder over **HTTPS** once (e.g., **Netlify Drop**, **Cloudflare Pages**, or **GitHub Pages** — free static hosting; **no financial data ever touches the host** because everything stays in your iPhone's local IndexedDB SQLite vault!).
3. Open that HTTPS URL in **Safari** on your iPhone (iOS 27.3).
4. Tap **Share** (square with arrow up) → **Add to Home Screen** → **Add**.
5. Launch **PaisaLedger** from your Home Screen. Once opened once, the Service Worker caches everything so it works **100% offline in Airplane Mode**.

### Using Voice Entry on iPhone
- Tap the floating **Voice** button (bottom-right).
- Tap the **microphone key** on the iPhone keyboard to use Apple's built-in on-device dictation (e.g., *"Paid 650 for groceries from HDFC Bank"*, *"Paid 10000 back to Rajesh"*, *"Spent 1500 from welfare pool for snacks"*).
- Review the parsed preview card and tap **Save Transaction**.

### Backing Up Your Data on iPhone
- Open **Settings** (gear icon, top-right) → **Export `.sqlite` Backup**.
- Uses the native iOS **Share Sheet** so you can save directly to **Files / iCloud Drive** (and restore anytime via **Restore Backup**).

## Features

- **Income, Expenses, Savings & Liabilities** — Track cashflow across banks, cash wallets, credit cards, personal IOUs, and goal funds in INR (`₹`).
- **Dedicated Goal Funds** — Emergency Fund, Children's Education Fund, Holiday Fund, or custom buckets with target progress and Allocate/Withdraw.
- **Mutual Funds & Stocks Portfolio** — Inline NAV/LTP editing, active SIP totals, Unrealized P&L, and **offline CSV import** (Zerodha / Groww / CAMS-compatible headers).
- **Separate Account Ledgers**
  - **Personal IOUs (Person A)** — Tracks borrowed amount, monthly repayments, remaining owed, and projected payoff months.
  - **Organization Money Pools** — Strictly **excluded from personal Net Worth and spending charts**, with remaining balance and shareable CSV statement export.
  - **Credit Cards** — Limits, utilization %, due-date countdowns, and one-click bill payments.
- **Offline Financial Health Advisor** — 0–100 score across savings rate, emergency runway, credit utilization, debt ratio, and diversification, plus interactive debt-payoff & SIP simulators.

## Running on Desktop (Optional)

```bash
npm test            # Run Vitest unit tests
npm run dev         # Local Vite preview
npm run desktop     # Launch Electron desktop app
npm run package:win # Windows installer (.exe)
npm run package:mac # macOS installer (.dmg)
npm run package:linux # Linux AppImage / .deb
```

On npm 12 locally, approve build scripts once for `electron` and `esbuild` if prompted: `npm install-scripts approve esbuild electron`.
