"""Reviewed, application-local chart skill; does not execute third-party instructions."""
from functools import lru_cache
from pathlib import Path
import re

SKILL_ROOT = Path(__file__).with_name('skills') / 'court-chart-author'

@lru_cache(maxsize=4)
def _read(relative):
    return (SKILL_ROOT / relative).read_text(encoding='utf-8')

def chart_skill_context(text, state):
    chart = state.get('chart') or {}
    sections = [_read('SKILL.md')]
    kinds = [chart.get('type'), *[p.get('chart_type') for p in chart.get('panels', [])]]
    if 'radar' in kinds or re.search(r'radar|雷达|能力|画像|多维|百分位', text, re.I):
        sections.append(_read('references/radar.md'))
    return '\n\n'.join(sections)
