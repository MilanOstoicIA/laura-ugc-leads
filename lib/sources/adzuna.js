const axios = require('axios');

const DEFAULT_KEYWORDS = [
  'social media',
  'content creator',
  'community manager',
  'creador contenido',
  'redes sociales',
  'UGC'
];

// Mock data for testing without API key
const MOCK_RESULTS = [
  {
    company_name: 'Freshly Cosmetics',
    website: 'https://www.freshlycosmetics.com',
    location: 'Barcelona, Spain',
    job_title: 'UGC Content Creator',
    description: 'Buscamos creador/a de contenido UGC para nuestras campanas de skincare natural'
  },
  {
    company_name: 'Heura Foods',
    website: 'https://www.heurafoods.com',
    location: 'Barcelona, Spain',
    job_title: 'Social Media & Content Creator',
    description: 'Necesitamos creador de contenido para redes sociales de nuestra marca de plant-based food'
  },
  {
    company_name: 'Wallapop',
    website: 'https://www.wallapop.com',
    location: 'Barcelona, Spain',
    job_title: 'Content Creator - UGC',
    description: 'Creador de contenido UGC para campanas de branding y performance marketing'
  },
  {
    company_name: 'Minimalism Brand',
    website: 'https://www.minimalismbrand.com',
    location: 'Valencia, Spain',
    job_title: 'Social Media Manager',
    description: 'Gestion de redes sociales para marca de moda sostenible y minimalista'
  },
  {
    company_name: 'Gymshark ES',
    website: 'https://www.gymshark.com',
    location: 'Madrid, Spain',
    job_title: 'UGC Creator & Community Manager',
    description: 'Creacion de contenido autentico para redes sociales de marca de fitness'
  },
  {
    company_name: 'Pompeii Brand',
    website: 'https://www.pompeiibrand.com',
    location: 'Madrid, Spain',
    job_title: 'Content Creator',
    description: 'Creador de contenido para marca de calzado y lifestyle urbano'
  },
  {
    company_name: 'Blue Banana Brand',
    website: 'https://www.bluebananabrand.com',
    location: 'Madrid, Spain',
    job_title: 'Social Media Content Creator',
    description: 'Gestion de contenido y creacion de videos para marca de ropa adventure'
  },
  {
    company_name: 'Nude Project',
    website: 'https://www.nudeproject.com',
    location: 'Madrid, Spain',
    job_title: 'UGC & Influencer Manager',
    description: 'Coordinacion de creadores UGC y gestion de campanas de contenido para streetwear'
  }
];

async function searchAdzuna({ keywords, country = 'es', limit = 20 } = {}) {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;

  if (!appId || !appKey || appId === 'your_adzuna_app_id') {
    console.log('⚠️ Adzuna: Modo TESTING - Sin API key, usando datos mock');
    return formatMockResults(keywords, limit);
  }

  try {
    const searchKeywords = keywords || DEFAULT_KEYWORDS;
    const allResults = [];
    const seenCompanies = new Set();

    for (const keyword of searchKeywords) {
      if (allResults.length >= limit) break;

      try {
        console.log(`   🔎 Adzuna buscando: "${keyword}" en ${country}...`);

        const response = await axios.get(
          `https://api.adzuna.com/v1/api/jobs/${country}/search/1`,
          {
            params: {
              app_id: appId,
              app_key: appKey,
              what: keyword,
              results_per_page: Math.min(limit, 50)
            },
            timeout: 10000
          }
        );

        const jobs = response.data.results || [];
        console.log(`   📋 "${keyword}": ${jobs.length} ofertas, ${response.data.count || 0} total`);

        for (const job of jobs) {
          if (allResults.length >= limit) break;

          const companyName = job.company?.display_name;
          if (!companyName || seenCompanies.has(companyName.toLowerCase())) continue;

          // Filtrar empresas de reclutamiento/consultoria que no son clientes reales
          if (isRecruitmentCompany(companyName)) continue;

          // Filtrar ofertas que empiezan con "Solicitud de empleo para..." (extraer marca real)
          let finalCompanyName = companyName;
          const solicitudMatch = companyName.match(/en\s+(.+?)$/);
          if (companyName.startsWith('Solicitud de empleo') && solicitudMatch) {
            finalCompanyName = solicitudMatch[1].trim();
            if (seenCompanies.has(finalCompanyName.toLowerCase())) continue;
          }

          seenCompanies.add(companyName.toLowerCase());
          seenCompanies.add(finalCompanyName.toLowerCase());

          // Construir website a partir del nombre de la empresa
          const guessedDomain = guessDomainFromName(companyName);

          allResults.push({
            company_name: finalCompanyName,
            website: guessedDomain ? `https://www.${guessedDomain}` : null,
            location: formatLocation(job.location),
            source: 'adzuna',
            source_data: {
              job_title: job.title,
              job_description: (job.description || '').substring(0, 500),
              job_url: job.redirect_url,
              job_id: job.id,
              salary_min: job.salary_min,
              salary_max: job.salary_max,
              created: job.created,
              search_keyword: keyword
            },
            category: guessCategory(job.category?.label, job.title, job.description),
            tags: ['adzuna', `keyword:${keyword}`],
            description: `Busca: ${job.title}. ${(job.description || '').substring(0, 200)}`
          });
        }

        // Rate limit between keyword searches
        await sleep(500);
      } catch (err) {
        console.error(`   ❌ Adzuna error for "${keyword}":`, err.response?.status, err.message);
      }
    }

    console.log(`✅ Adzuna: ${allResults.length} empresas unicas encontradas`);
    return allResults;

  } catch (error) {
    console.error('❌ Adzuna error general:', error.message);
    return [];
  }
}

