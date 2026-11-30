/* 게임 구성 (혼복·남복·여복) — index.html 안의 해당 부분만 떼어 실행한다 */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const start=html.indexOf('// 게임 구성 — 혼복·남복·여복 게임 수를 정해서 짜기'),end=html.indexOf('\nfunction mkMatches(ts){');
assert.ok(start>0&&end>start,'게임 구성 코드 위치를 찾지 못함');
const LV=['E-','E','E+','D-','D','D+','C-','C','C+','B-','B','B+','A-','A','A+','S-','S','S+'];
const ROSTER=[['김도윤','남','A'],['이준서','남','B+'],['박지호','남','B'],['최민재','남','C+'],['정우진','남','C'],['강현우','남','C-'],['윤태민','남','D+'],['한성빈','남','D'],
 ['송하은','여','B'],['오서연','여','C+'],['임지유','여','C'],['서예린','여','C-'],['조수아','여','D+'],['신채원','여','D']].map(([name,gender,level])=>({name,gender,level}));
function setup(extra){
 const S={roster:ROSTER,selected:{},lateArrivals:{},numCourts:2,pairMode:'random',kindOn:true,kindN:{mix:4,men:3,wom:1},kindOff:{mix:{},men:{},wom:{}},kindOrder:'mix',...extra};
 ROSTER.forEach(p=>{S.selected[p.name]=true;});
 const c={S,Math,console,
  lsc:p=>LV.indexOf(p.level),
  getSelected:()=>S.roster.filter(p=>S.selected[p.name]&&!S.lateArrivals[p.name]),
  getSelectedAll:()=>S.roster.filter(p=>S.selected[p.name]),
  getCycleMode:i=>['random','balanced','sameclose','mentor','random','balanced','samewide'][i%7],
  getCycleLabel:()=>'',mkRotationSchedule:()=>({teams:[],matches:[],blockInfo:[],rotation:true})};
 vm.createContext(c);vm.runInContext(html.slice(start,end),c);return c;
}
function games(c,r){const t={};r.teams.forEach(x=>t[x.id]=x);return r.matches.map(m=>({m,a:t[m.t1],b:t[m.t2],four:[t[m.t1].p1,t[m.t1].p2,t[m.t2].p1,t[m.t2].p2]}));}
const MODES=['random','balanced','sameclose','samewide','mentor','cycle'];

test('종류별 게임 수와 성별 구성이 정확하다 (모든 팀 구성 방식)',()=>{
 for(const mode of MODES)for(let run=0;run<30;run++){
  const c=setup({pairMode:mode}),r=c.mkKindSchedule(),g=games(c,r);
  assert.equal(r.left,0);assert.equal(g.length,8);
  const count={mix:0,men:0,wom:0};g.forEach(x=>count[x.m.kind]++);
  assert.deepEqual(count,{mix:4,men:3,wom:1});
  for(const x of g){
   if(x.m.kind==='mix')for(const t of [x.a,x.b])assert.deepEqual([t.p1.gender,t.p2.gender].sort(),['남','여']);
   if(x.m.kind==='men')assert.ok(x.four.every(p=>p.gender==='남'));
   if(x.m.kind==='wom')assert.ok(x.four.every(p=>p.gender==='여'));
   assert.equal(new Set(x.four.map(p=>p.name)).size,4);
  }
 }
});
test('한 번에 진행되는 게임에 같은 사람이 두 번 나오지 않고, 코트 수를 넘지 않는다',()=>{
 for(let run=0;run<50;run++){
  const c=setup(),r=c.mkKindSchedule(),by={};
  games(c,r).forEach(x=>{(by[x.m.blockNum]??=[]).push(x);});
  for(const list of Object.values(by)){
   assert.ok(list.length<=2);const names=list.flatMap(x=>x.four.map(p=>p.name));assert.equal(new Set(names).size,names.length);
   assert.deepEqual(list.map(x=>x.m.court).sort(),list.map((_,i)=>i+1));
  }
 }
});
test('체크를 뺀 사람은 그 종류 게임에 나오지 않는다',()=>{
 for(let run=0;run<50;run++){
  const c=setup({kindOff:{mix:{'한성빈':true,'송하은':true},men:{'윤태민':true},wom:{}}}),r=c.mkKindSchedule();
  for(const x of games(c,r)){
   const n=x.four.map(p=>p.name);
   if(x.m.kind==='mix'){assert.ok(!n.includes('한성빈'));assert.ok(!n.includes('송하은'));}
   if(x.m.kind==='men')assert.ok(!n.includes('윤태민'));
  }
 }
});
test('출전 횟수가 고르게 나뉜다 (최다·최소 차이 1 이하)',()=>{
 for(const mode of MODES)for(let run=0;run<30;run++){
  const c=setup({pairMode:mode}),r=c.mkKindSchedule(),cnt={};ROSTER.forEach(p=>cnt[p.name]=0);
  games(c,r).forEach(x=>x.four.forEach(p=>cnt[p.name]++));
  const v=Object.values(cnt);assert.ok(Math.max(...v)-Math.min(...v)<=1,mode+' '+JSON.stringify(cnt));
 }
});
test('사람이 모자라면 이유를 알려 주고, 늦참은 도착 전까지 빠진다',()=>{
 const c=setup({kindN:{mix:1,men:1,wom:1},kindOff:{mix:{},men:{},wom:{'송하은':true,'오서연':true,'임지유':true}}});
 assert.match(c.kindShortage('wom'),/여자 4명 이상/);assert.equal(c.kindShortage('mix'),'');
 assert.equal(c.kindProblems().length,1);
 const z=setup({kindN:{mix:0,men:0,wom:0}});assert.match(z.kindProblems()[0],/한 가지 이상/);
 const l=setup({lateArrivals:{'김도윤':true}}),r=l.mkKindSchedule();
 assert.ok(games(l,r).every(x=>x.four.every(p=>p.name!=='김도윤')));
});
test('늦참 도착 후 남은 종류별 게임 수를 계산한다',()=>{
 const c=setup();
 assert.deepEqual({...c.kindRemaining([{kind:'mix'},{kind:'mix'},{kind:'men'}])},{mix:2,men:2,wom:1});
 assert.equal(c.kindTotal({mix:2,men:2,wom:1}),5);
 const r=c.mkKindSchedule({mix:1,men:0,wom:1});assert.equal(r.matches.length,2);
});
test('게임 순서 선택이 반영된다',()=>{
 const a=setup({kindOrder:'mixfirst'});assert.deepEqual([...a.kindSequence({mix:2,men:1,wom:1})],['mix','mix','men','wom']);
 const b=setup({kindOrder:'menfirst'});assert.deepEqual([...b.kindSequence({mix:2,men:1,wom:1})],['men','wom','mix','mix']);
 const m=setup().kindSequence({mix:4,men:3,wom:1});assert.equal(m.length,8);assert.notEqual(m.slice(0,4).join(),'mix,mix,mix,mix');
});
test('게임 구성이 꺼져 있으면 기존 방식 그대로 짠다',()=>{
 const c=setup({kindOn:false});assert.equal(c.mkSchedule().rotation,true);
});
