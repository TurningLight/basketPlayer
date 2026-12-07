"""Train pre-game NBA classifiers and export an offline ten-game forecast.

Run after build-data.py: python project/src/train-forecast.py
Requires scikit-learn; the browser does not require Python or a prediction server.
"""
from collections import deque
from datetime import date, datetime, timezone
from itertools import groupby
from pathlib import Path
import json

import numpy as np
import sklearn
from sklearn.base import clone
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, log_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ['home_court', 'elo_difference', 'season_win_rate_difference',
            'recent_win_rate_difference', 'recent_margin_difference',
            'season_margin_difference', 'rest_days_difference']


def load(name):
    source = (ROOT / 'data' / f'{name}.js').read_text()
    return json.loads(source.split('=', 1)[1].strip().removesuffix(';'))


def new_state(elo=1500):
    return dict(elo=elo, games=0, wins=0, margin=0, recent=deque(maxlen=10), last=None)


def features(home, away, day, neutral=False, home_last=None, away_last=None):
    def rest(last):
        return min(7, max(0, (day - last).days - 1)) if last else 7
    def rates(s):
        return ((s['wins'] + 5) / (s['games'] + 10),
                (sum(r[0] for r in s['recent']) + 3) / (len(s['recent']) + 6),
                sum(r[1] for r in s['recent']) / (len(s['recent']) + 5),
                s['margin'] / (s['games'] + 10))
    h, a = rates(home), rates(away)
    return [0 if neutral else 1, (home['elo'] - away['elo']) / 400,
            *[x - y for x, y in zip(h, a)],
            rest(home_last or home['last']) - rest(away_last or away['last'])]


def interval(probabilities):
    mass = np.array([1.0])
    for p in probabilities:
        mass = np.convolve(mass, [1 - p, p])
    cdf = mass.cumsum()
    return [int(np.searchsorted(cdf, .1)), int(np.searchsorted(cdf, .9))]


def metrics(labels, probabilities):
    return dict(logLoss=float(log_loss(labels, probabilities)),
                brier=float(brier_score_loss(labels, probabilities)),
                accuracy=float(accuracy_score(labels, probabilities >= .5)),
                auc=float(roc_auc_score(labels, probabilities)), games=len(labels))


