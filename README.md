# Store Ops Console

An internal retail inventory and allocation dashboard built for a fashion retail scenario (inspired by Koskii). It helps operations teams view store stock, manage SKUs, and generate data-driven stock allocation suggestions across stores based on 28-day sales velocity.

## Features

- **Authentication**: Secure sign-in flow using environment-configured JWT/session auth.
- **Dashboard**: High-level KPIs (Total SKUs, Active Stores, Units in Stock, Pending Allocations), stock-by-store bar chart, and recent activity feed.
- **Store Management**: Visual store cards with cover imagery, city details, stock status indicators, and slide-over creation form.
- **Product Catalog**: SKU management with category filters, search, product imagery, unit cost, and per-store stock detail drawer.
- **Smart Allocation Engine**: Computes suggested stock distribution per store using 28-day sales share × available inventory, with transparent reasoning per store.
- **Real-Time Updates**: Live WebSocket (`wse`) push notifications update allocation charts and tables across connected clients without page refresh.

## Tech Stack

- **Frontend**: React, Vite, TypeScript, Tailwind CSS, Recharts, Lucide React
- **Backend**: Node/TypeScript server & FastAPI-compatible allocation logic (`backend/`)
- **Database**: SQLite (dev) / PostgreSQL ready via `DATABASE_URL`
- **Real-Time**: WebSocket Engine (WSE)
- **Auth**: Token-based protected routes

## Repository Structure

```text
├── backend/          # Allocation logic, schemas, and API handlers
├── src/              # React frontend pages, components, hooks, and styles
├── server.ts         # Local/preview server entrypoint
├── .env.example      # Required environment variables
├── index.html        # Vite HTML entry
├── metadata.json     # AI Studio app metadata
├── package.json      # Dependencies & scripts
└── vite.config.ts    # Vite configuration
