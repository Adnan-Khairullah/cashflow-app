const express = require('express');
const path = require('path');
const multer = require('multer');
const config = require('./config');

const app = express();
const publicDir = path.join(__dirname, '..', 'public');

app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(publicDir));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/bills', require('./routes/bills'));
app.use('/api/users', require('./routes/users'));
app.use('/api/reports', require('./routes/reports'));

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(publicDir, 'dashboard.html'));
});

app.get('/password', (req, res) => {
  res.sendFile(path.join(publicDir, 'password.html'));
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return res.status(400).json({ error: tooBig ? 'Photo is too large' : 'Photo upload failed' });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

// Vercel imports the app; `npm start` runs it directly.
if (require.main === module) {
  app.listen(config.port, () => console.log(`CashFlow running at http://localhost:${config.port}`));
}

module.exports = app;