def main():
    catalog = load('catalog')
    current = max(map(int, catalog['coverage']['NBA']))
    states = {}
    samples = []
    outcomes = []
    seasons = []
    history = []
    for year in sorted(map(int, catalog['coverage']['NBA'])):
        data = load(f'NBA-{year}')
        states = {team: new_state(1500 + .75 * (states.get(team, {'elo': 1500})['elo'] - 1500))
                  for team in data['teams']}
        games = sorted((g for g in data['games'] if g[1] == 'regular_season'
                        and g[10] == 'final' and g[6] is not None and g[7] is not None),
                       key=lambda g: (g[2], g[3] or '', g[0]))
        for day_text, group in groupby(games, key=lambda g: g[2]):
            day = date.fromisoformat(day_text)
            batch = list(group)
            # Build every sample before processing this day's results: no same-day leakage.
            for game in batch:
                home, away = states[game[4]], states[game[5]]
                samples.append(features(home, away, day, game[11]))
                outcomes.append(int(game[6] > game[7]))
                seasons.append(year)
                history.append((year, day_text, game[0]))
            for game in batch:
                home, away = states[game[4]], states[game[5]]
                win, margin = int(game[6] > game[7]), game[6] - game[7]
                expected = 1 / (1 + 10 ** ((away['elo'] - home['elo'] - (0 if game[11] else 65)) / 400))
                delta = 20 * (win - expected)
                home['elo'] += delta
                away['elo'] -= delta
                for state, won, difference in [(home, win, margin), (away, 1 - win, -margin)]:
                    state['games'] += 1
                    state['wins'] += won
                    state['margin'] += difference
                    state['recent'].append((won, difference))
                    state['last'] = day
        if year == current:
            current_data, completed = data, games
    X, y, years = np.array(samples), np.array(outcomes), np.array(seasons)
    # Last two completed seasons: one model-selection season, then an untouched test season.
    validation_year, test_year = current - 2, current - 1
    train, validation, test = years < validation_year, years == validation_year, years == test_year
    candidates = {
        'logistic': make_pipeline(StandardScaler(), LogisticRegression(C=1, max_iter=1000, random_state=17)),
        'gradient_boosting': HistGradientBoostingClassifier(max_iter=120, max_leaf_nodes=15,
                                                           l2_regularization=5, random_state=17),
        'random_forest': RandomForestClassifier(n_estimators=220, max_depth=7, min_samples_leaf=30,
                                                 random_state=17, n_jobs=2)
    }
    names = {'logistic': '逻辑回归', 'gradient_boosting': '梯度提升树', 'random_forest': '随机森林'}
    comparison = []
    for key, estimator in candidates.items():
        estimator.fit(X[train], y[train])
        result = dict(key=key, name=names[key], **metrics(y[validation], estimator.predict_proba(X[validation])[:, 1]))
        comparison.append(result)
        print('validation', result, flush=True)
    selected = min(comparison, key=lambda r: r['logLoss'])['key']
    baseline_validation = metrics(y[validation], np.full(validation.sum(), y[train].mean()))
    estimator = clone(candidates[selected]).fit(X[train | validation], y[train | validation])
    test_result = metrics(y[test], estimator.predict_proba(X[test])[:, 1])
    baseline_test = metrics(y[test], np.full(test.sum(), y[train | validation].mean()))
    print('holdout', names[selected], test_result, 'baseline', baseline_test, flush=True)
    final = clone(candidates[selected]).fit(X, y)
    as_of = max(g[2] for g in completed)
    upcoming = sorted((g for g in current_data['games'] if g[1] == 'regular_season'
                       and g[10] == 'scheduled' and g[2] > as_of),
                      key=lambda g: (g[2], g[3] or '', g[0]))
    last_dates = {team: s['last'] for team, s in states.items()}
    future = {team: [] for team in states}
    for game in upcoming:
        home_id, away_id = game[4:6]
        day = date.fromisoformat(game[2])
        p = float(final.predict_proba([features(states[home_id], states[away_id], day, game[11],
                                                last_dates[home_id], last_dates[away_id])])[0, 1])
        for team, opponent, probability, home in [(home_id, away_id, p, True), (away_id, home_id, 1-p, False)]:
            if len(future[team]) < 10:
                future[team].append(dict(id=game[0], date=game[2], tip=game[3], opponent=opponent,
                                          home=home, neutral=bool(game[11]), probability=round(probability, 6)))
        # Rest between scheduled games is known; ratings/form stay frozen at the snapshot.
        last_dates[home_id] = last_dates[away_id] = day
        if all(len(rows) == 10 for rows in future.values()):
            break
    teams = {}
    for team, games in future.items():
        score = 2 * states[team]['wins'] - states[team]['games']
        probabilities = []
        for index, game in enumerate(games, 1):
            probabilities.append(game['probability'])
            lo, hi = interval(probabilities)
            game.update(expectedScore=round(score + 2 * sum(probabilities) - index, 6),
                        low=score + 2 * lo - index, high=score + 2 * hi - index)
        teams[team] = dict(games=games, played=states[team]['games'], wins=states[team]['wins'],
                           losses=states[team]['games']-states[team]['wins'], score=score,
                           expectedWins=round(sum(probabilities), 6), winInterval=interval(probabilities))
    payload = dict(season=current, asOf=as_of, fetchedAt=datetime.now(timezone.utc).isoformat(),
                   model=selected, modelName=names[selected], sklearnVersion=sklearn.__version__,
                   features=FEATURES, trainingGames=len(y), validationSeason=validation_year,
                   testSeason=test_year, comparison=comparison, validationBaseline=baseline_validation,
                   test=test_result, testBaseline=baseline_test, teams=teams,
                   assumptions='按快照冻结球队实力和近期状态；未来赛程仅更新已知主客场与休息日。未纳入伤病、交易或轮休。区间为独立赛果假设下的80%预测区间，不含模型参数不确定性。')
    (ROOT / 'data' / 'forecast.js').write_text('window.forecastData=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    report = ROOT.parent / 'proof-material' / 'M4-战绩预测与时间验证.json'
    report.write_text(json.dumps({k:v for k,v in payload.items() if k != 'teams'}, ensure_ascii=False, indent=2))
    print('Exported forecasts for',len(teams),'teams, as of',as_of,flush=True)


if __name__ == '__main__':
    main()
