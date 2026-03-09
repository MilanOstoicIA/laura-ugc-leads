const axios = require('axios');

const MOCK_RESULTS = [
  {
    company_name: 'Hawkers',
    website: 'https://www.hawkersco.com',
    domain: 'hawkersco.com',
    email: 'marketing@hawkersco.com',
    contact_name: 'Maria Lopez',
    contact_title: 'Marketing Director',
    company_size: '51-200',
    industry: 'Fashion & Accessories',
    location: 'Elche, Spain'
  },
  {
    company_name: 'Singularu',
    website: 'https://www.singularu.com',
    domain: 'singularu.com',
    email: 'hello@singularu.com',
    contact_name: 'Cristina Aristoy',
    contact_title: 'CEO & Founder',
    company_size: '11-50',
    industry: 'Jewelry & Accessories',
    location: 'Valencia, Spain'
  },
  {
    company_name: 'Pdpaola',
    website: 'https://www.pdpaola.com',
    domain: 'pdpaola.com',
    email: 'press@pdpaola.com',
    contact_name: 'Paola Sanchez',
    contact_title: 'Brand Manager',
    company_size: '51-200',
    industry: 'Jewelry',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Cocunat',
    website: 'https://www.cocunat.com',
    domain: 'cocunat.com',
    email: 'hello@cocunat.com',
    contact_name: 'Sara Werner',
    contact_title: 'CMO',
    company_size: '11-50',
    industry: 'Beauty & Cosmetics',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Hannun',
    website: 'https://www.hannun.com',
    domain: 'hannun.com',
    email: 'info@hannun.com',
    contact_name: 'Maurici Badia',
    contact_title: 'Co-Founder',
    company_size: '11-50',
    industry: 'Furniture & Home',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'We Are Knitters',
    website: 'https://www.weareknitters.com',
    domain: 'weareknitters.com',
    email: 'hello@weareknitters.com',
    contact_name: 'Pepita Marin',
    contact_title: 'Co-Founder',
    company_size: '11-50',
    industry: 'Crafts & DIY',
    location: 'Madrid, Spain'
  },
  {
    company_name: 'Mr Wonderful',
    website: 'https://www.mrwonderful.com',
    domain: 'mrwonderful.com',
    email: 'comunicacion@mrwonderful.com',
    contact_name: 'Angi Casal',
    contact_title: 'Marketing Manager',
    company_size: '51-200',
    industry: 'Gifts & Stationery',
    location: 'Barcelona, Spain'
  },
  {
    company_name: 'Laagam',
    website: 'https://www.laagam.com',
    domain: 'laagam.com',
    email: 'info@laagam.com',
    contact_name: 'Ines Arroyo',
    contact_title: 'Founder & CEO',
    company_size: '11-50',
    industry: 'Fashion',
    location: 'Barcelona, Spain'
  }
];

async function searchApollo({ keyword, industry, location = 'Spain', companySize, limit = 20 } = {}) {
  const apiKey = process.env.APOLLO_API_KEY;

  if (!apiKey || apiKey === 'your_apollo_key_here') {
    console.log('⚠️ Apollo: Modo TESTING - Sin API key, usando datos mock');
    return formatMockResults(keyword, limit);
  }

  try {
    const personTitles = [
      'Marketing Manager', 'Marketing Director', 'CMO',
      'Head of Marketing', 'Brand Manager', 'Content Manager',
      'Social Media Manager', 'Growth Manager', 'Founder', 'CEO', 'Co-Founder'
    ];

    const searchBody = {
      page: 1,
      per_page: Math.min(limit, 100),
      person_titles: personTitles,
      person_locations: [location],
      q_organization_keyword_tags: keyword ? [keyword] : undefined,
      organization_num_employees_ranges: companySize ? [companySize] : ['1,10', '11,50', '51,200'],
    };

    if (industry) {
      searchBody.organization_industry_tag_ids = [industry];
    }

    const response = await axios.post(
      'https://api.apollo.io/v1/mixed_people/search',
      searchBody,
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'x-api-key': apiKey
        },
        timeout: 15000
      }
    );

    const people = response.data.people || [];
    const seenDomains = new Set();
    const results = [];

    for (const person of people) {
      const org = person.organization || {};
      const domain = org.primary_domain;

      if (!domain || seenDomains.has(domain)) continue;
      seenDomains.add(domain);

      results.push({
        company_name: org.name || person.organization_name,
        website: org.website_url || `https://${domain}`,
        domain,
        email: person.email,
        email_confidence: person.email_status === 'verified' ? 95 : 70,
        email_source: 'apollo',
        contact_name: `${person.first_name || ''} ${person.last_name || ''}`.trim(),
        contact_title: person.title,
        company_size: org.estimated_num_employees
          ? categorizeSize(org.estimated_num_employees)
          : null,
        industry: org.industry,
        location: person.city
          ? `${person.city}, ${person.country}`
          : location,
        source: 'apollo',
        source_data: {
          apollo_person_id: person.id,
          apollo_org_id: org.id,
          linkedin_url: person.linkedin_url,
          org_linkedin: org.linkedin_url,
          technologies: org.technology_names?.slice(0, 10),
          funding: org.total_funding_printed,
          founded_year: org.founded_year
        },
        category: guessCategory(org.industry, org.short_description),
        tags: ['apollo'],
        description: org.short_description || null
      });
    }

    console.log(`✅ Apollo: ${results.length} empresas encontradas`);
    return results.slice(0, limit);

  } catch (error) {
    console.error('❌ Apollo error:', error.response?.data?.message || error.message);
    return [];
  }
}

function formatMockResults(keyword, limit) {
  let results = MOCK_RESULTS;
  if (keyword) {
    const q = keyword.toLowerCase();
    const filtered = results.filter(r =>
      r.industry.toLowerCase().includes(q) ||
      r.company_name.toLowerCase().includes(q)
    );
    if (filtered.length > 0) results = filtered;
  }

  return results.slice(0, limit).map(m => ({
    company_name: m.company_name,
    website: m.website,
    domain: m.domain,
    email: m.email,
    email_confidence: 80,
    email_source: 'apollo',
    contact_name: m.contact_name,
    contact_title: m.contact_title,
    company_size: m.company_size,
    industry: m.industry,
    location: m.location,
    source: 'apollo',
    source_data: { mock: true },
    category: guessCategory(m.industry, ''),
    tags: ['apollo', 'mock'],
    description: `${m.industry} - ${m.company_name}`
  }));
}

function categorizeSize(numEmployees) {
  if (numEmployees <= 10) return '1-10';
  if (numEmployees <= 50) return '11-50';
  if (numEmployees <= 200) return '51-200';
  if (numEmployees <= 1000) return '201-1000';
  return '1000+';
}

function guessCategory(industry, description) {
  const text = ((industry || '') + ' ' + (description || '')).toLowerCase();
  if (text.includes('fitness') || text.includes('gym') || text.includes('sport')) return 'fitness';
  if (text.includes('beauty') || text.includes('cosmetic') || text.includes('skincare')) return 'beauty';
  if (text.includes('food') || text.includes('beverage') || text.includes('restaurant')) return 'food_beverage';
  if (text.includes('fashion') || text.includes('apparel') || text.includes('clothing') || text.includes('jewelry')) return 'fashion';
  if (text.includes('tech') || text.includes('software') || text.includes('saas')) return 'tech';
  if (text.includes('furniture') || text.includes('home') || text.includes('decor')) return 'dtc_ecommerce';
  return 'other';
}

module.exports = { searchApollo };
