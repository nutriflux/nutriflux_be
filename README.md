# NutriFlux Backend

Node.js/Express backend za NutriFlux aplikaciju sa MongoDB Atlas/Mongoose bazom i JWT autentifikacijom.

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
OPEN_FOOD_FACTS_USER_AGENT
MYMEMORY_CONTACT_EMAIL
USDA_API_KEY
IMAGEKIT_PRIVATE_KEY
```

`OPEN_FOOD_FACTS_USER_AGENT` treba identificirati aplikaciju i sadržati kontakt,
na primjer `NutriFlux/1.0 (nutriflux026@gmail.com)`. URL Search-a-licious servisa
ima podrazumijevanu vrijednost, ali se može promijeniti kroz
`OPEN_FOOD_FACTS_SEARCH_URL`. Product-by-barcode URL se po potrebi mijenja kroz
`OPEN_FOOD_FACTS_PRODUCT_URL`.

`MYMEMORY_CONTACT_EMAIL` nije tajna i šalje se MyMemory servisu kao kontakt
parametar. Registracija nije potrebna, a kontakt email povećava njihov dnevni
limit. `USDA_API_KEY` je besplatni data.gov API ključ za FoodData Central i na
Renderu treba koristiti vlastiti ključ. Podrazumijevani `DEMO_KEY` služi samo
za lokalno testiranje zbog vrlo niskog limita.

`IMAGEKIT_PRIVATE_KEY` se kopira iz ImageKit Developer options/API keys i
postavlja samo na Render backendu. Flutter aplikacija ga ne smije sadržavati.
Backend prihvata JPEG, PNG i WebP sliku do 5 MB, šalje je na ImageKit i čuva
URL i `fileId` uz jelo kako bi se slika mogla ukloniti zajedno s jelom.

Backend sluša na `0.0.0.0` po defaultu, pa mu uređaj na istoj lokalnoj mreži
može pristupiti preko IP adrese računara.

## Endpointi

Javne rute:

```text
GET  /api/health
POST /api/auth/register
POST /api/auth/login
POST /api/auth/plan/preview
```

Zaštićene rute koriste header:

```text
Authorization: Bearer <token>
```

Profile:

```text
GET  /api/profile/me
PUT  /api/profile/body
POST /api/profile/goal/calculate
PUT  /api/profile/goal
```

Backend je jedini autoritet za kalorijski i makronutritivni plan. Koristi
Mifflin–St Jeor procjenu, nivo aktivnosti i odabrani tempo promjene mase.
Klijentske vrijednosti kalorija i makroa se ne prihvataju. Makroi se raspoređuju
kao 30% proteina, 25% masti i 45% ugljikohidrata, a tempo je ograničen na najviše
1 kg sedmično. Rezultat je procjena, ne medicinski savjet.

Products:

```text
GET  /api/products?search=rice
GET  /api/products/popular?limit=12
GET  /api/products/search?q=plazma%20keks
GET  /api/products/barcode/8600043003321
POST /api/products
GET  /api/products/:id
```

`/api/products/search` prvo pretražuje javne i korisnikove proizvode u MongoDB.
Zatim paralelno pretražuje brendirane proizvode kroz Open Food Facts i prevodi
bosanski upit na engleski kroz MyMemory kako bi generičke namirnice pronašao u
USDA FoodData Central katalogu. Vanjski rezultati se keširaju kao javni
proizvodi u MongoDB. Pri pokretanju servera idempotentno se seeduje 30 često
korištenih regionalnih namirnica.

`/api/products/barcode/:barcode` prvo provjerava dostupne proizvode u MongoDB,
a zatim koristi Open Food Facts product endpoint i pronađeni proizvod kešira u
MongoDB katalogu.

Recipes:

```text
GET    /api/recipes?search=salad
GET    /api/recipes?mine=true
GET    /api/recipes/explore?feed=public&limit=10
GET    /api/recipes/explore?feed=following&limit=10&cursor=<recipeId>
POST   /api/recipes (JSON ili multipart: `payload` JSON + `image`)
GET    /api/recipes/:id
PUT    /api/recipes/:id
DELETE /api/recipes/:id
POST   /api/recipes/:id/like
DELETE /api/recipes/:id/like
```

Daily logs:

```text
GET    /api/logs/today
GET    /api/logs?date=2026-06-25
PUT    /api/logs/meals/:mealType
POST   /api/logs/items
DELETE /api/logs/items/:itemId
GET    /api/logs/progress?date=2026-06-25
```

`PUT /api/logs/meals/:mealType` zamjenjuje sve stavke odabranog obroka u jednom
zapisu i ponovo računa dnevne nutritivne totale. Flutter editor koristi ovu rutu
tek nakon što korisnik pritisne `Gotovo`.

Social:

```text
GET    /api/social/users?search=test&page=1&limit=15
GET    /api/social/users/:userId
GET    /api/social/users/:userId/recipes?limit=10&cursor=<recipeId>
POST   /api/social/follow/:userId
DELETE /api/social/follow/:userId
GET    /api/social/following
GET    /api/social/followers
```

Pretraga korisnika zahtijeva `search` od najmanje dva znaka i ne vraća listu
svih naloga kada upit nije poslan. Explore feed koristi cursor pagination:
prvi zahtjev se šalje bez `cursor`
parametra, a sljedeći koristi `pagination.nextCursor` iz prethodnog odgovora.
`feed=public` vraća javna jela, dok `feed=following` vraća dostupna jela autora
koje prijavljeni korisnik prati. Profil drugog korisnika vraća samo javna jela
i ona s ograničenom vidljivošću za koja stvarni follow odnos daje pristup.
Email adresa se ne izlaže kroz korisničku pretragu ili javni profil.

Collections:

```text
POST   /api/collections
GET    /api/collections
GET    /api/collections/:id
PUT    /api/collections/:id
POST   /api/collections/:id/recipes/:recipeId
DELETE /api/collections/:id/recipes/:recipeId
DELETE /api/collections/:id
```

## Curl primjeri

Postavi bazni URL:

```bash
API_URL=http://localhost:5000
```

Register:

```bash
curl -X POST "$API_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "test@example.com",
    "password": "test12345",
    "bodyProfile": {
      "heightCm": 180,
      "weightKg": 82,
      "targetWeightKg": 78,
      "age": 30,
      "gender": "male",
      "activityLevel": "moderate",
      "goalType": "lose_weight",
      "weeklyWeightChangeKg": 0.5
    }
  }'
