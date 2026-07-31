const { Redis } = require('@upstash/redis');
const axios = require('axios');

// Inizializza Upstash Redis (Integrabile con 1-Click su Vercel KV)
const redis = Redis.fromEnv();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const HEARTBEAT_SECRET = process.env.HEARTBEAT_SECRET || 'SecretHeartbeatKey2026';

async function sendTelegramAlert(message) {
    if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
    const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
    try {
        await axios.post(url, {
            chat_id: TELEGRAM_CHAT_ID,
            text: message,
            parse_mode: 'Markdown'
        });
    } catch (err) {
        console.error('Errore invio Telegram:', err.message);
    }
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const token = req.headers['x-heartbeat-secret'] || req.body?.secret;
    if (token !== HEARTBEAT_SECRET) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const now = Date.now();
    await redis.set('last_heartbeat', now);

    // Controlla se c'era un allarme di blackout attivo
    const isOutageAlertActive = await redis.get('outage_alert_active');
    if (isOutageAlertActive) {
        await redis.set('outage_alert_active', false);
        await sendTelegramAlert(
            "🟢 *RIPRISTINO CORRENTE ELETTRICA*\n\n" +
            "⚡ La rete elettrica ed il server domotico di casa sono di nuovo **ONLINE** e funzionanti!"
        );
    }

    return res.status(200).json({ status: 'ok', timestamp: now });
};
