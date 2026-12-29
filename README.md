# Store Ops Console

**Live Demo:** [https://store-ops-rishika.ai.studio]

An internal retail inventory and allocation dashboard built for a fashion retail scenario (inspired by Koskii). It helps operations teams view store stock, manage SKUs, and generate data-driven stock allocation suggestions across stores based on 28-day sales velocity.

## Features

- **Dashboard**: KPIs (Total SKUs, Active Stores, Units in Stock, Pending Allocations), stock-by-store bar chart, and recent activity feed.
- **Store Management**: Visual store cards with cover imagery, city details, stock status indicators, and slide-over creation form.
- **Product Catalog**: SKU management with category filters, search, product imagery, unit cost, and per-store stock detail drawer.
- **Allocation Engine**: Computes suggested stock distribution per store using 28-day sales share × available inventory, with transparent reasoning per store.
- **Auth UI + Protected Routes**: Login/register screens and route guards. *(See Demo Auth Mode note below.)*
- **Real-Time Hook**: WebSocket (`wse`) integration wired for live allocation updates.

## Tech Stack

- **Frontend**: React, Vite, TypeScript, Tailwind CSS, Recharts, Lucide React
- **Backend**: Node/TypeScript server & FastAPI-compatible allocation logic (`backend/`)
- **Database**: SQLite (dev) / PostgreSQL ready via `DATABASE_URL`
- **Real-Time**: WebSocket Engine (WSE)

## Running Locally (Full Stack)

```bash
cp .env.example .env
# Configure DATABASE_URL, BACKEND_PORT, WSE_PORT, CORS_ORIGINS

npm install
npm run dev
