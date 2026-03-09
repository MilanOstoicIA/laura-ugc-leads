const axios = require('axios');

const MOCK_RESULTS = [
  {
    company_name: 'Natura Bissé',
    website: 'https://www.naturabisse.com',
    page_id: '111111',
    followers: 85000,
    active_ads: 15,
    category: 'beauty',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Holaluz',
    website: 'https://www.holaluz.com',
    page_id: '222222',
    followers: 42000,
    active_ads: 22,
    category: 'tech',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Glovo',
    website: 'https://www.glovoapp.com',
    page_id: '333333',
    followers: 320000,
    active_ads: 45,
    category: 'app',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Fever',
    website: 'https://www.feverup.com',
    page_id: '444444',
    followers: 150000,
    active_ads: 30,
    category: 'app',
    location: 'Madrid, Spain'
  },
  {
    company_name: 'Muroexe',
    website: 'https://www.muroexe.com',
    page_id: '555555',
    followers: 28000,
    active_ads: 8,
    category: 'fashion',
    location: 'Madrid, Spain'
  },
  {
    company_name: 'Komvida',
    website: 'https://www.komvida.com',
    page_id: '666666',
    followers: 35000,
    active_ads: 12,
    category: 'food_beverage',
    location: 'Extremadura, Spain'
  },
  {
    company_name: 'Tropicfeel',
    website: 'https://www.tropicfeel.com',
    page_id: '777777',
    followers: 95000,
    active_ads: 18,
    category: 'fashion',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Miravia',
    website: 'https://www.miravia.es',
    page_id: '888888',
    followers: 200000,
    active_ads: 55,
    category: 'dtc_ecommerce',
    location: 'Madrid, Spain'
  }
];

async function searchMetaAds({ keyword, country = 'ES', category, limit = 20 } = {}) {
  const accessToken = process.env.META_ACCESS_TOKEN;

  if (!accessToken || accessToken === 'your_token_here') {
    console.log('⚠️ Meta Ads: Modo TESTING - Sin token, usando datos mock');
    return formatMockResults(keyword, limit);
  }

  try {
    // Search Meta Ad Library API
    const response = await axios.get(
      'https://graph.facebook.com/v19.0/ads_archive',
      {
        params: {
          access_token: accessToken,
          search_terms: keyword || 'tienda online',
          ad_reached_countries: JSON.stringify([country]),
          ad_type: 'ALL',
          ad_active_status: 'ACTIVE',
          fields: 'page_id,page_name,ad_snapshot_url,ad_delivery_start_time',
          limit: Math.min(limit * 3, 100) // Fetch more since we'll deduplicate
        },
        timeout: 15000
      }
    );

    const ads = response.data.data || [];
    const seenPages = new Map();

    // Deduplicate by page and count ads per page
    for (const ad of ads) {
      const pageId = ad.page_id;
      if (seenPages.has(pageId)) {
        seenPages.get(pageId).ad_count++;
      } else {
        seenPages.set(pageId, {
          page_id: pageId,
          page_name: ad.page_name,
          ad_count: 1,
          first_ad_date: ad.ad_delivery_start_time
        });
      }
    }

    // Fetch page details for each unique page
    const results = [];
    for (const [pageId, pageData] of seenPages) {
      if (results.length >= limit) break;

      try {
        const pageInfo = await axios.get(
          `https://graph.facebook.com/v19.0/${pageId}`,
          {
            params: {
              access_token: accessToken,
              fields: 'name,website,about,fan_count,category,location'
            },
            timeout: 5000
          }
        );

        const page = pageInfo.data;

        results.push({
          company_name: page.name || pageData.page_name,
          website: page.website || null,
          location: page.location?.city
            ? `${page.location.city}, ${page.location.country}`
            : null,
          source: 'meta_ads',
          source_data: {
            page_id: pageId,
            fan_count: page.fan_count,
            page_category: page.category,
            active_ads: pageData.ad_count,
            first_ad_date: pageData.first_ad_date,
            about: (page.about || '').substring(0, 300)
          },
          social: {
            facebook_followers: page.fan_count || null,
            active_ads_count: pageData.ad_count
          },
          category: mapMetaCategory(page.category),
          tags: ['meta_ads', `ads:${pageData.ad_count}`],
          description: page.about || `Marca con ${pageData.ad_count} anuncios activos en Meta`
        });

        await sleep(300); // Rate limit for page detail requests
      } catch (err) {
        // If we can't get page details, still add with basic info
        results.push({
          company_name: pageData.page_name,
          website: null,
          source: 'meta_ads',
          source_data: {
            page_id: pageId,
            active_ads: pageData.ad_count
          },
          social: { active_ads_count: pageData.ad_count },
          category: 'other',
          tags: ['meta_ads'],
          description: `Marca con ${pageData.ad_count} anuncios activos en Meta`
        });
      }
    }

    console.log(`✅ Meta Ads: ${results.length} marcas encontradas`);
    return results;

  } catch (error) {
    console.error('❌ Meta Ads error:', error.response?.data?.error?.message || error.message);
    return [];
  }
}

function formatMockResults(keyword, limit) {
  let results = MOCK_RESULTS;
  if (keyword) {
    const q = keyword.toLowerCase();
    const filtered = results.filter(r =>
      r.company_name.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
    );
    if (filtered.length > 0) results = filtered;
  }

  return results.slice(0, limit).map(m => ({
    company_name: m.company_name,
    website: m.website,
    location: m.location,
    source: 'meta_ads',
    source_data: {
      page_id: m.page_id,
      fan_count: m.followers,
      active_ads: m.active_ads,
      mock: true
    },
    social: {
      facebook_followers: m.followers,
      active_ads_count: m.active_ads
    },
    category: m.category,
    tags: ['meta_ads', 'mock'],
    description: `Marca con ${m.active_ads} anuncios activos en Meta`
  }));
}

function mapMetaCategory(fbCategory) {
  if (!fbCategory) return 'other';
  const cat = fbCategory.toLowerCase();
  if (cat.includes('beauty') || cat.includes('cosmetic')) return 'beauty';
  if (cat.includes('clothing') || cat.includes('fashion') || cat.includes('apparel')) return 'fashion';
  if (cat.includes('food') || cat.includes('restaurant') || cat.includes('beverage')) return 'food_beverage';
  if (cat.includes('fitness') || cat.includes('gym') || cat.includes('sport')) return 'fitness';
  if (cat.includes('tech') || cat.includes('app') || cat.includes('software')) return 'tech';
  if (cat.includes('shopping') || cat.includes('retail') || cat.includes('ecommerce')) return 'dtc_ecommerce';
  return 'other';
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchMetaAds };
