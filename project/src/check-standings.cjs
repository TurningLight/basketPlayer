'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {build}=require('./standings.js');
const data=path.resolve(__dirname,'../data');
function load(name,key){const window={};vm.runInNewContext(fs.readFileSync(path.join(data,name+'.js'),'utf8'),{window});return window[key];}
const catalog=load('catalog','catalog');
let total=0;
for(const year of Object.keys(catalog.coverage.NBA)){
  const season=load('NBA-'+year,'seasonData'),result=build(season);
  assert.equal(result.ranking.length,30);
  let appearances=0,sum=0;
  for(const team of result.ranking){
    assert.equal(team.score,team.wins-team.losses);
    const matches=season.games.filter(g=>g[1]==='regular_season'&&g[10]==='final'&&(g[4]===team.id||g[5]===team.id));
    assert.equal(team.wins+team.losses,matches.length);
    let score=0;
    for(const point of team.points.slice(1)){
      assert.equal(point.score-score,point.won?1:-1);score=point.score;
    }
    assert.equal(score,team.score);
    appearances+=matches.length;sum+=team.score;
  }
  assert.equal(appearances,2*result.completed);
  assert.equal(sum,0);
  total+=result.completed;
}
const forecast=load('forecast','forecastData'),season=load('NBA-'+forecast.season,'seasonData'),result=build(season);
assert.equal(forecast.asOf,result.asOf);
assert.equal(Object.keys(forecast.teams).length,30);
const gameMap=new Map(season.games.map(g=>[g[0],g])),shared=new Map();
for(const [id,team] of Object.entries(forecast.teams)){
  assert.equal(team.games.length,10);
  assert.equal(new Set(team.games.map(g=>g.id)).size,10);
  assert.equal(team.score,result.teams[id].score);
  assert.equal(team.wins,result.teams[id].wins);
  assert.equal(team.losses,result.teams[id].losses);
  const scheduled=season.games.filter(g=>g[1]==='regular_season'&&g[10]==='scheduled'&&g[2]>forecast.asOf&&(g[4]===id||g[5]===id))
    .sort((a,b)=>a[2].localeCompare(b[2])||(a[3]||'').localeCompare(b[3]||'')||a[0].localeCompare(b[0])).slice(0,10);
  assert.equal(team.games.map(g=>g.id).join(','),scheduled.map(g=>g[0]).join(','));
  let expectedScore=team.score,wins=0;
  team.games.forEach((g,index)=>{
    const source=gameMap.get(g.id);
    assert.equal(source[10],'scheduled');
    assert.ok(g.date>forecast.asOf);
    assert.equal(g.date,source[2]);
    assert.equal(g.opponent,source[g.home?5:4]);
    assert.ok(Number.isFinite(g.probability)&&g.probability>=0&&g.probability<=1);
    expectedScore+=2*g.probability-1;wins+=g.probability;
    assert.ok(Math.abs(expectedScore-g.expectedScore)<1e-5);
    assert.ok(g.low<=g.high&&g.low>=team.score-index-1&&g.high<=team.score+index+1);
    if(shared.has(g.id))assert.ok(Math.abs(shared.get(g.id)+g.probability-1)<1e-6);
    else shared.set(g.id,g.probability);
  });
  assert.ok(Math.abs(team.expectedWins-wins)<1e-5);
  assert.ok(team.winInterval[0]<=team.winInterval[1]&&team.winInterval[0]>=0&&team.winInterval[1]<=10);
}
const best=[...forecast.comparison].sort((a,b)=>a.logLoss-b.logLoss)[0];
assert.equal(forecast.model,best.key);
assert.ok(forecast.validationSeason<forecast.testSeason&&forecast.testSeason<forecast.season);
assert.ok(forecast.test.logLoss<forecast.testBaseline.logLoss);
console.log(`PASS: ${total} final games across 17 seasons; exact ±1 scoring, zero-sum league scores, 30 real ten-game schedules, mirrored probabilities, expected-score arithmetic, validation/holdout separation.`);
