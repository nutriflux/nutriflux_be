const express = require('express');
const cors = require('cors');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const collectionRoutes = require('./routes/collection.routes');
const logRoutes = require('./routes/log.routes');
const productRoutes = require('./routes/product.routes');
const profileRoutes = require('./routes/profile.routes');
const recipeRoutes = require('./routes/recipe.routes');
const socialRoutes = require('./routes/social.routes');

const app = express();

app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/products', productRoutes);
app.use('/api/recipes', recipeRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/collections', collectionRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Slika može imati najviše 5 MB.'
        : 'Slika se nije mogla obraditi.';
    return res.status(400).json({ message });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid id format' });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      message: Object.values(err.errors)
        .map((error) => error.message)
        .join(', '),
    });
  }

  if (err.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || {})[0];
    const message =
      duplicateField === 'email'
        ? 'Nalog sa ovom email adresom već postoji.'
        : 'Vrijednost već postoji.';

    return res.status(409).json({ message });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error(err.stack || err.message);
  }

  res.status(statusCode).json({
    message: err.message || 'Server error',
  });
});

module.exports = app;