```

Backend iz `bodyProfile` sam računa i sprema cilj. Uspješna registracija odmah
vraća `token`, `user` i `nutritionPlan`, pa poseban login poziv nije potreban.

Login:

```bash
curl -X POST "$API_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "test12345"
  }'
```

Sačuvaj token iz login odgovora:

```bash
TOKEN=eyJhbGciOi...
```

Create body profile:

```bash
curl -X PUT "$API_URL/api/profile/body" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "heightCm": 180,
    "weightKg": 82,
    "targetWeightKg": 78,
    "age": 30,
    "gender": "male",
    "activityLevel": "moderate",
    "goalType": "lose_weight",
    "weeklyWeightChangeKg": 0.5
  }'
```

Calculate nutrition goal:

```bash
curl -X POST "$API_URL/api/profile/goal/calculate" \
  -H "Authorization: Bearer $TOKEN"
```

Create product:

```bash
curl -X POST "$API_URL/api/products" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Banana",
    "caloriesPer100": 89,
    "proteinPer100": 1.1,
    "carbsPer100": 22.8,
    "fatPer100": 0.3,
    "unitType": "g"
  }'
```

Search the combined catalog:

```bash
curl "$API_URL/api/products/search?q=plazma%20keks" \
  -H "Authorization: Bearer $TOKEN"
```

Find a product by barcode:

```bash
curl "$API_URL/api/products/barcode/8600043003321" \
  -H "Authorization: Bearer $TOKEN"
```

Create recipe:

```bash
PRODUCT_ID=replace_with_product_id

curl -X POST "$API_URL/api/recipes" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Simple banana snack",
    "description": "Quick snack",
    "servings": 1,
    "visibility": "private",
    "ingredients": [
      {
        "product": "'"$PRODUCT_ID"'",
        "quantity": 120,
        "unitType": "g"
      }
    ]
  }'
```

Add product to daily log:

```bash
curl -X POST "$API_URL/api/logs/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2026-06-25",
    "mealType": "breakfast",
    "itemType": "product",
    "productId": "'"$PRODUCT_ID"'",
    "quantity": 120,
    "unitType": "g"
  }'
```

Add a fallback/custom product snapshot to the daily log (without a saved
`FoodProduct` ID):

```bash
curl -X POST "$API_URL/api/logs/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2026-06-25",
    "mealType": "snack",
    "itemType": "snapshot",
    "name": "Jabuka",
    "quantity": 180,
    "unitType": "g",
    "calories": 95,
    "protein": 0.5,
    "carbs": 25,
    "fat": 0.3,
    "isCustom": false
  }'
```

Get progress:

```bash
curl "$API_URL/api/logs/progress?date=2026-06-25" \
  -H "Authorization: Bearer $TOKEN"
```
