# CloudBake

An artisanal bakery e-commerce platform featuring AI-powered personalized recommendations, interactive custom cake building, verified 5-star customer reviews, and integrated Khalti digital payments.

[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5.x-blue.svg)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209.x-green.svg)](https://mongoosejs.com)
[![Payment](https://img.shields.io/badge/Payment-Khalti%20KPG--2-purple.svg)](https://khalti.com)
[![AI Integration](https://img.shields.io/badge/AI-Google%20Gemini-orange.svg)](https://ai.google.dev)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)

---

## What & Why

CloudBake provides an end-to-end digital bakery experience connecting customers directly with freshly baked goods and bespoke cake crafting. Traditional bakery ordering suffers from opaque pricing, manual phone coordination, and disjointed payment tracking. 

CloudBake bridges this gap by combining modular procedural backend APIs with client-side reactive rendering, featuring instant real-time quotes for multi-tiered custom cakes, hybrid recommendation algorithms, and verified post-purchase receipt generation.

---

## Key Features

- **Personalized Recommendations ("Just For You")** — Hybrid content-based recommendation engine scoring products dynamically based on user category affinities, browsing interactions, and previous purchase patterns.
- **Khalti e-Payment Integration (KPG-2)** — Complete sandbox & production flow handling OTP verification, server-side lookup validation (`/epayment/lookup/`), and dynamic print-ready digital receipts.
- **Verified Purchase Review System** — 5-star ratings with optional reviews restricted exclusively to customers who completed verified purchases, featuring automatic real-time average recalculation.
- **Interactive Custom Cake Builder** — Multi-mode custom order system calculating quotes dynamically based on tiers, flavors, fillings, icing, occasion decorations, and reference photo uploads.
- **Dynamic Database-Driven Statistics** — Real-time homepage metrics powered by live MongoDB counts for active users, fulfilled orders, and customer satisfaction.
- **Semantic & AI Product Search** — Dual-mode search engine powered by Google Gemini embeddings with automatic regex fallback for typo-tolerant catalog discovery.
- **Store Administration Portal** — Comprehensive management dashboard for product catalog CRUD, order lifecycle tracking, custom cake quotes, and promotional codes.

---

## Architecture

CloudBake is built using a **Structure-Based (Modular MVC)** architecture separating API routes, controllers, database models, and static frontend assets:

```mermaid
graph TD
    Client["Client Browser<br/>(HTML5 / CSS3 / Vanilla JS)"]
    
    subgraph Express_Backend ["Node.js / Express Server (Port 5000 / 5500)"]
        Router["Express Route Handlers<br/>(/api/products, /api/orders, /api/khalti)"]
        AuthMiddleware["JWT Auth Middleware & Protection"]
        Controllers["Modular Controllers<br/>(product, order, khalti, auth, admin)"]
    end
    
    subgraph Data_Services ["External Services & Persistence"]
        DB[("MongoDB<br/>(Users, Products, Orders, Reviews)")]
        KhaltiAPI["Khalti Gateway API<br/>(Initiate / Lookup Verification)"]
        GeminiAPI["Google Gemini API<br/>(Semantic Search Embeddings)"]
        Cloudinary["Cloudinary CDN<br/>(Image Asset Storage)"]
    end

    Client -->|HTTP / REST JSON| Router
    Router --> AuthMiddleware
    AuthMiddleware --> Controllers
    Controllers -->|Mongoose ODM| DB
    Controllers -->|HTTPS Webhook / REST| KhaltiAPI
    Controllers -->|SDK API Calls| GeminiAPI
    Controllers -->|Asset Uploads| Cloudinary
```

---

## Quick Start

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **MongoDB**: Local MongoDB instance running on `mongodb://127.0.0.1:27017` or a MongoDB Atlas URI
- **Git**

### Installation in 4 Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/bakery.git
   cd bakery/backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Create a `.env` file inside the `backend/` directory (or use the provided defaults):
   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/cloudbake
   JWT_SECRET=your_jwt_secret_key
   FRONTEND_URL=http://localhost:5000

   # Khalti Sandbox Credentials
   KHALTI_SECRET_KEY=Key 05bf95cc57244045b8df5fad06748dab
   KHALTI_GATEWAY_URL=https://dev.khalti.com/api/v2

   # Google Gemini AI (Optional for AI Search)
   GEMINI_API_KEY=your_gemini_api_key
   ```

4. **Seed initial database & start server:**
   ```bash
   # Seed default products, categories, and test accounts
   npm run seed

   # Launch development server
   npm run dev
   ```

Open **`http://localhost:5000`** in your browser.

> **Default Seed Accounts:**
> - **Admin:** `admin@cloudbake.com` / `admin123`
> - **Customer:** `customer@example.com` / `password123`

---

## Environment Configuration

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Number | `5000` | Port for the Express application server |
| `MONGODB_URI` | String | `mongodb://127.0.0.1:27017/cloudbake` | MongoDB connection string |
| `JWT_SECRET` | String | `—` *(Required)* | Secret key for signing JSON Web Tokens |
| `KHALTI_SECRET_KEY` | String | *Khalti Dev Test Key* | Merchant API secret key for payment authorization |
| `KHALTI_GATEWAY_URL` | String | `https://dev.khalti.com/api/v2` | Khalti API gateway endpoint |
| `FRONTEND_URL` | String | `http://localhost:5000` | Client origin for Khalti redirect callbacks |
| `GEMINI_API_KEY` | String | `—` *(Optional)* | Google Generative AI API key for semantic search |
| `CLOUDINARY_CLOUD_NAME` | String | `—` *(Optional)* | Cloudinary cloud name for user image uploads |

---

## Core API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register new customer account |
| `POST` | `/api/auth/login` | Public | Authenticate user and issue JWT token |
| `GET` | `/api/products` | Public | List all bakery catalog products |
| `GET` | `/api/products/search` | Public | AI-powered & regex product search |
| `GET` | `/api/products/recommendations/personalized` | Private | Fetch personalized "Just For You" product list |
| `POST` | `/api/products/:id/reviews` | Private | Submit verified 5-star product rating & review |
| `POST` | `/api/orders` | Private | Place new standard order (COD / Khalti) |
| `POST` | `/api/orders/custom` | Public | Submit custom cake request & specifications |
| `POST` | `/api/khalti/initiate` | Private | Initiate Khalti payment and retrieve redirect URL |
| `POST` | `/api/khalti/verify` | Public | Verify payment callback via Khalti Lookup API |
| `GET` | `/api/stats/homepage` | Public | Fetch real-time live customer and order metrics |

---

## System Design & UML Diagrams

Standardized architectural, behavioral, and data models are available in the [`diagrams/`](diagrams) directory in both **native Draw.io (`.drawio`)** and **PlantUML (`.puml`)** formats:

- **Class Diagram**: [`diagrams/class-diagram.drawio`](diagrams/class-diagram.drawio) — Complete domain entities, value objects, and multiplicities.
- **Use Case Diagram**: [`diagrams/usecase-diagram.drawio`](diagrams/usecase-diagram.drawio) — System actors (Guest, Customer, Admin, Khalti) and boundary use cases.
- **Sequence Diagram**: [`diagrams/sequence-diagram.drawio`](diagrams/sequence-diagram.drawio) — End-to-end Khalti payment verification and receipt lifecycle.
- **Entity-Relationship Diagram (Chen's)**: [`diagrams/er-diagram.drawio`](diagrams/er-diagram.drawio) — Diamond relational schema layout with attributes.
- **Level 0 Context DFD**: [`diagrams/dfd-level-0.drawio`](diagrams/dfd-level-0.drawio) — High-level system data boundary and external entities.
- **Level 1 Decomposition DFD**: [`diagrams/dfd-level-1.drawio`](diagrams/dfd-level-1.drawio) — Multi-process data flows and persistent stores.

---

## Project Structure

```text
bakery/
├── backend/
│   ├── config/             # Database connection & serverless cache
│   ├── controllers/        # Modular business logic (auth, product, order, khalti)
│   ├── middleware/         # JWT verification, upload handlers & security guards
│   ├── models/             # Mongoose schemas (User, Product, Order, Review, Promo)
│   ├── public/             # Frontend assets (HTML, CSS, JS client modules)
│   │   ├── js/             # Client controllers (cart.js, checkout.js, menu.js)
│   │   ├── index.html      # Homepage with dynamic statistics & recommendations
│   │   ├── menu.html       # Catalog with 5-star review modal
│   │   └── payment-verify.html # Digital Khalti payment receipt & confirmation
│   ├── routes/             # REST API routing definitions
│   ├── package.json        # Backend dependencies & npm scripts
│   ├── seed.js             # Initial database seeding script
│   └── server.js           # Express application entrypoint
├── diagrams/               # Academic UML, ER, and DFD diagram files (.drawio & .puml)
└── README.md               # Project documentation
```

---

## Contributing

Contributions are welcome. Please follow these guidelines:

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

This project is licensed under the [ISC License](LICENSE).
