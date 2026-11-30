"""Build the local NBA snapshot from the archived NBA Stats parquet data."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import requests

root = Path(__file__).resolve().parents[1]
cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
base = 'https://basketball-data.billmill.org/nba/stats'
kinds = ['player_game_logs', 'team_game_logs', 'player_seasons', 'team_seasons', 'games', 'game_events', 'schedule']


def archive(task):
    kind, year = task
    path = cache / f'{kind}-{year}.parquet'
    if not path.exists():
        response = requests.get(f'{base}/{kind}/season={year}/data.parquet', timeout=40)
        response.raise_for_status()
        if response.content[:4] != b'PAR1':
            raise ValueError(path)
        path.write_bytes(response.content)
    return path


tasks = [(kind, year) for year in range(2011, 2028) for kind in kinds]
with ThreadPoolExecutor(max_workers=8) as workers:
    for task, result in zip(tasks, workers.map(archive, tasks)):
        print(*task, result.stat().st_size, flush=True)


def optional_reference(task):
    kind, year = task
    path = cache / f'{kind}-{year}.html'
    if path.exists():
        return
    url = f'https://www.basketball-reference.com/leagues/NBA_{year}_{kind}.html'
    try:
        response = requests.get(url, timeout=20)
        response.raise_for_status()
        path.write_bytes(response.content)
    except requests.RequestException as error:
        print(f'Unavailable: {kind} {year}: {error}', file=sys.stderr)


with ThreadPoolExecutor(max_workers=3) as workers:
    list(workers.map(optional_reference, [(kind, year) for year in range(2011, 2028)
                                          for kind in ('advanced', 'play-by-play')]))
