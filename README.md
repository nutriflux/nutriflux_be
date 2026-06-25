# NutriFlux Backend

Minimalni Node.js/Express backend za NutriFlux aplikaciju, spreman za lokalno pokretanje i Render Web Service deploy.

## Lokalno pokretanje

```bash
npm install
cp .env.example .env
npm run dev
```

U `.env` postavi stvarne vrijednosti za MongoDB konekciju i JWT secret.

## Render deploy

Render Web Service postavke:

```text
Build command: npm install
Start command: npm start
```

Potrebne environment varijable:

```text
MONGODB_URI
JWT_SECRET
NODE_ENV
```

## Test rute

```text
GET /api/health
POST /api/auth/register
POST /api/auth/login
```
