const OpenAI = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Score a single lead using GPT
async function scoreLead(lead) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey || apiKey === 'tu_key_aqui') {
    console.log(`⚠️ Scorer: Modo TESTING - Scoring heuristico para ${lead.company_name}`);
    return heuristicScore(lead);
  }

  try {
    const prompt = `Eres un experto en marketing UGC (User Generated Content) y prospeccion comercial.

Evalua si esta empresa es un buen cliente potencial para una creadora de contenido UGC que hace videos autenticos para marcas.

EMPRESA: ${lead.company_name}
WEBSITE: ${lead.website || 'No disponible'}
SECTOR: ${lead.sector || lead.industry || 'No especificado'}
CATEGORIA: ${lead.category || 'No especificada'}
DESCRIPCION: ${lead.description || 'No disponible'}
FUENTE: ${lead.source} ${lead.source === 'adzuna' ? '(encontrada buscando empleo para UGC/social media)' : ''}
UBICACION: ${lead.location || 'No especificada'}
TAMANO: ${lead.company_size || 'No especificado'}
REDES SOCIALES: ${JSON.stringify(lead.social || {})}
DATOS ADICIONALES: ${JSON.stringify(lead.source_data || {}).substring(0, 500)}

Puntua del 0 al 100 en estas 4 dimensiones:
1. ugc_need: Cuanto necesita esta marca contenido UGC (videos autenticos, testimonios, unboxings, etc)
2. budget_likelihood: Probabilidad de que tenga presupuesto para pagar UGC (150-200 EUR/video)
3. accessibility: Facilidad para contactar con la persona de marketing/decision
4. timing: Probabilidad de que AHORA sea buen momento para contactarles

Responde SOLO en JSON:
{
  "ugc_need": numero,
  "budget_likelihood": numero,
  "accessibility": numero,
  "timing": numero,
  "reasoning": "1 frase explicando por que es o no buen lead"
}`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.5,
      max_tokens: 200
    });

    const response = completion.choices[0].message.content;
    const jsonMatch = response.match(/\{[\s\S]*\}/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const total = Math.round(
        parsed.ugc_need * 0.35 +
        parsed.budget_likelihood * 0.25 +
        parsed.accessibility * 0.20 +
        parsed.timing * 0.20
      );

      return {
        total,
        breakdown: {
          ugc_need: parsed.ugc_need,
          budget_likelihood: parsed.budget_likelihood,
          accessibility: parsed.accessibility,
          timing: parsed.timing
        },
        reasoning: parsed.reasoning,
        scored_at: new Date().toISOString()
      };
    }

    throw new Error('No se pudo parsear respuesta de GPT');

  } catch (error) {
    console.error(`Scorer GPT error for ${lead.company_name}:`, error.message);
    return heuristicScore(lead);
  }
}

// Score multiple leads with rate limiting
async function scoreLeads(leads) {
  const results = [];

  for (const lead of leads) {
    const score = await scoreLead(lead);
    results.push({ id: lead.id, score });

    // Rate limit: 2 seconds between GPT calls
    if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'tu_key_aqui') {
      await sleep(2000);
    }
  }

  return results;
}

// Heuristic scoring when GPT is not available
function heuristicScore(lead) {
  let ugcNeed = 50;
  let budgetLikelihood = 50;
  let accessibility = 50;
  let timing = 50;
  const reasons = [];

  // Source-based signals
  if (lead.source === 'adzuna') {
    ugcNeed += 25;
    timing += 25;
    reasons.push('busca activamente creadores de contenido');
  }
  if (lead.source === 'meta_ads') {
    budgetLikelihood += 20;
    ugcNeed += 10;
    reasons.push('invierte en publicidad Meta');
  }
  if (lead.source === 'shopify') {
    ugcNeed += 15;
    budgetLikelihood += 10;
    reasons.push('tienda ecommerce Shopify');
  }

  // Social metrics signals
  const followers = lead.social?.instagram_followers || lead.social?.facebook_followers || 0;
  if (followers >= 5000 && followers <= 100000) {
    ugcNeed += 10;
    budgetLikelihood += 10;
    reasons.push('rango de seguidores ideal');
  } else if (followers > 100000) {
    budgetLikelihood += 15;
    reasons.push('gran audiencia');
  }

  if (lead.social?.active_ads_count > 5) {
    budgetLikelihood += 10;
    reasons.push(`${lead.social.active_ads_count} anuncios activos`);
  }

  // Contact signals
  if (lead.email) {
    accessibility += 15;
  }
  if (lead.contact_name) {
    accessibility += 10;
    reasons.push('contacto directo disponible');
  }

  // Category signals
  const highUGCCategories = ['beauty', 'fashion', 'food_beverage', 'fitness', 'dtc_ecommerce'];
  if (highUGCCategories.includes(lead.category)) {
    ugcNeed += 10;
    reasons.push(`sector ${lead.category} = alto uso de UGC`);
  }

  // Company size signals
  if (lead.company_size === '11-50' || lead.company_size === '51-200') {
    budgetLikelihood += 10;
    accessibility += 5;
    reasons.push('tamano ideal de empresa');
  }

  // Website available
  if (lead.website) {
    accessibility += 5;
  }

  // Cap scores at 100
  ugcNeed = Math.min(ugcNeed, 100);
  budgetLikelihood = Math.min(budgetLikelihood, 100);
  accessibility = Math.min(accessibility, 100);
  timing = Math.min(timing, 100);

  const total = Math.round(
    ugcNeed * 0.35 +
    budgetLikelihood * 0.25 +
    accessibility * 0.20 +
    timing * 0.20
  );

  return {
    total,
    breakdown: {
      ugc_need: ugcNeed,
      budget_likelihood: budgetLikelihood,
      accessibility,
      timing
    },
    reasoning: reasons.join('; ') || 'Evaluacion heuristica basica',
    scored_at: new Date().toISOString()
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { scoreLead, scoreLeads };
