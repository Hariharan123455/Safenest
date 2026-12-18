# SafeNest — Complete Project & Technical Documentation

> **Repository:** `https://github.com/Hariharan123455/Safenest` (Expo slug: `pdd2`, Backend service: `safenest-backend`)  
> **Platforms:** Web (Expo Router Static Web / React Native Web), Android (React Native / Expo SDK 58), Node.js / Express 5 REST Backend  
> **Documentation Scope:** Every technology, endpoint, schema, command, workflow, and test metric below was verified directly against the repository source code. Planned or partially simulated capabilities are explicitly labeled.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Project Architecture](#3-project-architecture)
4. [Features and Modules](#4-features-and-modules)
5. [How the Application Works](#5-how-the-application-works)
6. [Database Documentation](#6-database-documentation)
7. [API Documentation](#7-api-documentation)
8. [Project Folder Structure](#8-project-folder-structure)
9. [Installation and Setup](#9-installation-and-setup)
10. [Running Commands](#10-running-commands)
11. [Testing and Automation](#11-testing-and-automation)
12. [GitHub Actions and CI/CD](#12-github-actions-and-ci-cd)
13. [Environment Variables](#13-environment-variables)
14. [Troubleshooting](#14-troubleshooting)
15. [Future Enhancements](#15-future-enhancements)
16. [Conclusion](#16-conclusion)

---

## 1. Project Overview

### 1.1 Introduction
**SafeNest** is a multi-role domestic assistance, workforce verification, and safety monitoring application built with **Expo / React Native** on the frontend and **Node.js / Express** on the backend. It connects households (**Customers**) with background-checked domestic service helpers (**Workers** such as cooks, cleaners, babysitters, drivers, plumbers, electricians, gardeners, and caretakers) under central oversight by platform operators (**Admins / Dispatchers**).

### 1.2 Problem Statement
Hiring domestic help typically suffers from four practical risks:
- **Verification gaps:** Households rarely have an organized way to check whether a helper has completed identity/KYC vetting (Aadhaar/PAN) or has verified prior ratings.
- **Service and timing disputes:** Informal verbal agreements lack proof of when a worker arrived at a home and when work was legitimately inspected and finished.
- **Payment trust friction:** Customers hesitate to pay upfront without completion guarantees, while workers risk delayed payment after completing work.
- **Lack of real-time safety escalation:** During in-home service visits, customers and workers lack a unified emergency beacon, dispatch console, and shared incident log.

### 1.3 Project Objectives
1. Provide a unified **role-aware portal** supporting Customer, Worker, and Admin/Dispatcher workflows from a single codebase (`src/app/index.js`).
2. Enforce a **Dual-OTP Escrow Lifecycle** where funds are held on booking confirmation (`OTP 1` verifies worker arrival; `OTP 2` confirms satisfactory completion and releases escrow payout to the worker wallet).
3. Embed **live safety controls** directly into every portal: 1-tap SOS alarm + siren playback (`assets/sos-alarm.wav`), emergency contact management, MapTiler/Leaflet route visualization, booking chat, and safety incident compliance tickets.
4. Provide a **full QA, security, and CI/CD automation suite** covering backend unit/API/validation tests, 100-VU load benchmarking, Web Selenium E2E, Android Appium E2E architecture, static/dependency security scans, and automated Excel/HTML reporting.

### 1.4 Target Users
| User Role | Representative Demo Account | Primary Goals in SafeNest |
| :--- | :--- | :--- |
| **Customer** | `customer@test.com` (Rahul Verma) | Search verified helpers by category/location, book services with wallet escrow, share Arrival & Completion OTPs, track arrival map, chat, review, manage wallet/invoices, trigger SOS. |
| **Worker** | `worker@test.com` / `priya.worker@test.com` (and category accounts) | Toggle availability, accept or decline bookings, verify arrival/completion OTPs, update KYC profile docs (Aadhaar/PAN), receive escrow earnings, communicate in SafeConsole chat. |
| **Admin / Dispatcher** | `admin@test.com` (Platform Admin) | Monitor platform metrics (bookings, active SOS alerts, pending KYC, revenue), resolve active SOS beacons, approve or reject worker KYC badges, close safety compliance incidents. |

### 1.5 How SafeNest Solves the Problem
- **KYC + Trust/Safety Metrics:** Every worker carries `kycStatus`, `verifiedBadge`, `safetyScore`, and `trustScore` managed by the Admin KYC queue (`/api/admin/kyc/:workerId/approve|reject`).
- **Dual-OTP Escrow Protection:** Booking deducts `totalPrice` from the customer wallet into `"Escrow Held (Paid)"` state and generates random 4-digit `startOtp` and `endOtp`. Funds transfer to the worker wallet only when `endOtp` (OTP 2) is verified (or `Cancelled`/`Declined` triggers an automatic refund).
- **Central Safety Radar:** Triggering SOS creates an active alert record on `/api/admin/stats` with GPS coordinates, marks `sosTriggered: true` on the booking, and plays the audible siren alert on the client device.

---

## 2. Technology Stack

Every dependency and tool listed here comes from `package.json`, `automation/requirements.txt`, `mobile-automation/appium/requirements.txt`, and `.github/workflows/`.

### 2.1 Frontend Technologies
| Technology | Version (`package.json`) | Purpose in SafeNest |
| :--- | :--- | :--- |
| **React** | `19.3.0` | Component state, hooks, and UI rendering engine. |
| **React Native** | `0.88.2` | Cross-platform native UI primitives (`View`, `Text`, `TextInput`, `Modal`, `Switch`, `ScrollView`). |
| **Expo SDK** | `^58.1.2` | Universal app framework, prebuild pipeline (`expo prebuild`), config plugins, and static web bundling (`expo export`). |
| **Expo Router** | `~58.0.35` | File-based screen routing inside `src/app/` (`index`, `login`, `wallet`, `ai-assistant`, `booking-detail`, legacy role redirects). |
| **React Native Web & React DOM** | `^0.21.4` / `19.3.0` | Compiles React Native components into static HTML/CSS/JS bundles for browser execution and Selenium E2E tests. |
| **React Native WebView** | `14.0.1` | Renders Leaflet/MapTiler maps and Razorpay HTML checkout inside native Android/iOS views. |
| **Expo Location** | `~58.0.24` | Requests foreground location permission and reads coordinates (`getCurrentPositionAsync`, `watchPositionAsync`). |
| **Expo Local Authentication** | `~58.0.3` | Biometric arrival check (`authenticateAsync`) prior to worker OTP entry when hardware biometrics are present. |
| **Expo Audio** | `~58.0.12` | Plays `assets/sos-alarm.wav` siren sound (`createAudioPlayer`, `setAudioModeAsync`). |
| **@react-native-async-storage/async-storage** | `2.2.0` | Persists `safenest_auth_session` and offline `safenest_db` fallback cache locally on device/browser. |
| **React Navigation / Reanimated / Gesture Handler** | `^7.2.5` / `4.7.1` / `~3.3.0` | Navigation theming, screen stack transitions, and animations. |
| **@expo/vector-icons** | `^15.0.2` | Ionicons and MaterialCommunityIcons used across all headers, portal banners, cards, and tabs. |

### 2.2 Backend Technologies
| Technology | Version / Source | Purpose in SafeNest |
| :--- | :--- | :--- |
| **Node.js** | v24 (CI) | Server runtime for Express API and Node-based unit/perf test runners. |
| **Express** | `^5.2.1` | HTTP REST server (`server.js`), JSON body parsing (`100kb` limit), security headers, error handling. |
| **CORS** | `^2.8.6` | Enforces an explicit allowed-origin policy (`ALLOWED_ORIGINS`, same-origin `Host`, or Vercel preview/prod URLs). |
| **dotenv** | `^17.4.2` | Loads `.env` configuration (such as `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `AUTH_SECRET`, `PORT`) on server startup. |
| **Node `crypto`** | Built-in | `crypto.scryptSync` + per-user random salt password hashing, HS256 signed JWT session tokens, `crypto.timingSafeEqual`, `crypto.randomInt` OTPs, HMAC-SHA256 Razorpay signature verification. |

### 2.3 Database and Storage
- **Active Primary Store (`db.json` via Node `fs`):** Synchronous JSON reads (`readDB()`) and crash-safe atomic writes (`writeDB()` writes to a `.tmp` file then atomically calls `fs.renameSync()`). Path can be overridden with `DB_FILE`. On Vercel Serverless (`VERCEL=1`), defaults cleanly to `/tmp/safenest-db.json` seeded from bundled `db.json` (note `/tmp` is ephemeral per serverless container; use `render.yaml` persistent disk or an external DB for durable production persistence).
- **Client Cache (`AsyncStorage`):** Stores active session JSON (`safenest_auth_session`) and local fallback database snapshot (`safenest_db`) for offline mode.
- **Supabase JS SDK (`@supabase/supabase-js` `^2.107.0`):** Configured in `src/utils/supabase.js` with a publishable key; currently **not used for active runtime CRUD or auth**, which run through Express `server.js` + `customAuth` (`src/utils/auth.js`).

### 2.4 Authentication, Payments, and Maps
- **Authentication (`src/utils/auth.js` + `server.js`):** Email/password auth (`/api/auth/login`, `/api/auth/signup`), phone OTP endpoints (`/api/auth/otp/request`, `/api/auth/otp/verify`), password hashing (`scrypt$salt$hash`), and automatic migration of legacy seed plaintext passwords on successful login.
- **Payments (`razorpay` `^2.9.6` + `src/app/wallet.js`):** Creates Razorpay orders (`/api/razorpay/create-order`) and verifies signatures (`/api/verify-payment`). Gracefully returns HTTP `503` when server Razorpay keys are unconfigured; frontend falls back cleanly for Web or demo mode.
- **Maps & Location (`src/components/MapTilerView.js`):** Uses **Leaflet 1.9.4** (CDN) paired with **MapTiler** Streets/Dark v2 tile layers (fallback to CartoDB Positron/DarkMatter and OpenStreetMap if needed). Uses `<iframe>` on Web and `WebView` on Android/iOS.

### 2.5 Testing, Reporting, Security & CI/CD Tools
- **Backend & Perf Runners (Node.js):** `tests/run-suite.js` (57 tests) and `scripts/ci-api-perf-check.js` (12 API smoke checks + 100-VU/60s keep-alive load benchmark).
- **Web E2E (`selenium>=4.25.0,<5.0.0`):** Runs 31 headless Chrome checks via `automation/tests/serve_dist_e2e.py` and `automation/tests/run_suite.py` against the exported `dist/` bundle served at `/Safenest/` + live Express backend.
- **Mobile E2E (`Appium-Python-Client>=4.0.0,<5.0.0` + Appium 2 `uiautomator2`):** `mobile-automation/appium/` holds 130 cataloged Android test cases (`APP_001`–`APP_130`) with Page Object models (`android_base_page.py`, `android_login_page.py`, `android_dashboard_page.py`).
- **Report Generation (`openpyxl>=3.1.5,<4.0.0`):** `automation/reporting/generate_reports.py` builds the 12-sheet Excel workbook `Test Results/Excel/Automation_Test_Report.xlsx` and interactive HTML dashboards.
- **Static Analysis & Security CI:** ESLint `^9.0.0` (`eslint-config-expo`), **Gitleaks** (`gitleaks/gitleaks-action@v3` + `.gitleaks.toml`), **Trivy** (`aquasecurity/trivy-action@v0.36.0`), **Semgrep** (`p/nodejs`), and `npm audit --audit-level=high`.
- **Android Build & Emulator CI:** OpenJDK 17 (Temurin), Android SDK (`android-actions/setup-android@v4`), Expo custom config plugin (`plugins/withLocalNetworkSecurity.js`), Gradle `./gradlew assembleRelease` (`x86_64`), and `reactivecircus/android-emulator-runner@v2` (API 34 `google_apis`).

---

## 3. Project Architecture

### 3.1 Overall System Architecture
SafeNest follows a client–server REST architecture where universal React Native clients (Web, Android, and iOS) communicate over HTTP/JSON with a single Node.js/Express backend (`server.js`), backed by atomic file storage (`db.json`):

```mermaid
flowchart LR
    subgraph Clients["Frontend Clients (Expo Router / src/app/)"]
        WEB["Web Browser (dist/ or Expo Web)\nhttp://localhost:5001/api"]
        AND["Android App (Native / APK)\nhttp://10.0.2.2:5001/api or LAN IP:5001"]
        LOCAL["AsyncStorage Cache\n(safenest_auth_session, safenest_db)"]
    end

    subgraph Backend["Express 5 Backend (server.js :5001)"]
        SEC["Security Middleware\nCORS Allowlist, Security Headers\n/api/auth Rate Limiter (30/15m)"]
        AUTH["Auth & scrypt Engine\n/api/auth/* & verifyPassword"]
        CORE["Domain APIs\nWorkers, Bookings, Dual-OTP Escrow\nWallet, SOS, Incidents, Chat, Admin"]
        AI["NestAI Rule Engine\n/api/ai/chat & /api/ai/match"]
        RZP_SRV["Conditional Razorpay SDK\nCreate Order & HMAC Verify"]
    end

    subgraph External["External & File Storage"]
        DB[("db.json\nAtomic writeDB(.tmp -> rename)")]
        MAP["MapTiler / Leaflet 1.9.4\nWebView / iframe Tiles"]
        RZP_EXT["Razorpay Checkout SDK\ncheckout.razorpay.com"]
    end

    WEB --> SEC
    AND --> SEC
    WEB <--> LOCAL
    AND <--> LOCAL
    SEC --> AUTH & CORE & AI & RZP_SRV
    AUTH & CORE & AI <--> DB
    WEB -.-> MAP
    AND -.-> MAP
    RZP_SRV -. "HTTPS Orders/Verify (if keys set)" .-> RZP_EXT
```

### 3.2 Authentication & API Request Flow

```mermaid
sequenceDiagram
    actor U as User (Customer / Worker / Admin)
    participant UI as login.js / customAuth
    participant API as Express server.js
    participant DB as db.json

    U->>UI: Tap Quick Role Chip or enter email + password
    UI->>UI: analyzeRoleFromEmail(email) -> preview role banner
    UI->>API: POST /api/auth/login { email, password }
    API->>API: Auth Rate Limiter check (max 30 / 15 min per IP)
    API->>DB: readDB() lookup by normalized email
    alt Non-production & unknown email
        API->>DB: Create demo user with scrypt$ password & writeDB()
    else Existing user & password invalid
        API-->>UI: HTTP 401 Invalid credentials
        UI-->>U: Alert "Authentication Notice" (no fallback login)
    else Password valid (scrypt or migrated plaintext seed)
        API-->>UI: HTTP 200 { user (sanitized), session: { access_token, user } }
        UI->>UI: Save safenest_auth_session to AsyncStorage -> router.replace('/')
    end
    Note over UI,API: If fetch() itself throws a network error (backend offline),<br/>customAuth falls back to local smart session mode.
```

### 3.3 Dual-OTP Escrow & Customer–Worker Workflow

```mermaid
flowchart TD
    A["1. Customer books worker\nPOST /api/bookings"] --> B["Wallet checked & debited\nStatus: Pending\nPayment: Escrow Held (Paid)\nGenerates random startOtp & endOtp"]
    B --> C{"Worker Decision"}
    C -- "Decline\nPOST /api/bookings/:id/decline" --> D["Status: Declined\n100% Automatic Wallet Refund"]
    C -- "Customer Cancel\nPOST /api/bookings/:id/cancel" --> E["Status: Cancelled\n100% Automatic Wallet Refund"]
    C -- "Accept\nPUT /api/bookings/:id {status:'Accepted'}" --> F["Status: Accepted\nWorker navigates via Live Map"]
    F --> G["Worker enters OTP 1 (startOtp)\nPOST /api/bookings/:id/verify-start-otp"]
    G --> H["Status: Active\nstartOtpVerified = true\nLive GPS & Chat active"]
    H --> I["Worker enters OTP 2 (endOtp)\nPOST /api/bookings/:id/verify-end-otp"]
    I --> J["Status: Completed\nendOtpVerified = true\nEscrow credited to worker wallet"]
    J --> K["Customer submits 1-5★ Review\nPOST /api/bookings/:id/review"]
```

---

## 4. Features and Modules

| Feature / Module | Source Files | Status | How It Works |
| :--- | :--- | :--- | :--- |
| **Unified Login & Role Auto-Detection** | `src/app/login.js`, `login-*.js`, `src/utils/auth.js` | **Implemented** | Analyzes keywords (`worker`, `admin`, else `customer`) to update the role banner live; includes 1-tap demo chips (`Customer`, `Worker (Priya)`, `Admin`, plus 5 specific worker chips), Sign In / Create Account tabs, password visibility toggle, and legacy `/login-customer`, `/login-worker`, `/login-admin` redirect routes. |
| **Offline Auth Fallback** | `src/utils/auth.js` | **Partial** | Only activates when the backend HTTP request throws a network error; server `400`/`401`/`429` rejections throw back to the UI properly. |
| **Customer Portal Dashboard** | `src/app/index.js` | **Implemented** | Search bar (matches name, category, location), horizontal filter chips (`All` + 8 categories), verified worker cards (`Safety %`, rating, `₹/hr`, Availability pill), Worker Pro Detail & Reviews modal, Light/Dark theme switcher, and Booking creation modal (location, Today/Tomorrow, time slot, hour stepper, live price calculation). |
| **Worker Portal & KYC Profile** | `src/app/index.js` | **Implemented** | Displays `Live Duty` status, KYC badge, Wallet/Jobs/Rating KPIs, Online Availability `Switch`, Incoming Job Requests (`Accept Job`, `Decline`, `Enter Arrival OTP`, `Enter Completion OTP`), and Worker Profile & KYC registration/edit modal (Name, Category, Price, Aadhaar, PAN). |
| **Biometric Arrival Check** | `src/app/index.js` | **Partial** | Calls `expo-local-authentication` before OTP entry when enabled on native mobile; bypassed on Web or devices without enrolled biometrics. |
| **Admin / Dispatch Monitor** | `src/app/index.js`, `server.js` | **Implemented** | Live polling dashboard (`Bookings`, `Active SOS`, `Pending KYC`, `Volume`) with action queues to resolve SOS alerts, Approve/Reject worker KYC documents (updating `verifiedBadge` and `trustScore`), and resolve compliance incidents. |
| **SafeConsole Tracking, Chat & Reviews** | `src/app/booking-detail.js` | **Implemented** | Displays booking status, live map, real-time 4-second polled customer–worker–system chat (`/api/chat/:bookingId`), Incident Report filing modal, and 1–5 star Rating modal. |
| **Simulated Voice / Video Call** | `src/app/booking-detail.js` | **Partial** | Opens an in-app Voice/Video call overlay that transitions `'Connecting...'` -> `'Connected (0:01)'` via a 2s timer; does not open WebRTC audio/video streams. |
| **MapTiler Live GPS Radar** | `src/components/MapTilerView.js`, `index.js` | **Implemented / Partial** | **Implemented:** Requests foreground GPS (`expo-location` / browser geolocation), displays Leaflet map (`WebView` on Android/iOS, `iframe` on Web) with dark/light tiles, and accepts worker GPS updates via `POST /api/bookings/:id/location`. **Partial:** Turn-by-turn marker movement on the embedded map runs a client-side waypoint loop (`startAccurateAnimation`). |
| **In-App Wallet & Invoices** | `src/app/wallet.js`, `index.js` | **Implemented / Partial** | **Implemented:** Balance display, quick top-up buttons (`+₹500/+₹1000/+₹2000` on Settings; `+₹100/+₹500/+₹1000` on Wallet screen), withdrawals with overdraft validation, transaction ledger, Digital Invoice receipt modal, and backend Razorpay order/HMAC signature endpoints. **Partial:** Web & demo mode complete test deposits immediately when Razorpay credentials are absent or `Platform.OS === 'web'`. |
| **SOS Siren & Emergency Contacts** | `src/app/index.js`, `booking-detail.js`, `assets/sos-alarm.wav` | **Implemented** | Red `SOS` button triggers a confirmation alert before playing `assets/sos-alarm.wav` via `expo-audio` (even in silent mode) and posting coordinates/details to `/api/bookings/:id/sos`. Settings stores emergency contacts while protecting default dispatch `+191191191`. |
| **NestAI Assistant & Trust Simulator** | `src/app/ai-assistant.js`, `server.js` | **Implemented (Rule-Based)** | Interactive Trust-Score Simulator (`50%` base + Aadhaar/PAN `+15%`, SOS `+15%`, GPS `+10%`, Face Check `+10%`) and keyword-driven chatbot (`POST /api/ai/chat` + offline `getLocalReply()` heuristic). Does **not** call an external LLM. |
| **Authorization / Route RBAC** | `server.js`, `src/utils/auth.js` | **Implemented** | Every protected backend route enforces `requireAuth` (`Authorization: Bearer <HS256 token>`), `requireRole(...)`, and resource ownership checks (`customer` booking/wallet self-access, assigned `worker` OTP/job access, `admin` dispatch/KYC oversight). Non-`admin` callers cannot bypass Completion OTP via `PUT` or self-approve worker KYC. |
| **Supabase Client Stub** | `src/utils/supabase.js` | **Planned / Dormant** | Initializes `@supabase/supabase-js` client from `EXPO_PUBLIC_SUPABASE_*`; primary runtime storage remains `server.js` + `db.json` (not PostgreSQL). |
| **Push Notifications & Live SMS** | `server.js`, `src/app/*.js` | **Planned** | **Implemented:** In-app `Alert.alert` dialogs, system chat bubbles, and 4s polling. **Not Implemented:** No `expo-notifications`, FCM, APNs, or external SMS provider (`otp/request` logs masked phone numbers in backend stdout). |

---

## 5. How the Application Works

### 5.1 Login & Registration Process
1. When the app opens (`src/app/index.js`), `checkSession()` looks up `safenest_auth_session` in `AsyncStorage`. If absent, `router.replace('/login')` displays the Unified Login screen.
2. Users either click a Quick Role chip (`Customer`, `Worker (Priya)`, `Admin`, or specific worker chips) or type an email and password.
3. Typing updates `activeRole` (`worker` if email contains `'worker'`, `admin` if `'admin'`, otherwise `customer`).
4. Submitting validates non-empty email and password on the client (`Email Required`, `Password Required`), then sends `POST /api/auth/login` (or `/api/auth/signup` in **Create Account** mode).
5. In non-production mode (`NODE_ENV !== 'production'`), an unknown email auto-creates a demo account using `scrypt` hashing. Existing accounts require valid password verification (returning HTTP `401` and displaying `"Authentication Notice"` on mismatch).
6. Upon success, the returned `session` object is saved to `AsyncStorage` and the user is routed to `/` (`HomeDashboard`).

### 5.2 Step-by-Step Customer Journey
1. **Dashboard Sync:** `HomeDashboard` queries `GET /api/workers`, `GET /api/bookings`, and `GET /api/users/:id` every 4 seconds (`Live SafeNest API Backend Connected` badge turns green).
2. **Discovery:** Customer searches by keyword (`Priya`, `Cook`, `Downtown`) or picks a category pill (`All`, `Cleaner`, `Cook`, `Babysitter`, `Driver`, `Plumber`, `Electrician`, `Gardener`, `Caretaker`). Clicking **Profile** opens verified pro details, experience, languages, and reviews.
3. **Booking & Escrow:** Clicking **Book Service** opens the booking modal. Customer enters address, selects `Today` or `Tomorrow`, arrival slot, and duration (`1–8+` hours). Confirming checks wallet balance (`walletBalance < cost` prompts Top Up -> `/wallet`) and sends `POST /api/bookings`. Backend deducts the total, creates a negative `"Booking Payment"` transaction, sets status `"Pending"` (`"Escrow Held (Paid)"`), and generates 4-digit `startOtp` and `endOtp`.
4. **Live Tracking & OTP Handoff:** In the **Bookings** tab (`All` / `Active` / `Completed`), Customer views `ARRIVAL OTP (OTP 1)` while `Pending`/`Accepted` or `COMPLETION OTP (OTP 2)` while `Active`, can cancel `Pending`/`Accepted` bookings for an instant refund, open **Live Map**, or open **Details & Chat** (`/booking-detail?id=...`).
5. **Wallet, Safety & AI:** Customer can top up or withdraw funds on `/wallet`, manage emergency phone numbers under **Settings**, launch **NestAI** (`sparkles` icon) for trust simulation or Q&A, or trigger **SOS** in an emergency.

### 5.3 Step-by-Step Worker & Admin Journey
- **Worker (`role === 'worker'`):**
  1. Logs in (`worker@test.com` -> linked to `workerId: "w1"`).
  2. Toggles **Online Availability** (`PUT /api/workers/:id`) or edits **Worker Profile & KYC Docs** (`POST /api/workers`).
  3. On incoming `Pending` bookings, clicks **Accept Job** (`PUT /api/bookings/:id`) or **Decline** (`POST /api/bookings/:id/decline`, automatically refunding customer).
  4. When on site, enters Customer's 4-digit Arrival OTP (`POST /api/bookings/:id/verify-start-otp`) -> status becomes `Active`.
  5. When finished, enters Customer's 4-digit Completion OTP (`POST /api/bookings/:id/verify-end-otp`) -> status becomes `Completed` and escrow funds are credited to worker's `walletBalance` (`"Service Earnings"` transaction).
- **Admin (`role === 'admin'`):**
  1. Logs in (`admin@test.com`), polls `GET /api/admin/stats` every 4 seconds.
  2. Views KPI counts (`Bookings`, `Active SOS`, `Pending KYC`, `Volume`) and executes **Mark Alert Resolved**, **Approve KYC** / **Reject**, or **Resolve Incident**.

### 5.4 Backend Processing & Persistence
Every write endpoint reads the current JSON state (`readDB()`), mutates arrays (`users`, `workers`, `bookings`, `transactions`, `incidents`, `alerts`), and persists via `writeDB()` (writing `DB_FILE.<pid>.<timestamp>.tmp` and atomically renaming it onto `DB_FILE`). When `require.main === module`, Express binds `0.0.0.0:PORT` (default `5001`). Tests can import `{ app, hashPassword, verifyPassword, ... }` cleanly without starting the listener.

---

## 6. Database Documentation

SafeNest uses a flat-file JSON document store (`db.json`, overridable via `DB_FILE`) containing **6 top-level arrays**, plus client-side `AsyncStorage` keys. There are no SQL or Supabase Postgres tables used at runtime.

### 6.1 Top-Level Collections in `db.json`

| Collection | Key Identifier | Purpose & Sample Fields (`db.json` & `server.js`) | Relationships |
| :--- | :--- | :--- | :--- |
| **`users`** | `id` (e.g. `u_customer`, `u_<ts>`) | Stores user accounts: `id`, `name`, `email`, `phone`, `password` (`scrypt$salt$hash` after signup/login migration; legacy seed `1234` migrated on login), `role` (`customer`/`worker`/`admin`), optional `workerId`, `walletBalance` (number), `emergencyContacts` (string array). | `users.workerId` -> `workers.id`; `users.id` -> `bookings.userId`, `transactions.userId` |
| **`workers`** | `id` (e.g. `w1`..`w8`, `w_<ts>`) | Worker directory & KYC metadata: `id`, `userId`, `email`, `name`, `category`, `rating`, `price` (hourly INR), `availability` (`Available`/`Busy`), `location`, `phone`, `status` (`Verified`/`Unverified`), `safetyScore`, `trustScore`, `experience`, `languages` (array), `kycStatus` (`Approved`/`Pending`/`Rejected`), `kycDocs` (`{ aadhaar, pan, photo }`), `verifiedBadge` (boolean). | Referenced by `bookings.workerId` & `users.workerId` |
| **`bookings`** | `id` (e.g. `b_<ts>`) | Core service & escrow record: `id`, `userId`, `customerName`, `workerId`, `workerName`, `category`, `serviceLocation`, `date`, `time`, `hours`, `totalPrice`, `status` (`Pending`/`Accepted`/`Active`/`Completed`/`Cancelled`/`Declined`), `paymentStatus` (`Escrow Held (Paid)`/`Refunded`), `startOtp`, `endOtp`, `startOtpVerified`, `endOtpVerified`, `sosTriggered`, `startTime`, `endTime`, `cancelledAt`, `declinedAt`, `workerLocation` (`{ latitude, longitude, timestamp }`), `locationHistory` (array), `chatMessages` (`[{ sender, text, timestamp }]`), `review` (`{ rating, comment, createdAt }`), `startVerificationImage`. | Joins `users.id` and `workers.id`; linked by `alerts.bookingId` & `incidents.bookingId` |
| **`transactions`** | `id` (e.g. `t_<ts>`) | Wallet audit ledger: `id`, `userId`, `amount` (positive or negative), `type` (`Deposit`, `Withdraw`, `Booking Payment`, `Service Earnings`, `Refund`), `description`, `date` (ISO timestamp). | Belongs to `users.id` |
| **`incidents`** | `id` (e.g. `i_<ts>`) | Safety compliance tickets filed from SafeConsole: `id`, `bookingId`, `workerName`, `customerName`, `reporterRole`, `description`, `status` (`Investigating`/`Resolved`), `date`, `resolvedAt`. | References `bookings.id` |
| **`alerts`** | `id` (e.g. `a_<ts>`) | Emergency SOS dispatch beacons: `id`, `bookingId`, `workerName`, `customerName`, `location` (`{ latitude, longitude }`), `triggeredBy`, `date`, `status` (`Active`/`Resolved`), `details`. | References `bookings.id` |

### 6.2 Client-Side `AsyncStorage` Keys
- **`safenest_auth_session`**: Serialized `{ access_token, user }` session maintained by `src/utils/auth.js`.
- **`safenest_db`**: Local offline cache written/read by client components (`wallet.js`, `booking-detail.js`, `index.js`) when Express cannot be reached.

### 6.3 Entity Relationships Diagram

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : "places (userId)"
    WORKERS ||--o{ BOOKINGS : "assigned (workerId)"
    USERS ||--o{ TRANSACTIONS : "owns ledger (userId)"
    USERS ||--o| WORKERS : "linked via (workerId)"
    BOOKINGS ||--o{ ALERTS : "triggers SOS (bookingId)"
    BOOKINGS ||--o{ INCIDENTS : "reports issue (bookingId)"
```

---

## 7. API Documentation

Base URL (local development): `http://localhost:5001/api` (or `http://10.0.2.2:5001/api` from Android emulator).

### 7.1 Authentication & Middleware Behavior
- **Security Headers Applied Globally (`server.js`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=()`, `Cross-Origin-Resource-Policy: cross-origin`, `x-powered-by` disabled.
- **Rate Limiting:** `/api/auth/*` is limited to **30 requests per 15-minute window per IP** (returns HTTP `429`).
- **Payload Limit:** JSON body max size is `100kb` (exceeding returns HTTP `413 Payload too large`; invalid JSON returns `400 Invalid JSON payload`).
- **Auth Token & RBAC Enforcement (`server.js`):** `POST /api/auth/login`, `/signup`, and `/otp/verify` issue HS256-signed Bearer JWT tokens (`AUTH_SECRET` / persisted DB secret). All non-public endpoints require `Authorization: Bearer <token>` via `requireAuth`, enforce role permissions via `requireRole(...)`, and enforce ownership on user profiles, wallets, emergency contacts, bookings, chats, and Razorpay verification (with replay protection via `verifiedPayments`). In `NODE_ENV=production`, demo auto-registration on `/api/auth/login`, admin signup escalation, direct unverified user wallet deposits, `devOtp` response exposure, and `'1234'` / `'123456'` fallback OTPs are disabled.

### 7.2 Complete Endpoint Inventory (`server.js`)

#### Health & Authentication
| Method & Path | Purpose | Status Codes & Behavior |
| :--- | :--- | :--- |
| `GET /api/health` | Service health check used by CI wait loops | `200` `{ status: "ok", service: "safenest-backend", uptimeSec, paymentGatewayConfigured, timestamp }` |
| `POST /api/auth/signup` | Create new user with `scrypt` hashed password | Requires `email` or `phone` (`400` if duplicate or in prod if `password.length < 8`). Prod ignores `role: "admin"`. Returns `{ user, session }`. |
| `POST /api/auth/login` | Authenticate user & migrate legacy seed passwords | `400` missing email; `401` wrong password (or unknown email when `NODE_ENV=production`). Returns `{ user, session }`. |
| `POST /api/auth/otp/request` | Generate cryptographically random 6-digit phone OTP (5 min TTL) | `400` missing `phone`; `200` `{ success: true, message }`. Includes `devOtp` only when `NODE_ENV !== 'production'`. |
| `POST /api/auth/otp/verify` | Verify OTP code & auto-create phone user if new | `401` invalid/expired OTP (`123456` dev fallback disabled in production); `200` `{ user, session }`. |

#### Workers & KYC Registration
| Method & Path | Purpose | Status Codes & Behavior |
| :--- | :--- | :--- |
| `GET /api/workers` | List all domestic service workers | `200` JSON array of worker records. |
| `GET /api/workers/:id` | Get single worker details + attached booking reviews | `200` worker object with computed `reviews[]`; `404` if unknown. |
| `POST /api/workers` | Create new worker or update existing worker + KYC docs | Updates matched `userId`/`email` record (setting `kycStatus: "Pending"` when `aadhaar` & `pan` updated) or creates new worker. |
| `PUT /api/workers/:id` | Update allowlisted worker profile/availability fields | Allows `['name','category','price','availability','location','phone','experience','languages']`; `404` if not found. |

#### Users, Wallet & Emergency Contacts
| Method & Path | Purpose | Status Codes & Behavior |
| :--- | :--- | :--- |
| `GET /api/users/:id` | Fetch user profile (looked up by `id` or `email`, `password` stripped) | `200` sanitized user object; `404` if not found. |
| `POST /api/users/:id/wallet` | Deposit or withdraw funds and append ledger transaction | Validates `amount > 0` (`400`), `type` in `'Deposit' \| 'Withdraw'` (`400`), and `walletBalance >= amount` on withdrawal (`400 Insufficient balance`). Returns `{ user, transaction }`. |
| `GET /api/users/:id/transactions` | Fetch wallet transaction history for user | `200` array sorted newest first. |
| `POST /api/users/:id/emergency-contacts` | Add trusted SOS phone (`length >= 7`) | `400` invalid phone; `404` missing user; `200` `{ success: true, emergencyContacts }`. |
| `DELETE /api/users/:id/emergency-contacts` | Remove emergency phone contact matching `req.body.phone` | `404` missing user; `200` `{ success: true, emergencyContacts }`. |

#### Bookings, Dual-OTP Escrow, Tracking, Reviews, Chat & SOS
| Method & Path | Purpose | Status Codes & Behavior |
| :--- | :--- | :--- |
| `GET /api/bookings` | List bookings (filterable via `?workerId=` or `?userId=`) | `200` JSON array of bookings. |
| `POST /api/bookings` | Create booking, deduct customer wallet into escrow, generate OTPs | Checks worker (`404`) and customer `walletBalance >= price * hours` (`400`). Sets `status: "Pending"`, `paymentStatus: "Escrow Held (Paid)"`, random 4-digit `startOtp` & `endOtp`. |
| `PUT /api/bookings/:id` | Update allowlisted booking fields (`status`, `date`, `time`, `serviceLocation`, `startVerificationImage`, `review`, `sosTriggered`) | Updates worker rating if `review` passed; credits worker wallet if transitioning to `Completed` directly before `endOtpVerified`. |
| `POST /api/bookings/:id/location` | Push worker GPS coordinates to `workerLocation` & `locationHistory` | `404` missing booking; `200` `{ success: true, workerLocation }`. |
| `POST /api/bookings/:id/verify-start-otp` | Verify OTP 1 on arrival to start job (`Pending/Accepted -> Active`) | Constant-time compare (`'1234'` dev fallback disabled in prod). `400` on wrong OTP; `200` sets `startOtpVerified: true, status: "Active"`. |
| `POST /api/bookings/:id/verify-end-otp` | Verify OTP 2 on completion & release escrow to worker wallet | Constant-time compare. `400` on wrong OTP; `200` sets `endOtpVerified: true, status: "Completed"`, credits worker & logs `"Service Earnings"`. |
| `POST /api/bookings/:id/cancel` | Cancel booking & refund customer (`Pending`/`Accepted` only) | `400` if `Active`/`Completed`/`Cancelled`/`Declined`; `200` refunds customer wallet & sets `paymentStatus: "Refunded"`. |
| `POST /api/bookings/:id/decline` | Worker declines `Pending` job & refunds customer | `400` if not `Pending`; `200` sets `status: "Declined"` & refunds customer. |
| `POST /api/bookings/:id/review` | Submit 1–5 star rating and comment, recalculates worker average rating | `400` if rating outside `1..5`; `404` missing booking; `200` `{ success: true, booking }`. |
| `POST /api/bookings/:id/sos` | Trigger emergency SOS alert attached to booking | Sets `booking.sosTriggered = true`, prepends Active alert in `db.alerts`. |
| `GET /api/chat/:bookingId` | Fetch booking chat message history | `404` missing booking; `200` message array. |
| `POST /api/chat/:bookingId` | Append chat message `{ sender, text }` to booking | `404` missing booking; `200` saved message object. |

#### Safety Incidents, NestAI, Admin Dispatch & Razorpay
| Method & Path | Purpose | Status Codes & Behavior |
| :--- | :--- | :--- |
| `GET /api/incidents` | List all filed safety compliance incidents | `200` JSON array. |
| `POST /api/incidents` | Create safety incident ticket (`status: "Investigating"`) | `400` empty `description`; `200` `{ success: true, incident }`. |
| `POST /api/ai/match` | Match & sort workers by `trustScore` descending for category/query | `400` missing `category`; `200` sorted array of matching workers. |
| `POST /api/ai/chat` | Heuristic safety/booking assistant reply (`{ text, userId }`) | `200` `{ text, sender: "ai", timestamp }`. |
| `GET /api/admin/stats` | Aggregated platform KPIs and active/pending queues | `200` `{ totalBookings, activeSOSCount, activeSOSList, pendingKYCCount, pendingKYCList, openIncidentsCount, incidentsList, revenue, workersCount }`. |
| `POST /api/admin/kyc/:workerId/approve` | Approve worker KYC (`Approved`, `Verified`, `verifiedBadge: true`, `trustScore: 95`) | `404` missing worker; `200` `{ success: true, worker }`. |
| `POST /api/admin/kyc/:workerId/reject` | Reject worker KYC (`Rejected`, `Unverified`, `verifiedBadge: false`, `trustScore: 50`) | `404` missing worker; `200` `{ success: true, worker }`. |
| `POST /api/admin/alerts/:alertId/resolve` | Mark SOS alert `Resolved` and clear `sosTriggered` on matching booking | `404` missing alert; `200` `{ success: true, alert }`. |
| `POST /api/admin/incidents/:incidentId/resolve` | Mark safety incident `Resolved` with `resolvedAt` timestamp | `404` missing incident; `200` `{ success: true, incident }`. |
| `POST /api/razorpay/create-order` | Create INR Razorpay checkout order (`amount` in paise `>= 100`) | `503` if keys unconfigured; `400` if `amount < 100`; `200` Razorpay order JSON. |
| `POST /api/verify-payment` | Verify Razorpay HMAC-SHA256 signature (`timingSafeEqual`) | `503` if `RAZORPAY_KEY_SECRET` unset; `400` missing fields or invalid signature; `200` `{ success: true }`. |

### 7.3 Sample Requests & Responses

**1. Login (`POST /api/auth/login`)**
```json
// Request
{
  "email": "customer@test.com",
  "password": "1234"
}

// Response (HTTP 200)
{
  "user": {
    "id": "u_customer",
    "name": "Rahul Verma",
    "email": "customer@test.com",
    "phone": "+1234567890",
    "role": "customer",
    "walletBalance": 13090,
    "emergencyContacts": ["+191191191", "+18888888"],
    "user_metadata": { "role": "customer", "name": "Rahul Verma" }
  },
  "session": {
    "access_token": "sn_<random_48_hex_chars>",
    "user": { "..." : "sanitized user object" }
  }
}
```

**2. Create Booking (`POST /api/bookings`)**
```json
// Request
{
  "userId": "u_customer",
  "customerName": "Rahul Verma",
  "workerId": "w1",
  "hours": 2,
  "date": "2026-12-18",
  "time": "12:00 PM",
  "serviceLocation": "74 Green Valley Avenue, Downtown"
}

// Response (HTTP 200)
{
  "id": "b_1796970682827",
  "workerName": "Priya Sharma",
  "totalPrice": 700,
  "status": "Pending",
  "paymentStatus": "Escrow Held (Paid)",
  "startOtp": "6237",
  "endOtp": "5229"
}
```

**3. Verify Completion OTP (`POST /api/bookings/:id/verify-end-otp`)**
```json
// Request
{ "otp": "5229" }

// Response (HTTP 200)
{
  "success": true,
  "message": "Completion OTP verified! Service completed & Payout released.",
  "booking": { "id": "b_1796970682827", "status": "Completed", "endOtpVerified": true }
}
```

---

## 8. Project Folder Structure

```text
pdd2/
├── server.js                           # Express 5 backend API, HS256 auth/RBAC middleware, escrow logic, Razorpay replay protection
├── api/index.js                        # Vercel Serverless Function adapter exporting Express app
├── vercel.json                         # Vercel SPA web + /api serverless rewrite, cleanUrls & security headers
├── render.yaml                         # Persistent Node + 1GB disk deployment blueprint for durable db.json storage
├── eas.json                            # Expo EAS Android APK build profiles (development, preview, production)
├── .env.example                        # Safe template listing all frontend, backend, Vercel, and CI env vars
├── apk/README.md                       # Android APK build metadata, backend URL wiring, and adb install instructions
├── db.json                             # Flat-file JSON database (users, workers, bookings, transactions, incidents, alerts)
├── app.json                            # Expo SDK 58 configuration (SafeNest, package com.pdd2.safenest, static web output)
├── package.json                        # Node dependencies and npm scripts
├── eslint.config.js                    # Flat ESLint configuration (eslint-config-expo)
├── jsconfig.json                       # Path alias `@/*` -> `src/*`
├── .gitleaks.toml                      # Gitleaks secret scan config (allowlists client sb_publishable_* key only)
├── .gitignore                          # Excludes node_modules, .expo, dist, /android, /ios, .env, ci-reports, raw CI outputs
│
├── src/                                # Expo Router Frontend Application
│   ├── app/
│   │   ├── _layout.js                  # Root Navigation Stack & Light/Dark ThemeProvider
│   │   ├── index.js                    # Role-adaptive HomeDashboard (Customer, Worker, Admin Portals + 4 tabs + modals)
│   │   ├── login.js                    # Unified AI Role-Detection Login / Sign Up & 1-Tap Quick Chips
│   │   ├── login-customer.js           # Legacy redirect -> /login
│   │   ├── login-worker.js             # Legacy redirect -> /login
│   │   ├── login-admin.js              # Legacy redirect -> /login
│   │   ├── booking-detail.js           # SafeConsole tracking, chat, SOS, simulated calls, incidents & ratings
│   │   ├── wallet.js                   # Wallet balance, Razorpay checkout / web deposit, withdrawal & invoices
│   │   └── ai-assistant.js             # NestAI Trust-Score Simulator & rule-based safety chatbot
│   ├── components/
│   │   ├── MapTilerView.js             # Leaflet 1.9.4 + MapTiler HUD map (iframe on Web, WebView on mobile)
│   │   └── animated-icon.module.css    # Component web styling
│   ├── constants/
│   │   ├── api.js                      # Auto-generated API_BASE_URL (localhost:5001 web, 10.0.2.2/LAN mobile)
│   │   └── theme.js                    # Light/Dark color tokens, fonts, and spacing constants
│   ├── utils/
│   │   ├── auth.js                     # customAuth wrapper & AsyncStorage session management
│   │   └── supabase.js                 # Unused Supabase client stub
│   └── global.css                      # Global web stylesheet
│
├── plugins/
│   └── withLocalNetworkSecurity.js     # Expo Config Plugin injecting Android network_security_config.xml (allows 10.0.2.2/localhost HTTP while blocking external cleartext)
│
├── assets/                             # App icons, splash assets, and assets/sos-alarm.wav siren audio
│
├── scripts/
│   ├── get-ip.js                       # Detects local IPv4 address and regenerates src/constants/api.js
│   ├── ci-api-perf-check.js            # 12 API smoke contract tests + 100-VU/60s keep-alive load benchmark
│   ├── collect-security-and-deploy-checks.js  # Audits npm audit, secrets, SAST regexes, ESLint, dist/, YAML & py_compile
│   ├── ci-run-appium.sh                # CI runner script launching local backend + Appium 2 + Android suite
│   └── reset-project.js                # Standard Expo starter reset utility
│
├── tests/
│   └── run-suite.js                    # 57 automated Node tests (Unit, API, Functional, Validation, Security)
│
├── automation/                         # Web Selenium E2E & Unified Report Generator (Python)
│   ├── requirements.txt                # selenium, openpyxl
│   ├── config/settings.py              # BASE_URL, HEADLESS, waits & local-URL guard
│   ├── data/test_cases_catalog.py      # Web QA metadata catalog
│   ├── drivers/driver_factory.py       # Headless Chrome WebDriver + browser loggingPrefs
│   ├── pages/                          # Page Objects: base_page.py, login_page.py, dashboard_page.py
│   ├── tests/run_suite.py              # 31 Web Selenium E2E checks
│   ├── tests/serve_dist_e2e.py         # Serves dist/ on local HTTP server under /Safenest/ & triggers run_suite.py
│   ├── utils/                          # logger.py, screenshot.py
│   └── reporting/generate_reports.py   # Aggregates JSON outputs into 12-sheet Excel & HTML dashboards (resilient to missing JSONs)
│
├── mobile-automation/appium/           # Android Appium Suite (separate from Selenium)
│   ├── README.md                       # Appium setup & usage guide
│   ├── requirements.txt                # Appium-Python-Client, selenium
│   ├── config/capabilities.py          # Live Android environment detector & UiAutomator2 capabilities
│   ├── data/test_cases.py              # 130 Android test definitions (APP_001 - APP_130)
│   ├── pages/                          # android_base_page.py, android_login_page.py, android_dashboard_page.py
│   └── tests/run_appium_suite.py       # Executes real Appium checks when ready, otherwise records Blocked honestly
│
├── .github/workflows/
│   ├── deploy-and-test.yml             # Main CI testing, local Web E2E, Android APK/Appium & always() Excel reporting
│   └── security-review.yml             # Gitleaks, Trivy, Semgrep, npm audit, 57 backend tests, 100-VU perf & prod auth hardening
│
├── Test Results/                       # Generated Excel (Automation_Test_Report.xlsx, etc.) & HTML dashboards
├── Vulnerability Test Results/         # Historical security/load audit artifacts (security-review.md, k6/artillery/jmeter plans)
└── (root dev helpers)                  # Historical setup/patch scripts (check.js, fix_*.js, inject_*.js, generate_siren.js, replace*.js, rewrite_logins.js, test_supabase.js)
```

> **Note on Root Utility Scripts (`fix_*.js`, `inject_*.js`, `replace*.js`, `test_supabase.js`):** These files exist in the repository root from earlier iterative prototyping; they are not imported by `server.js` or `src/` at runtime. Note also that `inject_rzp.js` is flagged transparently as a `Skipped` low-priority hygiene check (`SEC_HYG_003`) in `scripts/collect-security-and-deploy-checks.js`.

---

## 9. Installation and Setup

### 9.1 Prerequisites
- **Node.js:** v20 LTS or v24 (CI runs Node **24**) + `npm`
- **Python:** 3.12+ (with `pip` / `venv`) for Selenium, Appium scripts, and `openpyxl` Excel reporting
- **Web E2E Browser:** Google Chrome + compatible ChromeDriver (Selenium Manager resolves automatically when online, or provide `CHROME_BIN` / `CHROMEDRIVER_PATH`)
- **Android APK / Appium (optional for mobile runs):**
  - OpenJDK **17** (`temurin`)
  - Android SDK (`cmdline-tools`, `platform-tools` / `adb`, `emulator`)
  - Appium 2 (`appium` + `uiautomator2` driver) and an Android AVD (e.g., API 34 `pixel_6`)

### 9.2 Clone & Install Dependencies
```bash
git clone https://github.com/Hariharan123455/Safenest.git
cd Safenest

# 1. Install Node.js dependencies (frontend + Express backend)
npm ci   # or: npm install

# 2. Create a Python virtual environment & install test/reporting packages
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install --upgrade pip
pip install -r automation/requirements.txt
pip install -r mobile-automation/appium/requirements.txt
```

### 9.3 Configure Environment Variables & Database
1. Create a `.env` file in the project root if you want Razorpay integration or custom ports (see [Section 13](#13-environment-variables) for safe placeholders). `.env` is ignored by `.gitignore`.
2. **Database Setup:** No database server installation is required. On first backend start (`node server.js`), if `db.json` (or `DB_FILE`) is absent, `readDB()` automatically initializes it from `initialData` in `server.js`.
3. **API Host Discovery:** Run `node scripts/get-ip.js` so `src/constants/api.js` points mobile devices on your LAN to your computer's local IPv4 address (`http://<LAN-IP>:5001/api`), while Android emulator builds automatically default to `10.0.2.2:5001` and Web defaults to `http://localhost:5001/api`.

### 9.4 Android Native Project Setup (for APK / Emulator)
`android/` is gitignored and generated dynamically via Expo SDK 58 Prebuild (which also applies `./plugins/withLocalNetworkSecurity.js` cleanly):
```bash
EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install --clean
```

---

## 10. Running Commands

Execute all commands below from the **repository root** (`Safenest/` or `pdd2/`) unless a subdirectory is explicitly noted.

| Task | Verified Command | Notes |
| :--- | :--- | :--- |
| **Install Node packages** | `npm ci` | Clean lockfile install (or `npm install`). |
| **Start Backend only** | `node server.js` | Listens on `http://0.0.0.0:5001`. Optionally set `DB_FILE=/tmp/test-db.json`. |
| **Start Frontend + Backend together** | `npm start` | Runs `node scripts/get-ip.js && node server.js & expo start --max-workers 1` (`package.json`). |
| **Start Web dev server** | `npm run web` | Runs `expo start --web`. |
| **Start Android dev client** | `npm run android` | Runs `expo start --android`. |
| **Export production Web bundle** | `EXPO_NO_TELEMETRY=1 npx expo export --platform web --output-dir dist && cp dist/index.html dist/404.html` | Builds static bundle with `/Safenest` baseUrl in `dist/`. |
| **Run ESLint** | `EXPO_NO_TELEMETRY=1 npx eslint src/ plugins/ --max-warnings=50` *(or `npm run lint`)* | Checks JS/React hooks rules; passes with 0 errors. |
| **Validate Backend JS syntax** | `node -c server.js` | Fast syntax verification. |
| **Run Unit/API/Functional/Security Suite** | `node tests/run-suite.js` | Spawns isolated backend on random ephemeral port using temp DB; runs **57 tests** and outputs `Test Results/JSON/backend-test-results.json`. |
| **Run 12 API Smoke + 100-VU Load Test** | `LOAD_CONCURRENCY=100 LOAD_DURATION_SEC=60 REPORT_DIR="Test Results/JSON" node scripts/ci-api-perf-check.js` | Requires running `node server.js` on `127.0.0.1:5001` (or set `API_ORIGIN`). |
| **Collect Security & Deploy Readiness JSON** | `node scripts/collect-security-and-deploy-checks.js` | Generates `security-results.json` (6 checks) & `deployment-readiness.json` (7 checks). |
| **Run Web Selenium E2E Suite** | `HEADLESS=true ./venv/bin/python automation/tests/serve_dist_e2e.py` | Requires built `dist/` (and `node server.js` running on port `5001` for live backend tests). |
| **Run Appium Android Suite** | `./venv/bin/python mobile-automation/appium/tests/run_appium_suite.py` | Auto-detects `adb`, device, APK, `Appium-Python-Client`, and Appium server; runs live checks if ready or records `Blocked` (`ALLOW_APPIUM_BLOCKED=false` fails if blocked). |
| **Build Self-Contained Android Release APK** | `EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install --clean && (cd android && ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=x86_64 -Pandroid.enableMinifyInReleaseBuilds=false)` | Produces `android/app/build/outputs/apk/release/app-release.apk` signed with Android debug keystore (no release credentials needed). |
| **Generate Excel & HTML Reports** | `./venv/bin/python automation/reporting/generate_reports.py` | Reads `Test Results/JSON/*.json` and outputs `Test Results/Excel/Automation_Test_Report.xlsx` + HTML dashboards. |

---

## 11. Testing and Automation

### 11.1 Test Architecture Overview
SafeNest separates automated verification into dedicated suites that feed structured JSON outputs into a single consolidation script (`automation/reporting/generate_reports.py`):

| Runner Script | Output JSON (`Test Results/JSON/`) | Scope & Real Coverage |
| :--- | :--- | :--- |
| `tests/run-suite.js` | `backend-test-results.json` | **58 tests** (10 Unit, 12 API, 15 Functional, 12 Validation, 9 Security) running against an isolated temp DB (`DB_FILE`) covering HS256 RBAC, ownership, OTP-2 bypass prevention, and production-mode checks. |
| `scripts/ci-api-perf-check.js` | `api-and-performance-results.json` | **12 API contract smoke checks** + **100-VU / 60-second** concurrent keep-alive load benchmark across `/api/health`, `/api/workers`, `/api/bookings`, `/api/admin/stats` (thresholds: P95 `< 500ms`, Error rate `< 1%`). Verified CI/local run: `1,314,228` requests, `21,902.15 req/sec`, `P95 = 4.89 ms`, `0` errors (`0.00%`). |
| `automation/tests/serve_dist_e2e.py` | `execution-results.json` | **31 Web Selenium E2E checks** against headless Chrome serving `dist/` at `/Safenest/` + live Express backend: auth chips, role routing, session persistence, desktop `1440x900` & mobile `390x844` responsive overflow checks, eye toggle, dark/light theme, tabs, NestAI, Wallet, SOS contacts validation, and zero severe console errors. |
| `mobile-automation/appium/tests/run_appium_suite.py` | `appium-results.json` | **130 cataloged Android UI scenarios (`APP_001`–`APP_130`)** spanning Login, Customer Home/Search/Filters, Booking Modal/Cancel, Worker Portal/KYC, Admin Dispatch, Map Radar/Settings, SafeConsole, and Wallet/NestAI. Captures PNG screenshots on failure into `Test Results/Screenshots/`. |
| `scripts/collect-security-and-deploy-checks.js` | `security-results.json`, `deployment-readiness.json` | **6 Security Checks** (`npm audit`, `.env` tracking, runtime secret/SAST regexes, legacy script notice, `.gitleaks.toml`) & **7 Deployment Checks** (`node -c`, ESLint, `dist/index.html`, `404.html`, YAML schema + pure 7-bit ASCII check, Python `py_compile`, core scripts presence). |

### 11.2 Report Outputs (`Test Results/`)
Running `generate_reports.py` builds:
- **`Test Results/Excel/Automation_Test_Report.xlsx`** (12 worksheets with live `COUNTA` / `COUNTIF` / pass-rate Excel formulas):
  1. `Executive Dashboard`
  2. `Master Test Cases`
  3. `Selenium Results`
  4. `Appium Results`
  5. `UI-UX Results`
  6. `Functional Testing`
  7. `Unit Testing`
  8. `API Testing`
  9. `Validation Testing`
  10. `Performance Testing`
  11. `Security Testing`
  12. `Deployment Readiness`
- Auxiliary spreadsheets: `Summary_Report.xlsx`, `Passed_Test_Cases.xlsx`, `Failed_Test_Cases.xlsx`.
- Interactive HTML dashboards (`All`/`Passed`/`Failed`/`Blocked`/`Skipped` filter buttons): `Test Results/HTML/execution-report.html` and `dashboard.html`.

### 11.3 How Status Values Are Defined (Honest Execution Policy)
| Status | Exact Meaning in SafeNest Reports |
| :--- | :--- |
| **Passed** | The automated test actually executed against the target server/browser/device and all assertions succeeded. |
| **Failed** | The test executed and violated an assertion, threw an exception, exceeded a performance threshold, or failed a security check (captures screenshot in Selenium/Appium). |
| **Blocked** | Execution could not start because a required dependency or upstream artifact was unavailable (e.g., `adb` / Android emulator / APK missing locally, `npm audit` unreachable offline, or an upstream CI job failed before emitting JSON -> recorded as `MISS_*`). Never reported as `Passed`. |
| **Skipped** | Test case was intentionally omitted or requires unavailable hardware/external gateway (e.g., single-emulator Appium run skipping hardware biometric prompt or multi-actor/live Razorpay gateway steps, or legacy unexecuted helper file notice `SEC_HYG_003`). Never counted as `Passed`. |

---

## 12. GitHub Actions and CI/CD

> **GitHub Pages Deployment Removed:** All GitHub Pages jobs (`deploy-pages`, `configure-pages`, `upload-pages-artifact`, `pages: write`, `id-token: write`, and `github-pages` environment dependencies) have been completely removed. Static web exports build cleanly for **Vercel** (`vercel.json` -> `dist/` at root `/`), and Selenium runs locally against `dist/` served at root `/` + local Node backend inside the runner.

### 12.1 Workflow 1: `.github/workflows/deploy-and-test.yml`
**Name:** `SafeNest CI Testing & Excel Report Pipeline` (Triggers: `push` / `pull_request` on `main`, `workflow_dispatch`).

1. **`build-and-unit-tests`**, **`web-e2e-and-perf`**, **`android-apk-and-appium`** (builds `apk/SafeNest.apk` first & uploads `SafeNest.apk` artifact, then installs `appium@2` + `uiautomator2@3` & runs API 34 emulator suite), **`vercel-deploy`** (deploys to Vercel on `main` when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` secrets are configured), and **`generate-reports`** (`if: always() && !cancelled()` generating `Automation_Test_Report.xlsx`).

### 12.2 Workflow 2: `.github/workflows/security-review.yml`
**Name:** `Backend Security Audit & Performance Review` (Runs 4 parallel jobs):
1. `secret-scan`: **Gitleaks** (`gitleaks/gitleaks-action@v3` with `.gitleaks.toml`).
2. `dependency-scan`: **Trivy** (`aquasecurity/trivy-action@v0.36.0`) filesystem scan failing on `CRITICAL,HIGH`.
3. `sast-scan`: **Semgrep** (`p/nodejs --severity ERROR --error`) scanning `server.js` and `src/`.
4. `security-and-performance`: Runs `npm audit --audit-level=high`, `node tests/run-suite.js`, 100-VU/60s `ci-api-perf-check.js`, and verifies `NODE_ENV=production` hardening (unknown login rejects with HTTP `401` and `otp/request` never leaks `devOtp`). Uploads `security-audit-results-<run>`.

### 12.3 How to Download Reports & Current Workflow Status/Limitations
- **Downloading Reports:** Open **GitHub → Actions → click a Workflow Run → scroll to Artifacts → click `Automation_Test_Report.xlsx`** (or `safenest-test-results-<run>` for HTML dashboards, screenshots, and logs).
- **Observed Remote Status (at commit `2562fd1`):**
  - `Backend Security Audit & Performance Review` (run `50126590894`): **Passed** (`success` across all 4 jobs).
  - `SafeNest CI Testing & Excel Report Pipeline` (run `50126591487`):
    - `Build Web App, Static Analysis & Backend Tests`: **Passed** (`success`).
    - `Local Selenium E2E, Security Checks & 100-VU Load Test`: **Passed** (`success`).
    - `Generate Consolidated Excel & HTML Reports`: **Passed** (`success`), producing downloadable `Automation_Test_Report.xlsx` (`37,304` bytes) and `safenest-test-results-8` (`89,935` bytes).
    - **Current Limitation:** `Build Android APK & Run Live Appium Emulator Suite` currently fails at Step 9 (`Install Node, Appium Server, UiAutomator2 & Python Appium Dependencies`) before APK compilation/emulator launch, so Android APK and live CI emulator execution remain **incomplete/unverified remotely** until that Node 24/Appium CLI setup step is resolved; meanwhile `generate-reports` records `MISS_APPIUM` honestly.

---

## 13. Environment Variables

Never commit `.env` or real secret values. Below are all environment variables read across the codebase with safe placeholders:

| Variable Name | Used In | Purpose | Safe Example Placeholder |
| :--- | :--- | :--- | :--- |
| `PORT` | `server.js` | HTTP port Express binds (`0.0.0.0`) | `5001` |
| `DB_FILE` | `server.js`, CI, tests | Override JSON database path instead of `./db.json` | `/tmp/safenest-db.json` |
| `NODE_ENV` | `server.js` | Set `production` to disable demo user auto-create, admin escalation & dev OTP fallbacks | `development` / `production` |
| `ALLOWED_ORIGINS` | `server.js` | Comma-separated CORS origin allowlist | `http://localhost:8081,http://127.0.0.1:5001` |
| `RAZORPAY_KEY_ID` | `server.js` | Razorpay server API key ID (optional; routes return `503` if unset) | `rzp_test_your_key_id` |
| `RAZORPAY_KEY_SECRET` | `server.js` | Razorpay server HMAC secret for signature verification | `your_razorpay_secret_here` |
| `EXPO_PUBLIC_RAZORPAY_KEY_ID` | `src/app/wallet.js` | Public Razorpay key embedded inside Checkout HTML WebView | `rzp_test_your_key_id` |
| `EXPO_NO_TELEMETRY` | CLI / Workflows | Prevents Expo CLI from writing telemetry into `~/.expo` | `1` |
| `API_ORIGIN` | `ci-api-perf-check.js` | Target backend base URL for smoke/load test | `http://127.0.0.1:5001` |
| `LOAD_CONCURRENCY` | `ci-api-perf-check.js` | Concurrent virtual workers in load test | `100` |
| `LOAD_DURATION_SEC` | `ci-api-perf-check.js` | Load benchmark duration in seconds | `60` |
| `P95_THRESHOLD_MS` | `ci-api-perf-check.js` | Fail threshold for P95 latency (ms) | `500` |
| `ERROR_RATE_THRESHOLD` | `ci-api-perf-check.js` | Fail threshold for failed request ratio | `0.01` |
| `REPORT_DIR` | `ci-api-perf-check.js` | Directory to write perf JSON & Markdown summary | `Test Results/JSON` |
| `BASE_URL` | `automation/config/settings.py` | URL targeted by Selenium (`serve_dist_e2e.py` sets dynamically) | `http://localhost:8081/Safenest/` |
| `ALLOW_LOCAL_BASE_URL` | `settings.py` | Allow `localhost`/`127.0.0.1` Selenium targets | `true` |
| `HEADLESS` | `settings.py`, `driver_factory.py` | Run Chrome with `--headless=new` | `true` |
| `EXPLICIT_WAIT` / `PAGE_LOAD_TIMEOUT` | `settings.py` | Selenium timeout settings (seconds) | `20` / `30` |
| `RETRY_COUNT` / `MAX_WORKERS` | `settings.py` | Configured Selenium retry/worker settings (`run_suite.py` runs sequentially by default) | `1` / `4` |
| `CHROME_BIN` / `CHROME_PATH` | `driver_factory.py` | Explicit path to Chrome/Chromium binary | `/usr/bin/google-chrome` |
| `CHROMEDRIVER_PATH` | `driver_factory.py` | Explicit path to ChromeDriver executable | `/usr/bin/chromedriver` |
| `APPIUM_SERVER_URL` | `capabilities.py` | Appium 2 server URL | `http://127.0.0.1:4723` |
| `ANDROID_PLATFORM_VERSION` | `capabilities.py` | Android OS version capability | `14` |
| `ANDROID_DEVICE_NAME` | `capabilities.py` | Target Android device/emulator name | `Android Emulator` |
| `ANDROID_APP_PACKAGE` / `_ACTIVITY` | `capabilities.py` | Android package & launcher activity (`app.json`) | `com.pdd2.safenest` / `.MainActivity` |
| `ANDROID_APK_PATH` | `capabilities.py` | Path to built SafeNest `.apk` | `./mobile-automation/appium/apk/safenest-ci.apk` |
| `ALLOW_APPIUM_BLOCKED` | `run_appium_suite.py` | Set `false` in CI so missing Android/emulator/0-pass fails the job | `true` |

---

## 14. Troubleshooting

1. **Expo CLI fails with `EPERM: operation not permitted, mkdir '~/.expo'`:**  
   Prefix Expo commands (`expo export`, `expo prebuild`, `expo lint`) with `EXPO_NO_TELEMETRY=1`.
2. **Wallet top-up returns HTTP `503 Payment gateway is not configured`:**  
   `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are missing or empty in `.env`. Add valid test keys to enable live Razorpay order creation, or test on Web / demo fallback mode in `wallet.js`.
3. **Database pollution during repeated test runs (`db.json` modified):**  
   Start test servers with `DB_FILE=/tmp/ci-db.json` after copying `db.json` cleanly (`cp db.json /tmp/ci-db.json`) so source-controlled `db.json` remains untouched.
4. **Android Release APK cannot reach local Express (`Network request failed`):**  
   Android 9+ blocks plain HTTP by default. Ensure `expo prebuild` ran cleanly with `./plugins/withLocalNetworkSecurity.js` (which injects `network_security_config.xml` permitting HTTP solely for `10.0.2.2`, `localhost`, `127.0.0.1`) and Express is listening on port `5001`.
5. **Android build slow on x86_64 emulator / Gradle OOM:**  
   Pass `-PreactNativeArchitectures=x86_64 -Pandroid.enableMinifyInReleaseBuilds=false` to `./gradlew assembleRelease` so Gradle compiles only `x86_64` native libraries.
6. **Selenium fails looking for `/Safenest/` assets on localhost:**  
   Do not open `dist/index.html` via `file://` or a root static server—because `app.json` configures `experiments.baseUrl: "/Safenest"`, always use `./venv/bin/python automation/tests/serve_dist_e2e.py`, which serves `dist/` under the `/Safenest/` URL prefix with `404.html` SPA fallback.
7. **GitHub Actions workflow fails on `setup-gradle` or Appium CLI install:**  
   `gradle/actions/setup-gradle@v6` (`cache-provider: basic`) fails if run *before* `expo prebuild` creates `./android/*.gradle` (fixed by caching `~/.gradle` via `actions/cache@v5`). For Appium Step 9 failures on Node 24 runners, check npm global permissions or Appium CLI version compatibility, and inspect downloadable `safenest-test-results-*` / `Automation_Test_Report.xlsx` artifacts which still generate via `if: always()`.

---

## 15. Future Enhancements

The following improvements are **not yet implemented** in the current codebase and represent recommended next milestones:

1. **Enforce JWT / Session Auth & Role Middleware on All Protected Backend Routes:** Validate `Authorization: Bearer <token>` and enforce ownership/role checks (`admin` for `/api/admin/*`, user ownership for `/api/users/:id/wallet`, assigned worker/customer checks for `/api/bookings/*`).
2. **Migrate Persistence from `db.json` to PostgreSQL / Supabase:** Replace flat-file `db.json` with atomic relational SQL transactions (`users`, `workers`, `bookings`, `transactions`, `alerts`, `incidents`), removing concurrency bottlenecks and activating `src/utils/supabase.js`.
3. **Real Push Notifications & SMS Gateway:** Add `expo-notifications` (FCM/APNs) and a real SMS provider (e.g., Twilio/MSG91) for live OTP delivery and booking/SOS alerts instead of simulated logs and 4s polling.
4. **Live WebRTC Voice/Video Calling & Real-Time WebSockets:** Upgrade the simulated call modal in `booking-detail.js` and polling loops into real-time WebSockets / WebRTC streams.
5. **LLM-Powered NestAI Assistant:** Connect `/api/ai/chat` to a governed LLM API with context-aware safety triage rather than keyword conditionals.
6. **Complete CI Android Appium Stabilization & Release Keystore Signing:** Fix Step 9 (`appium@2` + `uiautomator2`) in `android-apk-and-appium`, automate remaining unimplemented Android scenarios (`APP_*` currently marked `Skipped`), and add encrypted Play Store keystore secrets (`ANDROID_KEYSTORE_BASE64`) for production APK signing.

---

## 16. Conclusion

SafeNest implements a full end-to-end **Domestic Assistance & Safety Platform** spanning three portals (Customer, Worker, Admin/Dispatch) across Web and Android using **Expo SDK 58 / React Native 0.88.2** and **Express 5**. Core operational workflows—including `scrypt`-hashed authentication, Dual-OTP escrow holds and payouts, automated cancellations/refunds, emergency SOS beacons with siren audio, MapTiler/Leaflet route display, safety incident reporting, digital wallet ledgers, and heuristic NestAI guidance—are implemented and verified locally (`57/57` backend tests, `12/12` API smoke checks, `100-VU/60s` load benchmark passing at `P95 = 4.89ms`, and `31/31` headless Chrome Selenium E2E checks). Automated security scanning (Gitleaks, Trivy, Semgrep, `npm audit`) and consolidated 12-sheet Excel + HTML test reporting execute automatically in GitHub Actions without GitHub Pages dependencies, while full cloud Android Appium execution, RBAC middleware enforcement, and relational database migration remain clearly tracked next milestones.
