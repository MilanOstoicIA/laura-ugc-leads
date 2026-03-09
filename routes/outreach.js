const express = require('express');
const router = express.Router();
const axios = require('axios');
const cheerio = require('cheerio');
const OpenAI = require('openai');

// Configurar OpenAI
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

// ========================================
// INVESTIGAR UNA EMPRESA
// ========================================
router.post('/research', async (req, res) => {
    try {
        const { website, company_name } = req.body;

        if (!website) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere website'
            });
        }

        console.log(`🔬 Investigando: ${company_name || website}`);

        // 1. Scrapear la web
        const webContent = await scrapeWebsite(website);

        // 2. Analizar con GPT
        const research = await analyzeCompanyWithGPT(webContent, company_name);

        res.json({
            success: true,
            company_name,
            website,
            research
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========================================
// GENERAR EMAIL PERSONALIZADO
// ========================================
router.post('/generate', async (req, res) => {
    try {
        const {
            company_name,
            website,
            email,
            research,
            tone = 'profesional y cercano'
        } = req.body;

        if (!company_name || !website) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere company_name y website'
            });
        }

        console.log(`✍️ Generando email para: ${company_name}`);

        // Si no hay research, hacerlo ahora
        let companyResearch = research;
        if (!companyResearch) {
            const webContent = await scrapeWebsite(website);
            companyResearch = await analyzeCompanyWithGPT(webContent, company_name);
        }

        // Generar email personalizado
        const emailContent = await generatePersonalizedEmail(
            company_name,
            companyResearch,
            tone
        );

        res.json({
            success: true,
            company_name,
            email,
            subject: emailContent.subject,
            body: emailContent.body,
            preview: emailContent.preview
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========================================
// PROCESO COMPLETO EN MASA
// ========================================
router.post('/process-bulk', async (req, res) => {
    try {
        const { leads } = req.body;

        if (!Array.isArray(leads) || leads.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere array de leads'
            });
        }

        console.log(`🚀 Procesando ${leads.length} leads...`);

        const results = [];

        for (const lead of leads) {
            try {
                console.log(`\n📍 Procesando: ${lead.company_name}`);

                // 1. Scrapear web
                console.log('   🔍 Scrapeando website...');
                const webContent = await scrapeWebsite(lead.website);

                // 2. Investigar con GPT
                console.log('   🔬 Investigando con GPT...');
                const research = await analyzeCompanyWithGPT(webContent, lead.company_name);

                // 3. Generar email
                console.log('   ✍️ Generando email personalizado...');
                const emailContent = await generatePersonalizedEmail(
                    lead.company_name,
                    research,
                    'profesional y cercano'
                );

                results.push({
                    id: lead.id,
                    company_name: lead.company_name,
                    website: lead.website,
                    email: lead.email,
                    research,
                    email_subject: emailContent.subject,
                    email_body: emailContent.body,
                    status: 'ready'
                });

                // Esperar 2 segundos entre cada lead (rate limit GPT)
                await sleep(2000);

            } catch (error) {
                console.error(`   ❌ Error: ${error.message}`);
                results.push({
                    id: lead.id,
                    company_name: lead.company_name,
                    status: 'error',
                    error: error.message
                });
            }
        }

        const successCount = results.filter(r => r.status === 'ready').length;

        res.json({
            success: true,
            total: leads.length,
            processed: successCount,
            failed: leads.length - successCount,
            results
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========================================
// ENVIAR EMAILS EN MASA
// ========================================
router.post('/send-bulk', async (req, res) => {
    try {
        const { emails_data } = req.body;

        if (!Array.isArray(emails_data)) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere array de emails_data'
            });
        }

        const mode = process.env.MODE || 'TESTING';

        if (mode === 'TESTING') {
            console.log('⚠️ MODO TESTING - No se enviarán emails reales');

            return res.json({
                success: true,
                mode: 'TESTING',
                message: 'Emails NO enviados (modo testing)',
                total: emails_data.length,
                emails: emails_data.map(e => ({
                    to: e.email,
                    subject: e.subject,
                    company: e.company_name,
                    status: 'not_sent_testing'
                }))
            });
        }

        // En modo PRODUCCIÓN (futuro)
        console.log('📤 Enviando emails...');

        // AQUÍ irá la lógica de envío real (SMTP, SendGrid, etc.)
        // Por ahora solo simulamos

        res.json({
            success: true,
            mode: 'PRODUCTION',
            message: 'Emails enviados',
            total: emails_data.length,
            sent: emails_data.length
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========================================
// FUNCIONES AUXILIARES
// ========================================

// Scrapear contenido de una website
async function scrapeWebsite(url) {
    try {
        const response = await axios.get(url, {
            timeout: 10000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });

        const $ = cheerio.load(response.data);

        // Extraer contenido relevante
        const title = $('title').text();
        const description = $('meta[name="description"]').attr('content') || '';
        const h1 = $('h1').first().text();
        const paragraphs = $('p').map((i, el) => $(el).text()).get().slice(0, 5).join(' ');

        return {
            title,
            description,
            h1,
            content: paragraphs.substring(0, 1000) // Limitar a 1000 caracteres
        };

    } catch (error) {
        console.error(`Error scrapeando ${url}:`, error.message);
        return {
            title: '',
            description: '',
            h1: '',
            content: 'No se pudo acceder al contenido de la web'
        };
    }
}

// Analizar empresa con GPT (MEJORADO - MÁS ESPECÍFICO)
async function analyzeCompanyWithGPT(webContent, companyName) {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey || apiKey === 'tu_key_aqui') {
        console.log('⚠️ Modo TESTING - Análisis mock sin GPT');
        return {
            sector: 'tecnología',
            productos: 'Aplicación móvil',
            producto_especifico: 'App de gestión empresarial con dashboard analytics',
            target_audience: 'Emprendedores y pequeñas empresas',
            style: 'Moderno y profesional',
            colaboraciones_visibles: 'Colabora con startups del sector fintech',
            punto_fuerte: 'Integración con múltiples herramientas',
            necesita_ugc: 'Sí',
            razon: 'Para generar confianza mostrando casos de uso reales de empresas que usan su software'
        };
    }

    try {
        const prompt = `Eres un experto en marketing digital y análisis de empresas.

Analiza esta empresa basándote en su contenido web:

EMPRESA: ${companyName}
TÍTULO: ${webContent.title}
DESCRIPCIÓN: ${webContent.description}
CONTENIDO: ${webContent.content}

IMPORTANTE: Sé MUY ESPECÍFICO. No digas "ofrece servicios de X", di EXACTAMENTE qué hace.

Responde SOLO en formato JSON con esta estructura exacta:
{
  "sector": "sector principal muy específico",
  "productos": "descripción general de productos/servicios",
  "producto_especifico": "el producto/servicio ESPECÍFICO más destacado (ej: 'App de meditación con 50+ sesiones guiadas' NO 'app de bienestar')",
  "target_audience": "quién es su público objetivo MUY específico",
  "style": "estilo de marca observado (moderno, minimalista, colorido, profesional, juvenil, etc)",
  "colaboraciones_visibles": "con qué tipo de empresas/marcas trabajan o mencionar si NO SE VE",
  "punto_fuerte": "qué es lo más destacable/diferencial de esta marca",
  "necesita_ugc": "Sí o No",
  "razon": "por qué necesitaría UGC específicamente para SU caso (1 frase específica, no genérica)"
}

EJEMPLO DE BUENA RESPUESTA:
{
  "producto_especifico": "Plataforma de gestión de inventario con IA que predice demanda para ecommerce",
  "colaboraciones_visibles": "Trabajan con marcas de moda sostenible como EcoFashion y GreenStyle"
}

EJEMPLO DE MALA RESPUESTA (NO HACER):
{
  "producto_especifico": "software de gestión",
  "colaboraciones_visibles": "empresas"
}`;

        const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.7,
            max_tokens: 400
        });

        const response = completion.choices[0].message.content;

        // Parsear JSON
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
        }

        throw new Error('No se pudo parsear respuesta de GPT');

    } catch (error) {
        console.error('Error con GPT:', error.message);
        return {
            sector: 'desconocido',
            productos: 'Por determinar',
            producto_especifico: 'Productos/servicios no identificados claramente',
            target_audience: 'Por determinar',
            style: 'Por determinar',
            colaboraciones_visibles: 'No identificadas en la web',
            punto_fuerte: 'Por determinar',
            necesita_ugc: 'Sí',
            razon: 'El contenido generado por usuarios genera confianza y aumenta conversiones'
        };
    }
}

// Generar email ULTRA personalizado con GPT
async function generatePersonalizedEmail(companyName, research, tone) {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey || apiKey === 'tu_key_aqui') {
        return {
            subject: `Colaboración UGC - ${companyName}`,
            body: `Hola equipo de ${companyName},\n\nSoy Laura Castillo...(email de prueba)`,
            preview: 'Email generado en modo testing'
        };
    }

    try {
        const prompt = `Eres Laura Castillo, creadora profesional de contenido UGC (User Generated Content).

INFORMACIÓN DE LAURA:
- Portfolio: https://ugcspain-laaucp.my.canva.site/
- Email: laaucp.ugc@gmail.com
- Especialidad: Videos auténticos para marcas de tecnología, alimentación y servicios
- Precio: 150-200€ por video (NO mencionar precio en primer contacto)

EMPRESA A CONTACTAR: ${companyName}
INVESTIGACIÓN DETALLADA:
${JSON.stringify(research, null, 2)}

TAREA: Escribe un email de prospección ULTRA PERSONALIZADO siguiendo estas reglas:

📋 ESTRUCTURA OBLIGATORIA:
1. **Saludo personalizado:** "Hola [nombre empresa],"
2. **Presentación Laura (2-3 líneas):** 
   "Soy Laura Castillo, creadora de contenido UGC especializada en [sector]. 
   Ayudo a marcas como la vuestra a conectar con su audiencia a través de videos 
   auténticos que generan confianza y conversiones."
3. **Personalización específica:** "He visto que [algo específico de su marca]..."
4. **Valor del UGC para ellos:** Por qué necesitan UGC específicamente
5. **CTA simple:** "¿Podríamos agendar una llamada de 15 minutos?"

✅ OBLIGATORIO INCLUIR:

❌ PROHIBIDO:
- Ser genérico ("he visto vuestro trabajo" sin especificar QUÉ)
- Copiar frases hechas
- Mencionar precio
- Usar más de 2 emojis
- Ser muy formal o corporativo

📋 ESTRUCTURA:
- Línea 1: Personalizada con algo específico que viste
- Línea 2-3: Por qué su producto/marca te llamó la atención
- Línea 4-5: Valor del UGC específico para SU caso (no genérico)
- Línea 6: CTA simple para llamada/reunión
- Máximo 120 palabras

TONO: ${tone}, cercano pero profesional, como si realmente conocieras su marca

EJEMPLO DE BUENA PERSONALIZACIÓN:
"He visto vuestra app de fitness y me encanta cómo habéis simplificado el tracking de macros. 
Con más de 25K seguidores, es evidente que conectáis con personas que buscan resultados reales..."

EJEMPLO DE MALA PERSONALIZACIÓN (NO HACER):
"He visto vuestro trabajo y me parece interesante..."

Responde en formato JSON:
{
  "subject": "asunto personalizado mencionando algo específico (max 60 caracteres)",
  "body": "cuerpo del email ultra personalizado"
}`;

        const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.9, // Aumentado para más creatividad
            max_tokens: 500
        });

        const response = completion.choices[0].message.content;
        const jsonMatch = response.match(/\{[\s\S]*\}/);

        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                subject: parsed.subject,
                body: parsed.body,
                preview: parsed.body.substring(0, 100) + '...'
            };
        }

        throw new Error('No se pudo parsear email generado');

    } catch (error) {
        console.error('Error generando email:', error.message);
        return {
            subject: `Colaboración de contenido - ${companyName}`,
            body: `Hola,\n\nSoy Laura Castillo, creadora de contenido UGC...\n\n[Error al generar email personalizado]`,
            preview: 'Error en generación'
        };
    }
}

// Sleep helper
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = router;