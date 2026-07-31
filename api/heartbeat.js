const { Redis } = require('@upstash/redis');
const axios = require('axios');

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const HEARTBEAT_SECRET = process.env.HEARTBEAT_SECRET || 'SecretHeartbeatKey2026';

function getRedisClient() {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (!url || !token) {
        return null;
    }
    return new Redis({ url, token });
}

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
    res.setHeader('Content-Type', 'application/json');

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    }

    const token = req.headers['x-heartbeat-secret'] || req.body?.secret;
    if (token !== HEARTBEAT_SECRET) {
        return res.status(401).json({ error: 'Unauthorized: Invalid Heartbeat Secret' });
    }

    const redis = getRedisClient();
    if (!redis) {
        return res.status(500).json({
            error: 'Vercel KV / Upstash Redis Non Configurato',
            help: 'Aggiungi KV Storage su Vercel (Tab Storage -> Create KV) per abilitare il salvataggio dei dati.'
        });
    }

    try {
        const now = Date.now();
        await redis.set('last_heartbeat', now);

        const isOutageAlertActive = await redis.get('outage_alert_active');
        if (isOutageAlertActive) {
            await redis.set('outage_alert_active', false);
            await sendTelegramAlert(
                "🟢 *RIPRISTINO CORRENTE ELETTRICA*\n\n" +
                "⚡ La rete elettrica ed il server domotico di casa sono di nuovo **ONLINE** e funzionanti!"
            );
        }

        return res.status(200).json({ status: 'ok', timestamp: now });
    } catch (err) {
        console.error('Errore esecuzione heartbeat:', err);
        return res.status(500).json({ error: 'Errore interno Redis', details: err.message });
    }
};
