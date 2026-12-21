# ClinicCare — Homeopathy Clinic Management

Multi-clinic SaaS: React + Vite (`client/`), Express (`server/`), PostgreSQL. UI reference: `prototype/`.

## Run (development)
1. Start PostgreSQL: `C:\pgsql\bin\pg_ctl.exe -D C:\pgsql\data -l C:\pgsql\pg.log start`
2. `npm install`
3. Copy `server/.env.example` to `server/.env` and fill in values.
4. `npm run migrate` then `npm run dev` (web: http://localhost:5173, API: http://localhost:4000)
5. `npm test`
