import asyncio
from pyrogram import Client
from plugins.config import Config

import os
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
plugins_path = os.path.join(project_root, "plugins")
plugins = dict(root=plugins_path)

bot_client = Client(
    Config.SESSION_NAME,
    bot_token=Config.BOT_TOKEN,
    api_id=Config.API_ID,
    api_hash=Config.API_HASH,
    plugins=plugins,
    sleep_threshold=300,
    workers=8,
    upload_boost=True,
    max_concurrent_transmissions=5,
)

# Global dictionary for shared progress tracking between Flask and Pyrogram
WEBAPP_PROGRESS: dict[int, dict] = {}
