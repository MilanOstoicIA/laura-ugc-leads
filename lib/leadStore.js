const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CATALOG_FILE = path.join(DATA_DIR, 'leads-catalog.json');

// Ensure data directory exists
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// Load all leads from disk
function loadLeads() {
  ensureDataDir();
  if (!fs.existsSync(CATALOG_FILE)) return [];
  try {
    const raw = fs.readFileSync(CATALOG_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

// Save all leads to disk (atomic write)
function saveLeads(leads) {
  ensureDataDir();
  const tmp = CATALOG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(leads, null, 2), 'utf-8');
  fs.renameSync(tmp, CATALOG_FILE);
}

// Create a normalized lead object
function createLead(data) {
  return {
    id: data.id || uuidv4(),
    company_name: data.company_name || '',
    website: data.website || '',
    domain: data.domain || extractDomain(data.website),
    source: data.source || 'manual',
    source_data: data.source_data || {},
    found_at: data.found_at || new Date().toISOString(),
    email: data.email || null,
    email_confidence: data.email_confidence || null,
    email_source: data.email_source || null,
    contact_name: data.contact_name || null,
    contact_title: data.contact_title || null,
    sector: data.sector || null,
    industry: data.industry || null,
    company_size: data.company_size || null,
    location: data.location || null,
    description: data.description || null,
    social: data.social || {
      instagram_followers: null,
      engagement: null,
      facebook_followers: null,
      active_ads_count: null
    },
    score: data.score || null,
    status: data.status || 'new',
    category: data.category || 'other',
    tags: data.tags || [],
    notes: data.notes || '',
    research: data.research || null,
    email_content: data.email_content || null,
    contacted_at: data.contacted_at || null,
    last_updated: new Date().toISOString()
  };
}

// Add leads with deduplication by domain
function addLeads(newLeads) {
  const existing = loadLeads();
  const domainMap = new Map();

  // Index existing by domain
  for (const lead of existing) {
    if (lead.domain) domainMap.set(lead.domain, lead);
  }

  let added = 0;
  let merged = 0;

  for (const raw of newLeads) {
    const lead = createLead(raw);
    const existingLead = domainMap.get(lead.domain);

    if (existingLead) {
      // Merge: keep higher-confidence email, combine tags, update source_data
      if (lead.email && (!existingLead.email || (lead.email_confidence || 0) > (existingLead.email_confidence || 0))) {
        existingLead.email = lead.email;
        existingLead.email_confidence = lead.email_confidence;
        existingLead.email_source = lead.email_source;
      }
      if (lead.contact_name && !existingLead.contact_name) {
        existingLead.contact_name = lead.contact_name;
        existingLead.contact_title = lead.contact_title;
      }
      // Merge tags
      const tagSet = new Set([...(existingLead.tags || []), ...(lead.tags || [])]);
      existingLead.tags = [...tagSet];
      // Track multiple sources
      if (lead.source !== existingLead.source) {
        existingLead.tags = [...new Set([...existingLead.tags, `source:${lead.source}`])];
      }
      existingLead.last_updated = new Date().toISOString();
      merged++;
    } else {
      domainMap.set(lead.domain, lead);
      added++;
    }
  }

  const allLeads = [...domainMap.values()];
  saveLeads(allLeads);
  return { added, merged, total: allLeads.length };
}

// Get a single lead by ID
function getLead(id) {
  const leads = loadLeads();
  return leads.find(l => l.id === id) || null;
}

// Update a lead partially
function updateLead(id, updates) {
  const leads = loadLeads();
  const index = leads.findIndex(l => l.id === id);
  if (index === -1) return null;

  // If status changes to "contacted", set contacted_at
  if (updates.status === 'contacted' && leads[index].status !== 'contacted') {
    updates.contacted_at = new Date().toISOString();
  }

  leads[index] = { ...leads[index], ...updates, last_updated: new Date().toISOString() };
  saveLeads(leads);
  return leads[index];
}

// Delete a lead
function deleteLead(id) {
  const leads = loadLeads();
  const filtered = leads.filter(l => l.id !== id);
  if (filtered.length === leads.length) return false;
  saveLeads(filtered);
  return true;
}

// Search leads with filters
function searchLeads({ status, source, category, min_score, tags, query, sort = 'score', limit = 50, page = 1 } = {}) {
  let leads = loadLeads();

  if (status) leads = leads.filter(l => l.status === status);
  if (source) leads = leads.filter(l => l.source === source || (l.tags || []).includes(`source:${source}`));
  if (category) leads = leads.filter(l => l.category === category);
  if (min_score) leads = leads.filter(l => l.score && l.score.total >= min_score);
  if (tags) {
    const tagList = Array.isArray(tags) ? tags : [tags];
    leads = leads.filter(l => tagList.some(t => (l.tags || []).includes(t)));
  }
  if (query) {
    const q = query.toLowerCase();
    leads = leads.filter(l =>
      (l.company_name || '').toLowerCase().includes(q) ||
      (l.domain || '').toLowerCase().includes(q) ||
      (l.description || '').toLowerCase().includes(q)
    );
  }

  // Sort
  if (sort === 'score') {
    leads.sort((a, b) => ((b.score?.total || 0) - (a.score?.total || 0)));
  } else if (sort === 'date') {
    leads.sort((a, b) => new Date(b.found_at) - new Date(a.found_at));
  } else if (sort === 'name') {
    leads.sort((a, b) => (a.company_name || '').localeCompare(b.company_name || ''));
  }

  const total = leads.length;
  const pages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;
  const paginated = leads.slice(offset, offset + limit);

  return { total, page, pages, leads: paginated };
}

// Get stats
function getStats() {
  const leads = loadLeads();

  const byStatus = {};
  const bySource = {};
  const byCategory = {};
  let scoreSum = 0;
  let scoreCount = 0;

  for (const l of leads) {
    byStatus[l.status] = (byStatus[l.status] || 0) + 1;
    bySource[l.source] = (bySource[l.source] || 0) + 1;
    byCategory[l.category] = (byCategory[l.category] || 0) + 1;
    if (l.score?.total) {
      scoreSum += l.score.total;
      scoreCount++;
    }
  }

  return {
    total: leads.length,
    by_status: byStatus,
    by_source: bySource,
    by_category: byCategory,
    avg_score: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null,
    with_email: leads.filter(l => l.email).length,
    with_score: scoreCount
  };
}

// Bulk update
function bulkUpdate(ids, updates) {
  const leads = loadLeads();
  let updated = 0;

  for (const lead of leads) {
    if (ids.includes(lead.id)) {
      Object.assign(lead, updates, { last_updated: new Date().toISOString() });
      if (updates.status === 'contacted' && !lead.contacted_at) {
        lead.contacted_at = new Date().toISOString();
      }
      updated++;
    }
  }

  saveLeads(leads);
  return updated;
}

// Extract domain from URL
function extractDomain(url) {
  if (!url) return null;
  let domain = url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  return domain || null;
}

module.exports = {
  loadLeads,
  saveLeads,
  createLead,
  addLeads,
  getLead,
  updateLead,
  deleteLead,
  searchLeads,
  getStats,
  bulkUpdate,
  extractDomain
};
