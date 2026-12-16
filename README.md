# Teleported

Teleported is a full-stack travel discovery, wishlist, and trip-journaling web application built with React, Node.js, Express, and MongoDB. Users can explore destinations across India on an interactive dark map, organize places into wishlists and visited lists, save personal destination notes, and document active trips in a day-by-day journey journal.

---

## Live Demo

- **Web Application:** [https://teleported.vercel.app](https://teleported.vercel.app)

---

## Application Screenshots

| 1. Sign In & Animated Landing View | 2. Interactive India Map View |
| :---: | :---: |
| ![Teleported Sign In Screen](docs/screenshots/1.png) | ![Interactive MapLibre GL Map](docs/screenshots/2.png) |

| 3. Destination Detail Page | 4. Wishlist & Destination Overview |
| :---: | :---: |
| ![Manali Destination Detail Page](docs/screenshots/3.png) | ![Amritsar Wishlisted Destination Detail](docs/screenshots/4.png) |

| 5. Day-by-Day Journey Journal | 6. Map Pin & Floating Place Card |
| :---: | :---: |
| ![Journey Journal with Sticky Notes and To-Dos](docs/screenshots/5.png) | ![Goa Map Marker and Floating Card](docs/screenshots/6.png) |

---

## Features

- **JWT Authentication & Security**
  - User registration and sign-in with `bcryptjs` password hashing, `express-validator` validation, and 7-day JWT sessions.
  - Rate-limited authentication endpoints (`/api/auth/login`, `/api/auth/signup`), Helmet security headers, and automatic client-side session cleanup on HTTP `401` responses.
- **Interactive Map & Quick Preview**
  - Full-screen `MapLibre GL` dark map (`CARTO Dark Matter` vector style) with smooth fly-to animations, custom location pins, and OpenStreetMap/CARTO attribution.
  - Floating destination cards on marker or search selection with one-click Wishlist, Visited, Visiting, and Detail navigation.
- **Destination Search, Filtering & State Guides**
  - Debounced search overlay across destination names and states, trending places grid, and category-filtered Explore view covering 9 categories (`mountain`, `beach`, `hillstation`, `monument`, `island`, `wildlife`, `food`, `amusement`, `city`).
  - Dedicated State Detail pages listing destinations within each state.
- **Wishlist, Visited Tracking & Personal Notes**
  - Persistent user-specific Wishlist and Visited collections with community counters (`wishlistCount`, `visitedCount`).
  - Destination Detail pages featuring photo galleries, popular activities, best seasons to visit, calendar widget, and debounced auto-saved personal notes.
- **Day-by-Day Journey Journal**
  - Start an active trip on any destination and manage multi-day tabs (`Day 1`, `Day 2`, etc.) with draggable color-coded sticky notes, daily free-text entries, to-do checklists, and food logs.
  - Ending a journey automatically moves the destination into the user's Visited list.
- **User Profile & Optimized Avatars**
  - Slide-out profile sidebar displaying journey counts, wishlist thumbnails, dark/light theme preference synced to MongoDB, and client-side resized/compressed avatar uploads (`JPEG`, `PNG`, `WebP`, and animated `GIF` support).

---

## Tech Stack

### Frontend
- **React 19** (`19.2.4`) via **Create React App** (`react-scripts` `5.0.1`)
- **React Router DOM** (`7.13.1`) for client-side routing
- **Axios** (`1.13.6`) with centralized `baseURL` and JWT/401 interceptors
- **MapLibre GL** (`5.21.1`) for interactive vector maps
- **Framer Motion** (`12.38.0`), **React Calendar** (`6.0.0`), **React Icons** (`5.6.0`), **React Toastify** (`11.0.5`)

### Backend
- **Node.js** (`>=18.0.0`) & **Express.js** (`4.18.2`)
- **Mongoose** (`7.8.9`) for MongoDB ODM and cached serverless connections
- **jsonwebtoken** (`9.0.3`) & **bcryptjs** (`3.0.3`) for authentication and password hashing
- **helmet** (`9.0.0`), **express-rate-limit** (`8.7.6`), **express-validator** (`7.3.2`), **cors** (`2.8.5`), **dotenv** (`17.4.1`)

### Database & Deployment
- **MongoDB** / **MongoDB Atlas** (`teleportedDB`)
- **Vercel** (separate frontend static SPA and Express serverless backend deployments)

---

## Architecture Overview

```mermaid
flowchart LR
    Browser["React SPA (Vercel)"] -->|"HTTPS + Bearer JWT (Axios)"| API["Express App (Vercel Functions - bom1)"]
    Browser -->|"Vector Tiles & Style"| MapTiles["CARTO / OpenStreetMap"]
    API -->|"Mongoose Cached Pool (global.__mongooseCache)"| Atlas[("MongoDB Atlas (teleportedDB - ap-south-1)")]
```

1. **Frontend SPA (`frontend/`):** Static React build served by Vercel with `frontend/vercel.json` rewriting client-side routes to `/index.html`. An Axios request interceptor attaches the JWT from `localStorage` (`tp_token`) on protected requests, and a response interceptor clears stale sessions on `401` responses.
2. **Backend API (`backend/`):** Express application exported from `backend/server.js` for Vercel's native Express runtime (with `app.listen()` guarded by `require.main === module` for local development). Requests connect through `backend/db.js` (`global.__mongooseCache`) before reaching `/api/auth`, `/api/places`, or `/api/user`.
3. **Database (`teleportedDB`):** Stores `places` (seeded destination catalog with text index on `name` and `state`) and `users` (credentials, preferences, `wishlist`, `visited`, `visiting` trip journal subdocuments, and per-place `notes`).

### Core API Endpoints

| Prefix | Endpoints | Access |
| :--- | :--- | :--- |
| `/api/health` | `GET /api/health` | Public |
| `/api/auth` | `POST /signup`, `POST /login` | Public (rate-limited) |
| `/api/places` | `GET /popular`, `GET /search?q=`, `GET /category/:category`, `GET /state/:stateName`, `GET /all`, `GET /:id` | Public |
| `/api/user` | `GET /profile`, `PUT /profile`, `PUT /wishlist/:placeId`, `PUT /visited/:placeId`, `PUT /visiting`, `PUT /visiting/day`, `PUT /notes/:placeId` | Protected (`Bearer` JWT) |

---

## Project Structure

```text
Teleported-main/
├── backend/
│   ├── middleware/
│   │   └── authMiddleware.js    # JWT verification middleware
│   ├── models/
│   │   ├── Place.js             # Destination schema + text index
│   │   └── User.js              # User, wishlist, visited, visiting journal & notes schema
│   ├── routes/
│   │   ├── authRoutes.js        # Signup & login routes with validation and rate limiting
│   │   ├── placeRoutes.js       # Popular, search, category, state & place detail endpoints
│   │   └── userRoutes.js        # Protected profile, wishlist, visited, visiting & notes routes
│   ├── .env.example             # Backend environment variable template
│   ├── db.js                    # Cached Mongoose connection helper for serverless reuse
│   ├── package.json             # Backend scripts (start, dev, seed) and dependencies
│   ├── seed.js                  # Safety-guarded local database seeder (37 Indian places)
│   ├── server.js                # Express app configuration, CORS, Helmet & health check
│   └── vercel.json              # Vercel Mumbai (bom1) region configuration
├── docs/
│   └── screenshots/             # Application screenshots (1.png – 6.png)
├── frontend/
│   ├── public/                  # Static HTML, manifest & background video asset
│   ├── src/
│   │   ├── api/axios.js         # Centralized Axios instance + auth/401 interceptors
│   │   ├── components/          # MapView, Navbar, FloatingCard, SearchOverlay, ProfileSidebar
│   │   ├── context/             # AuthContext, PlacesContext, ThemeContext
│   │   ├── pages/               # Login, Signup, Home, Explore, PlaceDetail, StateDetail, Wishlist, Visited, Visiting
│   │   ├── styles/              # Modular CSS (global, auth, map, components)
│   │   ├── App.js               # React Router routes and Protected wrapper
│   │   └── index.js             # App entry point and context providers
│   ├── .env.example             # Frontend environment variable template
│   ├── package.json             # Frontend scripts and dependencies
│   └── vercel.json              # SPA rewrite rule for BrowserRouter routes
└── README.md
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 18.0.0` and **npm**
- **MongoDB** running locally (`127.0.0.1:27017`) or a **MongoDB Atlas** URI

### 1. Clone the repository

```bash
git clone https://github.com/darksaber2311/Teleported-main.git
cd Teleported-main
```

### 2. Backend setup

```bash
cd backend
npm install
```

Create `backend/.env` from `backend/.env.example`:

```bash
cp .env.example .env
```

*(On Windows PowerShell: `Copy-Item .env.example .env`)*

Optional — seed the local development database (`backend/seed.js` enforces local-only safety checks and requires `--confirm-seed`):

```bash
npm run seed -- --confirm-seed
```

Start the backend server:

```bash
# Development (with nodemon)
npm run dev

# Production mode locally
npm start
```

The backend runs on `http://localhost:5000` by default.

### 3. Frontend setup

Open a new terminal in the repository root:

```bash
cd frontend
npm install
```

Create `frontend/.env` from `frontend/.env.example`:

```bash
cp .env.example .env
```

*(On Windows PowerShell: `Copy-Item .env.example .env`)*

Start the React development server:

```bash
npm start
```

The frontend opens at `http://localhost:3000`.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `MONGO_URI` | MongoDB connection string (`mongodb://` locally or `mongodb+srv://` for Atlas) | `mongodb://127.0.0.1:27017/teleportedDB` |
| `JWT_SECRET` | Secret key used to sign and verify JWT tokens | Replace with a strong random secret |
| `PORT` | Port for local Express server (`app.listen` is skipped on Vercel) | `5000` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS (comma-separated for multiple origins) | `http://localhost:3000` |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |

### Frontend (`frontend/.env`)

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `REACT_APP_API_URL` | Base URL for backend API requests (baked into CRA bundle at build time) | `http://localhost:5000/api` |

---

## Deployment

Teleported is deployed as **two separate Vercel projects** connected to **MongoDB Atlas** (`ap-south-1`):

1. **Backend Project (Root Directory: `backend`)**
   - Uses Vercel's native Express framework integration (`backend/server.js` exports `app`) and `backend/vercel.json` (`"regions": ["bom1"]`) to co-locate functions with the Mumbai Atlas cluster.
   - Configure `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (the Vercel frontend URL), and `NODE_ENV=production` in Vercel Project Settings.
2. **Frontend Project (Root Directory: `frontend`)**
   - Standard Create React App build (`npm run build`, output directory `build`), with `frontend/vercel.json` handling SPA client-side route rewrites.
   - Configure `REACT_APP_API_URL` pointing to `https://<backend-domain>/api` before building.

---

## Future Improvements (Planned)

- **Media optimization & external storage:** Compress or externally host the login background video (`frontend/public/earthAnimation.mp4`) and move user avatar/journal photo uploads from Base64 strings to object storage (such as S3 or Cloudinary).
- **Automated test suite:** Replace the default CRA `App.test.js` smoke test with component, integration, and API tests.
- **Expanded destination catalog:** Add international destinations and user-submitted place suggestions beyond the initial curated Indian dataset.
- **Account recovery & sharing:** Add email verification, password reset flows, and shareable read-only trip itineraries.
- **Repository cleanup:** Remove unused legacy starter components and dependencies left over from early prototyping.
