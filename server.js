const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Importar rutas
const scrapingRoutes = require('./routes/scraping');
const emailRoutes = require('./routes/emails');
const outreachRoutes = require('./routes/outreach');
const leadsRoutes = require('./routes/leads');

// Usar rutas
app.use('/api/scraping', scrapingRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/outreach', outreachRoutes);
app.use('/api/leads', leadsRoutes);

// Dashboard
app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

// Root -> Dashboard
app.get('/', (req, res) => {
    res.redirect('/dashboard');
});

// API info
app.get('/api', (req, res) => {
    res.json({
        success: true,
        message: 'API de Prospeccion UGC - Laura Castillo',
        endpoints: {
            leads_search: '/api/leads/search',
            leads_catalog: '/api/leads/catalog',
            leads_stats: '/api/leads/catalog/stats',
            leads_process: '/api/leads/process/:id',
            emails: '/api/emails/find',
            research: '/api/outreach/research'
        }
    });
});

// Iniciar servidor (0.0.0.0 para cloud)
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 API Laura UGC corriendo en puerto ${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard\n`);
});
