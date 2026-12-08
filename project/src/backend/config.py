from dataclasses import dataclass
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / '.env', override=False)

@dataclass(frozen=True)
class Settings:
    root: Path = ROOT
    runtime: Path = ROOT / 'database'
    api_key: str = os.getenv('DASHSCOPE_API_KEY', '')
    base_url: str = os.getenv('QWEN_BASE_URL', '').rstrip('/')
    asr_url: str = os.getenv('QWEN_ASR_WS_URL', '')
    intent_model: str = os.getenv('QWEN_INTENT_MODEL', 'qwen3.7-plus')
    planner_model: str = os.getenv('QWEN_PLANNER_MODEL', 'qwen4-max')
    asr_model: str = os.getenv('QWEN_ASR_MODEL', 'qwen-audio-3.1-asr-flash-streaming')
    mode: str = os.getenv('AGENT_MODE', 'auto')

    @property
    def cloud(self):
        return bool(self.api_key and self.base_url) and self.mode != 'local'

    @property
    def asr(self):
        return bool(self.api_key and self.asr_url)

settings = Settings()
