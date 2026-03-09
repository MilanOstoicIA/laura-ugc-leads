const axios = require('axios');

const MOCK_RESULTS = [
  {
    company_name: 'Farmacia Online Barata',
    website: 'https://www.farmaciaonlinebarata.es',
    domain: 'farmaciaonlinebarata.es',
    niche: 'beauty',
    technologies: ['Shopify', 'Google Analytics', 'Klaviyo'],
    location: 'Spain'
  },
  {
    company_name: 'Charuca',
    website: 'https://www.charuca.com',
    domain: 'charuca.com',
    niche: 'dtc_ecommerce',
    technologies: ['Shopify', 'Mailchimp', 'Facebook Pixel'],
    location: 'Spain'
  },
  {
    company_name: 'Flamingueo',
    website: 'https://www.flamingueo.com',
    domain: 'flamingueo.com',
    niche: 'dtc_ecommerce',
    technologies: ['Shopify', 'Google Ads', 'Instagram Shopping'],
    location: 'Madrid, Spain'
  },
  {
    company_name: 'The Colvin Co',
    website: 'https://www.thecolvinco.com',
    domain: 'thecolvinco.com',
    niche: 'dtc_ecommerce',
    technologies: ['Shopify', 'Segment', 'Braze'],
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Brava Fabrics',
    website: 'https://www.bravafabrics.com',
    domain: 'bravafabrics.com',
    niche: 'fashion',
    technologies: ['Shopify', 'Klaviyo', 'Yotpo'],
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Sanus Vitae',
    website: 'https://www.sanusvitae.es',
    domain: 'sanusvitae.es',
    niche: 'food_beverage',
    technologies: ['Shopify', 'Google Analytics'],
    location: 'Spain'
  },
  {
    company_name: 'Alohas',
    website: 'https://www.alohas.io',
    domain: 'alohas.io',
    niche: 'fashion',
    technologies: ['Shopify', 'Attentive', 'Gorgias'],
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Casa Batlló Shop',
    website: 'https://shop.casabatllo.es',
    domain: 'shop.casabatllo.es',
    niche: 'dtc_ecommerce',
    technologies: ['Shopify', 'Google Analytics'],
    location: 'Barcelona, Spain'
  }
];

async function searchShopifyStores({ niche, country = 'Spain', limit = 20 } = {}) {
  const apiKey = process.env.BUILTWITH_API_KEY;

  if (!apiKey || apiKey === 'your_builtwith_key_here') {
    console.log('⚠️ Shopify/BuiltWith: Modo TESTING - Sin API key, usando datos mock');
    return formatMockResults(niche, limit);
  }

  try {
    // BuiltWith Free API - Search for Shopify stores
    const response = await axios.get(
      'https://api.builtwith.com/free1/api.json',
      {
        params: {
          KEY: apiKey,
          LOOKUP: 'shopify.com', // Technology to search for
          // Note: Free tier is limited. For full search, use paid "Lists" API
        },
        timeout: 15000
      }
    );

    // BuiltWith paid API alternative: domain lists by technology
    // GET https://api.builtwith.com/lists9/api.json?KEY={key}&TECH=Shopify&COUNTRY=ES

    const results = [];
    const sites = response.data?.Results || response.data?.Paths || [];

    for (const site of sites) {
      const domain = site.Domain || site.domain;
      if (!domain) continue;

      results.push({
        company_name: formatDomainAsName(domain),
        website: `https://${domain}`,
        domain,
        location: country,
        source: 'shopify',
        source_data: {
          technologies: site.Technologies || ['Shopify'],
          first_detected: site.FirstDetected || null,
          last_detected: site.LastDetected || null,
          spend: site.Spend || null // Estimated monthly tech spend
        },
        category: niche || 'dtc_ecommerce',
        tags: ['shopify', 'ecommerce'],
        description: `Tienda Shopify - ${domain}`
      });

      if (results.length >= limit) break;
    }

    console.log(`✅ Shopify: ${results.length} tiendas encontradas`);
    return results;

  } catch (error) {
    console.error('❌ Shopify/BuiltWith error:', error.response?.data?.message || error.message);
    return [];
  }
}

function formatMockResults(niche, limit) {
  let results = MOCK_RESULTS;
  if (niche) {
    const filtered = results.filter(r => r.niche === niche);
    if (filtered.length > 0) results = filtered;
  }

  return results.slice(0, limit).map(m => ({
    company_name: m.company_name,
    website: m.website,
    domain: m.domain,
    location: m.location,
    source: 'shopify',
    source_data: {
      technologies: m.technologies,
      mock: true
    },
    category: m.niche,
    tags: ['shopify', 'ecommerce', 'mock'],
    description: `Tienda Shopify - ${m.company_name}`
  }));
}

function formatDomainAsName(domain) {
  // Convert "example-brand.com" -> "Example Brand"
  return domain
    .replace(/\.(com|es|io|co|net|org)$/i, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

module.exports = { searchShopifyStores };