// Intenta adivinar el dominio a partir del nombre de la empresa
function guessDomainFromName(name) {
  if (!name) return null;

  // Limpiar nombre: quitar caracteres especiales, pipes, etc.
  const cleaned = name
    .split('|')[0]  // "COSMIC | Trend-Powered..." -> "COSMIC"
    .split('-')[0]   // A veces tienen sufijos
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '') // Solo letras, numeros, espacios
    .replace(/\s+/g, '')         // Quitar espacios
    .trim();

  if (cleaned.length < 2) return null;

  return `${cleaned}.com`;
}

// Formatear ubicacion desde la respuesta de Adzuna
function formatLocation(location) {
  if (!location) return null;
  const display = location.display_name;
  const areas = location.area || [];

  // Si display_name ya tiene info suficiente
  if (display) {
    // Anadir pais si no esta
    if (areas[0] && !display.includes(areas[0])) {
      return `${display}, ${areas[0]}`;
    }
    return display;
  }
  return areas.join(', ') || null;
}

function formatMockResults(keywords, limit) {
  return MOCK_RESULTS.slice(0, limit).map(m => ({
    company_name: m.company_name,
    website: m.website,
    location: m.location,
    source: 'adzuna',
    source_data: {
      job_title: m.job_title,
      job_description: m.description,
      job_url: null,
      search_keyword: (keywords || DEFAULT_KEYWORDS)[0],
      mock: true
    },
    category: guessCategory(null, m.job_title, m.description),
    tags: ['adzuna', 'mock'],
    description: `Busca: ${m.job_title}. ${m.description}`
  }));
}

function guessCategory(categoryLabel, title, description) {
  const text = ((categoryLabel || '') + ' ' + (title || '') + ' ' + (description || '')).toLowerCase();
  if (text.includes('fitness') || text.includes('gym') || text.includes('deporte')) return 'fitness';
  if (text.includes('beauty') || text.includes('cosmetic') || text.includes('skincare') || text.includes('belleza')) return 'beauty';
  if (text.includes('food') || text.includes('comida') || text.includes('alimenta') || text.includes('restaurant')) return 'food_beverage';
  if (text.includes('fashion') || text.includes('moda') || text.includes('ropa') || text.includes('calzado') || text.includes('streetwear')) return 'fashion';
  if (text.includes('tech') || text.includes('app') || text.includes('software') || text.includes('saas')) return 'tech';
  if (text.includes('ecommerce') || text.includes('tienda') || text.includes('shop')) return 'dtc_ecommerce';
  if (text.includes('cine') || text.includes('video') || text.includes('tiktok') || text.includes('content')) return 'other';
  return 'other';
}

// Filtrar empresas de reclutamiento/headhunting (no son clientes potenciales)
function isRecruitmentCompany(name) {
  const lower = name.toLowerCase();
  const recruitKeywords = [
    'recruit', 'hiring', 'staffing', 'talent', 'headhunt',
    'jobhire', 'forhyre', 'empleo para', 'job search',
    'recruitment', 'reclutamiento', 'seleccion de personal',
    'c&m travel recruitment', 'recruitgibraltar'
  ];
  return recruitKeywords.some(kw => lower.includes(kw));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchAdzuna };
