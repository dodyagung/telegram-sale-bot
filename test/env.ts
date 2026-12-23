// Dummy values only; set before any module reads them at import time.
process.env.TELEGRAM_SALE_BOT_TOKEN = '123:dummy';
process.env.TELEGRAM_GROUP_ID = '-100';
process.env.TELEGRAM_GROUP_LINK = 'https://t.me/dummy';
process.env.TELEGRAM_SALE_DAY = 'friday';
// src/prisma/database.ts needs it at import; no test connects to this address.
process.env.DATABASE_URL = 'postgresql://dummy:dummy@127.0.0.1:1/dummy';
