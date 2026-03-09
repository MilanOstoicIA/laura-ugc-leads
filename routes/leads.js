const express = require('express');
const router = express.Router();
const axios = require('axios');

const leadStore = require('../lib/leadStore');
const { scoreLead, scoreLeads } = require('../lib/leadScorer');
const { searchAdzuna } = require('../lib/sources/adzuna');
const { searchApollo } = require('../lib/sources/apollo');
const { searchMetaAds } = require('../lib/sources/metaAds');
const { searchInstagram } = require('../lib/sources/instagram');
const { searchShopifyStores } = require('../lib/sources/shopify');

// ========================================
// BUSQUEDA UNIFICADA (TODAS LAS FUENTES)
// ========================================
router.post('/search', async (req, res) => {
  try {
    const {
      keyword = '',
      country = 'ES',
      sources: requestedSources,
      limit = 20,
      auto_score = true
    } = req.body;

    console.log(`\n🔍 Busqueda unificada: "${keyword}" en ${country}`);

    // Determine which sources are available
    const available = getAvailableSources();
    const sourcesToUse = requestedSources
      ? requestedSources.filter(s => available.includes(s))
      : available;

    if (sourcesToUse.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No hay fuentes disponibles. Configura al menos una API key en .env',
        available_sources: available,
        all_sources: ['apollo', 'adzuna', 'meta_ads', 'instagram', 'shopify']
      });
    }

    console.log(`   Fuentes: ${sourcesToUse.join(', ')}`);

    // Query all sources in parallel
    const perSource = Math.ceil(limit / sourcesToUse.length);
    const sourcePromises = sourcesToUse.map(source =>
      searchSource(source, { keyword, country, limit: perSource })
        .then(results => ({ source, results, status: 'ok' }))
        .catch(error => ({ source, results: [], status: 'error', error: error.message }))
    );

    const sourceResults = await Promise.all(sourcePromises);

    // Collect all leads
    let allLeads = [];
    const bySource = {};

    for (const result of sourceResults) {
      bySource[result.source] = {
        count: result.results.length,
        status: result.status,
        error: result.error || null
      };
      allLeads.push(...result.results);
    }

    // Save to store (deduplicates automatically)
    const saveResult = leadStore.addLeads(allLeads);

    // Auto-score if requested
    if (auto_score && allLeads.length > 0) {
      console.log(`   📊 Puntuando ${allLeads.length} leads...`);
      const leads = leadStore.loadLeads();
      const newLeads = leads.filter(l => !l.score);

      for (const lead of newLeads.slice(0, limit)) {
        const score = await scoreLead(lead);
        leadStore.updateLead(lead.id, { score, status: 'scored' });
      }
    }

    // Return updated leads sorted by score
    const finalLeads = leadStore.searchLeads({ sort: 'score', limit });

    res.json({
      success: true,
      message: `${saveResult.added} nuevos leads, ${saveResult.merged} actualizados`,
      total_in_catalog: saveResult.total,
      by_source: bySource,
      leads: finalLeads.leads
    });

  } catch (error) {
    console.error('❌ Error en busqueda unificada:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// BUSQUEDA POR FUENTE INDIVIDUAL
// ========================================

// Adzuna - Empresas que buscan UGC/Social Media
router.post('/search/adzuna', async (req, res) => {
  try {
    const { keywords, country = 'es', limit = 20 } = req.body;
    console.log(`\n🔍 Adzuna: Buscando empresas que contratan UGC/Social Media`);

    const results = await searchAdzuna({ keywords, country, limit });
    const saveResult = leadStore.addLeads(results);

    res.json({
      success: true,
      source: 'adzuna',
      found: results.length,
      ...saveResult,
      leads: results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Apollo - Base de datos B2B
router.post('/search/apollo', async (req, res) => {
  try {
    const { keyword, industry, location = 'Spain', companySize, limit = 20 } = req.body;
    console.log(`\n🔍 Apollo: Buscando empresas B2B "${keyword || 'general'}"`);

    const results = await searchApollo({ keyword, industry, location, companySize, limit });
    const saveResult = leadStore.addLeads(results);

    res.json({
      success: true,
      source: 'apollo',
      found: results.length,
      ...saveResult,
      leads: results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Meta Ads - Marcas con anuncios activos
router.post('/search/meta-ads', async (req, res) => {
  try {
    const { keyword, country = 'ES', category, limit = 20 } = req.body;
    console.log(`\n🔍 Meta Ads: Buscando marcas con anuncios activos "${keyword || 'general'}"`);

    const results = await searchMetaAds({ keyword, country, category, limit });
    const saveResult = leadStore.addLeads(results);

    res.json({
      success: true,
      source: 'meta_ads',
      found: results.length,
      ...saveResult,
      leads: results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Instagram - Cuentas de marca
router.post('/search/instagram', async (req, res) => {
  try {
    const { hashtag, minFollowers = 5000, maxFollowers = 500000, limit = 20 } = req.body;
    console.log(`\n🔍 Instagram: Buscando marcas #${hashtag || 'marcaespanola'}`);

    const results = await searchInstagram({ hashtag, minFollowers, maxFollowers, limit });
    const saveResult = leadStore.addLeads(results);

    res.json({
      success: true,
      source: 'instagram',
      found: results.length,
      ...saveResult,
      leads: results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Shopify - Tiendas ecommerce
router.post('/search/shopify', async (req, res) => {
  try {
    const { niche, country = 'Spain', limit = 20 } = req.body;
    console.log(`\n🔍 Shopify: Buscando tiendas "${niche || 'todas'}"`);

    const results = await searchShopifyStores({ niche, country, limit });
    const saveResult = leadStore.addLeads(results);

    res.json({
      success: true,
      source: 'shopify',
      found: results.length,
      ...saveResult,
      leads: results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// SCORING
// ========================================

// Score multiple leads
router.post('/score', async (req, res) => {
  try {
    const { lead_ids, all = false } = req.body;
    let leads;

    if (all) {
      const allLeads = leadStore.loadLeads();
      leads = allLeads.filter(l => !l.score);
    } else if (lead_ids && lead_ids.length > 0) {
      leads = lead_ids.map(id => leadStore.getLead(id)).filter(Boolean);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Proporciona lead_ids o { all: true }'
      });
    }

    console.log(`\n📊 Puntuando ${leads.length} leads...`);

    const results = await scoreLeads(leads);

    // Update each lead with its score
    for (const { id, score } of results) {
      leadStore.updateLead(id, { score, status: 'scored' });
    }

    res.json({
      success: true,
      scored: results.length,
      results: results.map(r => ({
        id: r.id,
        score: r.score.total,
        reasoning: r.score.reasoning
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Score a single lead
router.post('/score/:id', async (req, res) => {
  try {
    const lead = leadStore.getLead(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead no encontrado' });
    }

    const score = await scoreLead(lead);
    const updated = leadStore.updateLead(lead.id, { score, status: 'scored' });

    res.json({ success: true, lead: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// CATALOGO - CRUD
// ========================================

// List leads with filters
router.get('/catalog', (req, res) => {
  try {
    const {
      status, source, category, min_score,
      tags, query, sort = 'score',
      limit = 50, page = 1
    } = req.query;

    const result = leadStore.searchLeads({
      status,
      source,
      category,
      min_score: min_score ? parseInt(min_score) : undefined,
      tags,
      query,
      sort,
      limit: parseInt(limit),
      page: parseInt(page)
    });

    res.json({ success: true, ...result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get stats
router.get('/catalog/stats', (req, res) => {
  try {
    const stats = leadStore.getStats();
    res.json({ success: true, ...stats });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single lead
router.get('/catalog/:id', (req, res) => {
  try {
    const lead = leadStore.getLead(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead no encontrado' });
    }
    res.json({ success: true, lead });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update lead
router.patch('/catalog/:id', (req, res) => {
  try {
    const { status, category, tags, notes } = req.body;
    const updates = {};
    if (status !== undefined) updates.status = status;
    if (category !== undefined) updates.category = category;
    if (tags !== undefined) updates.tags = tags;
    if (notes !== undefined) updates.notes = notes;

    const updated = leadStore.updateLead(req.params.id, updates);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Lead no encontrado' });
    }

    res.json({ success: true, lead: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete lead
router.delete('/catalog/:id', (req, res) => {
  try {
    const deleted = leadStore.deleteLead(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Lead no encontrado' });
    }
    res.json({ success: true, message: 'Lead eliminado' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Bulk update
router.post('/catalog/bulk-update', (req, res) => {
  try {
    const { lead_ids, updates } = req.body;
    if (!lead_ids || !updates) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere lead_ids y updates'
      });
    }

    const count = leadStore.bulkUpdate(lead_ids, updates);
    res.json({ success: true, updated: count });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Export all leads
router.get('/catalog/export', (req, res) => {
  try {
    const leads = leadStore.loadLeads();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=leads-export-${Date.now()}.json`);
    res.json({ exported_at: new Date().toISOString(), total: leads.length, leads });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// PIPELINE COMPLETO PARA UN LEAD
// ========================================
router.post('/process/:id', async (req, res) => {
  try {
    const lead = leadStore.getLead(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead no encontrado' });
    }

    console.log(`\n🚀 Procesando lead completo: ${lead.company_name}`);
    const PORT = process.env.PORT || 3001;
    const baseUrl = `http://localhost:${PORT}`;

    // Step 1: Find email if missing
    if (!lead.email && lead.website) {
      console.log('   📧 Buscando email...');
      try {
        const emailRes = await axios.post(`${baseUrl}/api/emails/find`, {
          website: lead.website,
          company_name: lead.company_name
        });
        if (emailRes.data.success && emailRes.data.email) {
          leadStore.updateLead(lead.id, {
            email: emailRes.data.email,
            email_confidence: emailRes.data.confidence,
            email_source: 'hunter'
          });
        }
      } catch (err) {
        console.log(`   ⚠️ No se pudo buscar email: ${err.message}`);
      }
    }

    // Step 2: Research company
    if (!lead.research && lead.website) {
      console.log('   🔬 Investigando empresa...');
      try {
        const researchRes = await axios.post(`${baseUrl}/api/outreach/research`, {
          website: lead.website,
          company_name: lead.company_name
        });
        if (researchRes.data.success) {
          leadStore.updateLead(lead.id, { research: researchRes.data.research });
        }
      } catch (err) {
        console.log(`   ⚠️ No se pudo investigar: ${err.message}`);
      }
    }

    // Step 3: Score
    if (!lead.score) {
      console.log('   📊 Puntuando...');
      const updatedLead = leadStore.getLead(lead.id);
      const score = await scoreLead(updatedLead);
      leadStore.updateLead(lead.id, { score, status: 'scored' });
    }

    // Step 4: Generate email
    const currentLead = leadStore.getLead(lead.id);
    if (!lead.email_content && currentLead.email) {
      console.log('   ✍️ Generando email personalizado...');
      try {
        const emailGenRes = await axios.post(`${baseUrl}/api/outreach/generate`, {
          company_name: currentLead.company_name,
          website: currentLead.website,
          email: currentLead.email,
          research: currentLead.research
        });
        if (emailGenRes.data.success) {
          leadStore.updateLead(lead.id, {
            email_content: {
              subject: emailGenRes.data.subject,
              body: emailGenRes.data.body,
              preview: emailGenRes.data.preview
            }
          });
        }
      } catch (err) {
        console.log(`   ⚠️ No se pudo generar email: ${err.message}`);
      }
    }

    const finalLead = leadStore.getLead(lead.id);
    console.log(`   ✅ Lead procesado: ${finalLead.company_name} (score: ${finalLead.score?.total || 'N/A'})`);

    res.json({
      success: true,
      message: `Lead ${finalLead.company_name} procesado completamente`,
      lead: finalLead
    });

  } catch (error) {
    console.error('❌ Error procesando lead:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// PROCESAR EN LOTE (TODOS LOS LEADS)
// ========================================
router.post('/process-batch', async (req, res) => {
  try {
    const { limit = 10, min_score = 0 } = req.body;
    const allLeads = leadStore.loadLeads();

    // Filtrar leads que no tienen email_content y tienen website
    let toProcess = allLeads.filter(l =>
      !l.email_content && l.website && l.status !== 'rejected'
    );

    if (min_score > 0) {
      toProcess = toProcess.filter(l => (l.score?.total || 0) >= min_score);
    }

    toProcess = toProcess.slice(0, limit);

    if (toProcess.length === 0) {
      return res.json({
        success: true,
        message: 'No hay leads pendientes de procesar',
        processed: 0
      });
    }

    console.log(`\n🚀 Procesando lote de ${toProcess.length} leads...`);

    const PORT = process.env.PORT || 3001;
    const baseUrl = `http://localhost:${PORT}`;
    let processed = 0;
    let errors = 0;

    for (const lead of toProcess) {
      try {
        console.log(`   📍 ${lead.company_name}...`);

        // Email
        if (!lead.email && lead.website) {
          try {
            const emailRes = await axios.post(`${baseUrl}/api/emails/find`, {
              website: lead.website,
              company_name: lead.company_name
            });
            if (emailRes.data.success && emailRes.data.email) {
              leadStore.updateLead(lead.id, {
                email: emailRes.data.email,
                email_confidence: emailRes.data.confidence,
                email_source: 'hunter'
              });
            }
          } catch (e) { /* skip */ }
        }

        // Research
        if (!lead.research && lead.website) {
          try {
            const researchRes = await axios.post(`${baseUrl}/api/outreach/research`, {
              website: lead.website,
              company_name: lead.company_name
            });
            if (researchRes.data.success) {
              leadStore.updateLead(lead.id, { research: researchRes.data.research });
            }
          } catch (e) { /* skip */ }
        }

        // Score
        if (!lead.score) {
          const updated = leadStore.getLead(lead.id);
          const score = await scoreLead(updated);
          leadStore.updateLead(lead.id, { score, status: 'scored' });
        }

        // Generate email
        const current = leadStore.getLead(lead.id);
        if (!current.email_content && current.email) {
          try {
            const emailGenRes = await axios.post(`${baseUrl}/api/outreach/generate`, {
              company_name: current.company_name,
              website: current.website,
              email: current.email,
              research: current.research
            });
            if (emailGenRes.data.success) {
              leadStore.updateLead(lead.id, {
                email_content: {
                  subject: emailGenRes.data.subject,
                  body: emailGenRes.data.body,
                  preview: emailGenRes.data.preview
                }
              });
            }
          } catch (e) { /* skip */ }
        }

        processed++;
        await sleep(1500);
      } catch (e) {
        console.error(`   ❌ ${lead.company_name}: ${e.message}`);
        errors++;
      }
    }

    console.log(`✅ Lote completado: ${processed} procesados, ${errors} errores`);

    res.json({
      success: true,
      message: `${processed} leads procesados, ${errors} errores`,
      processed,
      errors
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========================================
// HELPERS
// ========================================

function getAvailableSources() {
  const sources = [];
  // Apollo and Adzuna always available (have mock mode)
  sources.push('apollo', 'adzuna', 'meta_ads', 'instagram', 'shopify');
  return sources;
}

async function searchSource(source, { keyword, country, limit }) {
  switch (source) {
    case 'apollo':
      return searchApollo({ keyword, location: country, limit });
    case 'adzuna':
      return searchAdzuna({ keywords: keyword ? [keyword, `${keyword} UGC`] : undefined, country: country.toLowerCase(), limit });
    case 'meta_ads':
      return searchMetaAds({ keyword, country, limit });
    case 'instagram':
      return searchInstagram({ hashtag: keyword || 'marcaespanola', limit });
    case 'shopify':
      return searchShopifyStores({ niche: keyword, country, limit });
    default:
      return [];
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = router;
