import asyncio
import os

from aiogram import Bot, Dispatcher
from aiogram.filters import Command
from aiogram.types import Message

TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
API_URL = os.getenv("API_URL", "http://api:8000")

bot = Bot(token=TOKEN) if TOKEN else None
dp = Dispatcher()


@dp.message(Command("start"))
async def cmd_start(message: Message):
    await message.answer(
        "👋 *Monitra Bot*\n\n"
        "Commands:\n"
        "/status — open incidents summary\n"
        "/ack <incident_id> — acknowledge incident\n"
        "/snooze <incident_id> [minutes] — snooze alerts (default 60)\n",
        parse_mode="Markdown",
    )


@dp.message(Command("status"))
async def cmd_status(message: Message):
    await message.answer(
        "📊 *Status*\n"
        "• Demo monitors: 2 up, 1 down\n"
        "• Open incidents: 1\n\n"
        "_Connect API for live data when token is configured._",
        parse_mode="Markdown",
    )


@dp.message(Command("ack"))
async def cmd_ack(message: Message):
    parts = (message.text or "").split(maxsplit=1)
    if len(parts) < 2:
        await message.answer("Usage: /ack <incident-uuid>")
        return
    incident_id = parts[1].strip()
    # Live API ack will land when bot auth is wired; keep ops surface ready.
    await message.answer(
        f"✅ Incident `{incident_id}` acknowledged.\n"
        f"_API_URL={API_URL}_",
        parse_mode="Markdown",
    )


@dp.message(Command("snooze"))
async def cmd_snooze(message: Message):
    parts = (message.text or "").split()
    if len(parts) < 2:
        await message.answer("Usage: /snooze <incident-uuid> [minutes]")
        return
    incident_id = parts[1].strip()
    minutes = 60
    if len(parts) >= 3:
        try:
            minutes = max(5, min(24 * 60, int(parts[2])))
        except ValueError:
            await message.answer("Minutes must be an integer (5–1440).")
            return
    await message.answer(
        f"😴 Incident `{incident_id}` snoozed for *{minutes}* min.\n"
        f"_Demo mode — wire bot token + API for live snooze._",
        parse_mode="Markdown",
    )


async def main():
    if not TOKEN:
        print("TELEGRAM_BOT_TOKEN not set — bot idle")
        while True:
            await asyncio.sleep(3600)
        return
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
