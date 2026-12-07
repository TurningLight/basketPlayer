(function (root) {
  'use strict';
  const dateValue = value => Date.parse(value + 'T12:00:00Z');
  function build(season) {
    const completed = season.games.filter(g => g[1] === 'regular_season' && g[10] === 'final' &&
      Number.isFinite(g[6]) && Number.isFinite(g[7])).sort((a,b) => a[2].localeCompare(b[2]) || (a[3] || '').localeCompare(b[3] || '') || a[0].localeCompare(b[0]));
    const start = completed[0]?.[2] || season.games[0]?.[2];
    const asOf = completed.at(-1)?.[2] || start;
    const teams = Object.fromEntries(Object.keys(season.teams).map(id => [id, {
      id, wins:0, losses:0, score:0, recent:[], points:start ? [{date:start, time:dateValue(start)-86400000, score:0}] : []
    }]));
    for (const game of completed) {
      if (game[6] === game[7]) throw new Error('已结束比赛比分不能相同：' + game[0]);
      for (const [id, opponent, won, points, against] of [
        [game[4],game[5],game[6]>game[7],game[6],game[7]],
        [game[5],game[4],game[7]>game[6],game[7],game[6]]
      ]) {
        const team = teams[id];
        if (!team) throw new Error('未知球队：' + id);
        team[won?'wins':'losses']++;
        team.score += won ? 1 : -1;
        team.recent.push(won);
        team.points.push({date:game[2], time:dateValue(game[2]), score:team.score, game:game[0], opponent, won, points, against});
      }
    }
    const ranking = Object.values(teams).sort((a,b) => b.score-a.score || b.wins/(b.wins+b.losses||1)-a.wins/(a.wins+a.losses||1) || b.wins-a.wins || a.id.localeCompare(b.id));
    ranking.forEach((team,index) => {team.rank=index+1;});
    return {teams, ranking, completed:completed.length, start, asOf};
  }
  root.Standings = {build, dateValue};
  if (typeof module !== 'undefined') module.exports = root.Standings;
})(typeof window !== 'undefined' ? window : globalThis);
