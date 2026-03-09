const axios = require('axios');

const MOCK_RESULTS = [
  {
    username: 'oneskin.co',
    full_name: 'OneSkin',
    website: 'https://www.oneskin.co',
    followers: 95000,
    engagement: 4.2,
    bio: 'Science-backed skincare. Healthier skin at every age.',
    category: 'beauty'
  },
  {
    username: 'byCalanworthy',
    full_name: 'Calanworthy',
    website: 'https://www.calanworthy.com',
    followers: 18000,
    engagement: 5.8,
    bio: 'Moda sostenible hecha en Espana. Slow fashion.',
    category: 'fashion'
  },
  {
    username: 'babaloo.snacks',
    full_name: 'Babaloo Snacks',
    website: 'https://www.babaloosnacks.com',
    followers: 12000,
    engagement: 6.1,
    bio: 'Snacks saludables y naturales. Sin azucar anadido.',
    category: 'food_beverage'
  },
  {
    username: 'northweek',
    full_name: 'Northweek',
    website: 'https://www.northweek.com',
    followers: 210000,
    engagement: 2.8,
    bio: 'Gafas de sol y accesorios. Born in Barcelona.',
    category: 'fashion'
  },
  {
    username: 'myprotein_es',
    full_name: 'Myprotein Espana',
    website: 'https://www.myprotein.es',
    followers: 145000,
    engagement: 3.5,
    bio: 'Nutricion deportiva y suplementos. Fuel your ambition.',
    category: 'fitness'
  },
  {
    username: 'krashkosmetics',
    full_name: 'Krash Kosmetics',
    website: 'https://www.krashkosmetics.com',
    followers: 55000,
    engagement: 4.8,
    bio: 'Cosmetica vegana y cruelty-free. Colores que inspiran.',
    category: 'beauty'
  },
  {
    username: 'flaxenergy',
    full_name: 'Flax & Kale',
    website: 'https://www.flaxandkale.com',
    followers: 78000,
    engagement: 3.2,
    bio: 'Flexitarian food & lifestyle. Healthy never tasted so good.',
    category: 'food_beverage'
  },
  {
    username: 'croquetasyverduras',
    full_name: 'La Croqueteria',
    website: 'https://www.lacroqueteria.es',
    followers: 25000,
    engagement: 7.1,
    bio: 'Las mejores croquetas artesanales de Madrid. Envio a toda Espana.',
    category: 'food_beverage'
  }
];

const DEFAULT_HASHTAGS = [
  'marcaespanola',
  'tiendaonline',
  'emprendedoresespana',
  'productoespanol',
  'hechoenespana',
  'dtcbrand'
];

async function searchInstagram({ hashtag, minFollowers = 5000, maxFollowers = 500000, limit = 20 } = {}) {
  const rapidApiKey = process.env.RAPIDAPI_KEY;

  if (!rapidApiKey || rapidApiKey === 'your_rapidapi_key_here') {
    console.log('⚠️ Instagram: Modo TESTING - Sin RapidAPI key, usando datos mock');
    return formatMockResults(hashtag, minFollowers, maxFollowers, limit);
  }

  try {
    const searchHashtag = hashtag || DEFAULT_HASHTAGS[0];
    const allResults = [];
    const seenUsernames = new Set();

    // Search hashtag for posts, then get user profiles
    const response = await axios.get(
      'https://instagram-scraper-api2.p.rapidapi.com/v1/hashtag',
      {
        params: {
          hashtag: searchHashtag
        },
        headers: {
          'X-RapidAPI-Key': rapidApiKey,
          'X-RapidAPI-Host': 'instagram-scraper-api2.p.rapidapi.com'
        },
        timeout: 15000
      }
    );

    const posts = response.data?.data?.items || response.data?.items || [];

    for (const post of posts) {
      const user = post.user || post.owner || {};
      const username = user.username;

      if (!username || seenUsernames.has(username)) continue;
      seenUsernames.add(username);

      // Try to get more user details
      let userDetails = {};
      try {
        const profileRes = await axios.get(
          'https://instagram-scraper-api2.p.rapidapi.com/v1/info',
          {
            params: { username_or_id_or_url: username },
            headers: {
              'X-RapidAPI-Key': rapidApiKey,
              'X-RapidAPI-Host': 'instagram-scraper-api2.p.rapidapi.com'
            },
            timeout: 10000
          }
        );
        userDetails = profileRes.data?.data || {};
        await sleep(500);
      } catch {
        // Continue with basic info if profile fetch fails
      }

      const followerCount = userDetails.follower_count || user.follower_count || 0;

      // Filter by follower range
      if (followerCount < minFollowers || followerCount > maxFollowers) continue;

      const externalUrl = userDetails.external_url || user.external_url || null;

      allResults.push({
        company_name: userDetails.full_name || user.full_name || username,
        website: externalUrl,
        location: userDetails.city_name || null,
        source: 'instagram',
        source_data: {
          username,
          bio: (userDetails.biography || '').substring(0, 300),
          follower_count: followerCount,
          following_count: userDetails.following_count,
          media_count: userDetails.media_count,
          is_business: userDetails.is_business_account || false,
          is_verified: userDetails.is_verified || false,
          hashtag_searched: searchHashtag,
          profile_url: `https://instagram.com/${username}`
        },
        social: {
          instagram_followers: followerCount,
          engagement: null // Would need post analysis to calculate
        },
        category: guessCategoryFromBio(userDetails.biography || userDetails.bio_links?.[0]?.title || ''),
        tags: ['instagram', `hashtag:${searchHashtag}`],
        description: (userDetails.biography || '').substring(0, 200)
      });

      if (allResults.length >= limit) break;
    }

    console.log(`✅ Instagram: ${allResults.length} cuentas encontradas`);
    return allResults;

  } catch (error) {
    console.error('❌ Instagram error:', error.response?.data?.message || error.message);
    return [];
  }
}

function formatMockResults(hashtag, minFollowers, maxFollowers, limit) {
  return MOCK_RESULTS
    .filter(m => m.followers >= minFollowers && m.followers <= maxFollowers)
    .slice(0, limit)
    .map(m => ({
      company_name: m.full_name,
      website: m.website,
      source: 'instagram',
      source_data: {
        username: m.username,
        bio: m.bio,
        follower_count: m.followers,
        hashtag_searched: hashtag || DEFAULT_HASHTAGS[0],
        profile_url: `https://instagram.com/${m.username}`,
        mock: true
      },
      social: {
        instagram_followers: m.followers,
        engagement: m.engagement
      },
      category: m.category,
      tags: ['instagram', 'mock'],
      description: m.bio
    }));
}

function guessCategoryFromBio(bio) {
  const text = bio.toLowerCase();
  if (text.includes('skincare') || text.includes('beauty') || text.includes('cosmetic') || text.includes('belleza')) return 'beauty';
  if (text.includes('fashion') || text.includes('moda') || text.includes('ropa') || text.includes('clothing')) return 'fashion';
  if (text.includes('food') || text.includes('comida') || text.includes('snack') || text.includes('restaurant')) return 'food_beverage';
  if (text.includes('fitness') || text.includes('gym') || text.includes('sport') || text.includes('protein')) return 'fitness';
  if (text.includes('tech') || text.includes('app') || text.includes('digital')) return 'tech';
  if (text.includes('shop') || text.includes('tienda') || text.includes('store')) return 'dtc_ecommerce';
  return 'other';
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchInstagram };
