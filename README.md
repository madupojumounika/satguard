# SatGuard AI

**SatGuard AI – An AI-Powered 3D Spacecraft Digital Twin for Satellite Health Monitoring, Orbital Visualization and Predictive Fault Intelligence.**

## Monorepo Architecture

```text
SatGuard/
├── frontend/     # React + TypeScript + Vite + Tailwind + Three.js / R3F / Drei / CesiumJS + GSAP + Recharts
├── backend/      # Node.js + Express + TypeScript (planned)
├── ai-service/   # Python + FastAPI (planned)
├── datasets/     # Open telemetry benchmarks & dataset storage (planned)
├── docs/         # Architecture, UI/UX, data sources, AI research & roadmap docs
└── scripts/      # Project automation & preprocessing scripts (planned)
```

## Documentation

- [Architecture Overview](./docs/ARCHITECTURE.md)
- [UI/UX Design System](./docs/UI_UX_DESIGN.md)
- [UI Implementation Progress](./docs/UI_PROGRESS.md)
- [Data Sources](./docs/DATA_SOURCES.md)
- [AI Research Notes](./docs/AI_RESEARCH.md)
- [Development Roadmap](./docs/DEVELOPMENT_ROADMAP.md)

## Quick Start (Frontend Foundation)

```bash
cd frontend
npm install
npm run dev
```

## Disclosure

SatGuard AI is an independent software and research prototype. It is not affiliated with or endorsed by NASA, ESA, or ISRO.
