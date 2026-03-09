const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Importar rutas (las crearemos después)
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

// Ruta principal
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: '🎨 API Completa de Prospección UGC - Laura Castillo',
        endpoints: {
            // Buscador de leads (NUEVO)
            leads_search: '/api/leads/search',
            leads_search_adzuna: '/api/leads/search/adzuna',
            leads_search_apollo: '/api/leads/search/apollo',
            leads_search_meta: '/api/leads/search/meta-ads',
            leads_search_instagram: '/api/leads/search/instagram',
            leads_search_shopify: '/api/leads/search/shopify',
            leads_catalog: '/api/leads/catalog',
            leads_stats: '/api/leads/catalog/stats',
            leads_score: '/api/leads/score',
            leads_process: '/api/leads/process/:id',
            // Existentes
            scraping: '/api/scraping/meta-ads',
            emails: '/api/emails/find',
            research: '/api/outreach/research',
            generate_email: '/api/outreach/generate',
            send_bulk: '/api/outreach/send-bulk'
        },
        mode: process.env.MODE
    });
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`\n🚀 API Laura UGC corriendo en http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard\n`);
});