const express = require('express');
const router = express.Router();
const axios = require('axios');
const cheerio = require('cheerio');

// Almacenamiento temporal de leads
let leadsDatabase = [];

// ========================================
// SCRAPEAR META ADS LIBRARY
// ========================================
router.post('/meta-ads', async (req, res) => {
  try {
    const { 
      keyword = 'app móvil', 
      country = 'ES',
      sector = 'tecnologia',
      limit = 20 
    } = req.body;

    console.log(`🔍 Scrapeando Meta Ads: ${keyword} en ${country}`);

    // Simular resultados (en producción usarías Apify o scraper real)
    const mockLeads = generateMockLeads(keyword, sector, limit);
    
    // Guardar en base de datos temporal
    leadsDatabase.push(...mockLeads);

    res.json({
      success: true,
      message: `${mockLeads.length} empresas encontradas`,
      leads: mockLeads,
      next_step: 'Usa /api/emails/find para conseguir sus emails'
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// ========================================
// SCRAPEAR INSTAGRAM
// ========================================
router.post('/instagram', async (req, res) => {
  try {
    const { 
      hashtag = 'startupespañola',
      sector = 'tecnologia',
      limit = 20 
    } = req.body;

    console.log(`📸 Scrapeando Instagram: #${hashtag}`);

    const mockLeads = generateMockInstagramLeads(hashtag, sector, limit);
    leadsDatabase.push(...mockLeads);

    res.json({
      success: true,
      message: `${mockLeads.length} cuentas encontradas`,
      leads: mockLeads
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// OBTENER TODOS LOS LEADS
// ========================================
router.get('/leads', (req, res) => {
  res.json({
    success: true,
    total: leadsDatabase.length,
    leads: leadsDatabase
  });
});

// ========================================
// LIMPIAR BASE DE DATOS
// ========================================
router.delete('/leads', (req, res) => {
  leadsDatabase = [];
  res.json({ success: true, message: 'Base de datos limpiada' });
});

// ========================================
// FUNCIONES AUXILIARES (MOCK DATA)
// ========================================
function generateMockLeads(keyword, sector, limit) {
  const companies = [
    { name: 'TechStartup Madrid', website: 'techstartup.es', followers: 15000, active_ads: 12 },
    { name: 'FitnessFoodApp', website: 'fitnessfood.es', followers: 25000, active_ads: 8 },
    { name: 'EduTech Online', website: 'edutech.com', followers: 18000, active_ads: 15 },
    { name: 'GreenFood Organic', website: 'greenfood.es', followers: 30000, active_ads: 20 },
    { name: 'FinanzasApp', website: 'finanzasapp.com', followers: 12000, active_ads: 5 }
  ];

  return companies.slice(0, limit).map((c, i) => ({
    id: `lead_${Date.now()}_${i}`,
    company_name: c.name,
    website: c.website,
    sector: sector,
    source: 'meta_ads',
    followers: c.followers,
    active_ads: c.active_ads,
    found_at: new Date().toISOString(),
    email: null, // Se llenará después
    research: null, // Se llenará después
    email_content: null // Se llenará después
  }));
}

function generateMockInstagramLeads(hashtag, sector, limit) {
  const accounts = [
    { username: 'startup_bcn', followers: 22000, engagement: 4.5 },
    { username: 'healthy_meals_es', followers: 35000, engagement: 6.2 },
    { username: 'tech_innovation', followers: 18000, engagement: 3.8 },
    { username: 'organic_lifestyle', followers: 28000, engagement: 5.1 }
  ];

  return accounts.slice(0, limit).map((a, i) => ({
    id: `ig_${Date.now()}_${i}`,
    company_name: a.username,
    website: `https://instagram.com/${a.username}`,
    sector: sector,
    source: 'instagram',
    followers: a.followers,
    engagement_rate: a.engagement,
    found_at: new Date().toISOString(),
    email: null,
    research: null,
    email_content: null
  }));
}

// Exportar leads database para otros módulos
router.getLeadsDatabase = () => leadsDatabase;
router.setLeadsDatabase = (leads) => { leadsDatabase = leads; };

module.exports = router;