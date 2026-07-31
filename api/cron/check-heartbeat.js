const { Redis } = require('@upstash/redis');
const axios = require('axios');

const redis = Redis.fromEnv();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const TIMEOUT_SECONDS = parseInt(process.env.TIMEOUT_SECONDS || '90', 10);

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
    const lastHeartbeat = await redis.get('last_heartbeat');
    const isOutageAlertActive = await redis.get('outage_alert_active');

    if (!lastHeartbeat) {
        return res.status(200).json({ status: 'no_heartbeat_yet' });
    }

    const elapsedSeconds = (Date.now() - parseInt(lastHeartbeat, 10)) / 1000;

    if (elapsedSeconds > TIMEOUT_SECONDS && !isOutageAlertActive) {
        await redis.set('outage_alert_active', true);
        await sendTelegramAlert(
            "⚡ *ALLARME BLACKOUT - ASSENZA DI CORRENTE!*\n\n" +
            `🚨 ATTENZIONE: Il server domotico non invia il segnale di vita (heartbeat) da oltre *${Math.round(elapsedSeconds)} secondi*.\n\n` +
            "🔌 Probabile blackout o interruzione della rete elettrica in casa."
        );
        return res.status(200).json({ status: 'alert_sent', elapsedSeconds });
    }

    return res.status(200).json({ status: 'ok', elapsedSeconds });
};
