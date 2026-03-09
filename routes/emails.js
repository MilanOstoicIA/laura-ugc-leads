const express = require('express');
const router = express.Router();
const axios = require('axios');

// ========================================
// BUSCAR EMAIL DE UNA EMPRESA
// ========================================
router.post('/find', async (req, res) => {
    try {
        const { website, company_name } = req.body;

        if (!website) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere website o domain'
            });
        }

        console.log(`📧 Buscando email para: ${company_name || website}`);

        // Extraer dominio limpio
        const domain = extractDomain(website);

        // Buscar con Hunter.io
        const email = await findEmailWithHunter(domain, company_name);

        res.json({
            success: true,
            domain,
            company_name,
            email: email.email,
            confidence: email.score,
            source: email.sources?.[0]?.uri || 'hunter.io'
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message,
            tip: 'Verifica tu HUNTER_IO_API_KEY en .env'
        });
    }
});

// ========================================
// BUSCAR EMAILS EN MASA
// ========================================
router.post('/find-bulk', async (req, res) => {
    try {
        const { leads } = req.body;

        if (!Array.isArray(leads) || leads.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere un array de leads'
            });
        }

        console.log(`📧 Buscando emails para ${leads.length} empresas...`);

        const results = [];

        for (const lead of leads) {
            try {
                const domain = extractDomain(lead.website);
                const emailData = await findEmailWithHunter(domain, lead.company_name);

                results.push({
                    id: lead.id,
                    company_name: lead.company_name,
                    domain,
                    email: emailData.email,
                    confidence: emailData.score,
                    status: 'found'
                });

                // Esperar 1 segundo entre requests (rate limit de Hunter.io)
                await sleep(1000);

            } catch (error) {
                results.push({
                    id: lead.id,
                    company_name: lead.company_name,
                    email: null,
                    status: 'not_found',
                    error: error.message
                });
            }
        }

        const foundCount = results.filter(r => r.status === 'found').length;

        res.json({
            success: true,
            total: leads.length,
            found: foundCount,
            not_found: leads.length - foundCount,
            results
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========================================
// VERIFICAR EMAIL
// ========================================
router.post('/verify', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere email'
            });
        }

        const apiKey = process.env.HUNTER_IO_API_KEY;

        if (!apiKey || apiKey === 'tu_key_aqui') {
            return res.json({
                success: true,
                email,
                status: 'valid',
                message: '⚠️ Modo TESTING - No se verificó con Hunter.io',
                score: 90
            });
        }

        const response = await axios.get(
            `https://api.hunter.io/v2/email-verifier`,
            {
                params: { email, api_key: apiKey }
            }
        );

        res.json({
            success: true,
            email,
            status: response.data.data.status,
            score: response.data.data.score,
            result: response.data.data.result
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========================================
// FUNCIONES AUXILIARES
// ========================================

// Extraer dominio limpio de una URL
function extractDomain(url) {
    if (!url) return null;

    // Quitar protocolo
    let domain = url.replace(/^https?:\/\//, '');

    // Quitar www
    domain = domain.replace(/^www\./, '');

    // Quitar path
    domain = domain.split('/')[0];

    return domain;
}

// Buscar email con Hunter.io
async function findEmailWithHunter(domain, company_name) {
    const apiKey = process.env.HUNTER_IO_API_KEY;

    // Modo testing sin API key real
    if (!apiKey || apiKey === 'tu_key_aqui') {
        console.log('⚠️ Modo TESTING - Generando email mock');
        return {
            email: `info@${domain}`,
            score: 75,
            sources: [{ uri: 'mock_data' }]
        };
    }

    try {
        // Domain search - encuentra el email más probable
        const response = await axios.get(
            'https://api.hunter.io/v2/domain-search',
            {
                params: {
                    domain,
                    api_key: apiKey,
                    limit: 1
                }
            }
        );

        const emails = response.data.data.emails;

        if (emails && emails.length > 0) {
            // Buscar email de marketing, info, contacto o el primero disponible
            const preferredEmail =
                emails.find(e => e.type === 'generic' &&
                    (e.value.includes('marketing') ||
                        e.value.includes('info') ||
                        e.value.includes('contacto'))) ||
                emails[0];

            return {
                email: preferredEmail.value,
                score: preferredEmail.confidence,
                sources: preferredEmail.sources
            };
        }

        // Si no encuentra, intentar email genérico
        return {
            email: `info@${domain}`,
            score: 50,
            sources: []
        };

    } catch (error) {
        console.error(`❌ Error buscando email para ${domain}:`, error.message);

        // Fallback a email genérico
        return {
            email: `info@${domain}`,
            score: 40,
            sources: []
        };
    }
}

// Sleep helper
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = router;