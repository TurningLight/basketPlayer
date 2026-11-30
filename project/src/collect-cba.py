"""Read the official public data centre's responses using its published frontend codec."""
from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from time import sleep
import json
import re
import sys
import subprocess

import requests

cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
home = 'https://www.cbaleague.com/data/'
base = 'https://data-server.cbaleague.com'
markup = requests.get(home, timeout=16).text
bundle = re.search(r'src="(\./assets/[^"]+\.js)"', markup)[1]
source = requests.get(home + bundle[2:], timeout=20).text
codec = re.search(r'"([a-zA-Z0-9]{16})";var \w+=\w+\.enc\.Utf8\.parse\(\w+\),\w+=\w+\.AES\.decrypt', source)[1].encode()


def get(route, body=None, label=None):
    if label:
        path = cache / f'{label}.json'
        if path.exists():
            return json.loads(path.read_text())
    for attempt in range(3):
        try:
            response = (requests.post(base + route, json=body, timeout=18) if body is not None else
                        requests.get(base + route, timeout=18))
            response.raise_for_status()
            data = response.json()
            if isinstance(data, str):
                payload = subprocess.run(
                    ['openssl', 'enc', '-d', '-aes-128-ecb', '-K', codec.hex()],
                    input=b64decode(data), capture_output=True, check=True
                ).stdout
                data = json.loads(payload)
            if label:
                path.write_text(json.dumps(data, ensure_ascii=False))
            return data
        except (ValueError, requests.RequestException):
            if attempt == 2:
                raise
            sleep(attempt + 1)


def season_teams(year, stage):
    response = get('/api/team-match-datas/team-entirety-list?pageNumber=1&pageSize=40',
                   {'season': year, 'matchTypeId': stage, 'sortStyle': 1},
                   f'teams-{year}-{stage}')
    return [r['teamId'] for r in response['records'] if r.get('teamId')]


def collect_season(year):
    tasks = [(year, stage, team) for stage in (1, 2) for team in season_teams(year, stage)]
    get(f'/api/team-count/season?season={year}', label=f'count-{year}')
    return tasks


def collect_team(task):
    year, stage, team = task
    query = {'season': year, 'matchTypeId': stage, 'teamId': team}
    get('/api/player-base-list?pageNumber=1&pageSize=100',
        query | {'countRanger': 2, 'playerRanger': 1, 'sort': 3, 'rank': 1},
        f'roster-{year}-{stage}-{team}')
    get('/api/team-match-datas/team-child-schedule?pageNumber=1&pageSize=100',
        query, f'schedule-{year}-{stage}-{team}')


if __name__ == '__main__':
    get('/api/teams/teamList', label='club-list')
    with ThreadPoolExecutor(max_workers=4) as pool:
        tasks = [task for groups in pool.map(collect_season, range(2010, 2027)) for task in groups]
        for future in as_completed([pool.submit(collect_team, task) for task in tasks]):
            future.result()
