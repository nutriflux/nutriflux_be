require('dotenv').config();

const app = require('./src/app');
const connectDB = require('./src/config/db');
const seedCommonProducts = require('./src/services/productSeed.service');

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

const startServer = async () => {
  await connectDB();
  await seedCommonProducts();

  app.listen(PORT, HOST, () => {
    console.log(`NutriFlux API server running at http://${HOST}:${PORT}`);
  });
};

startServer();
