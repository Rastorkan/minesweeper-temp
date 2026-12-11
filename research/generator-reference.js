// RogueNoid Minesweeper research core, extracted from lab v0.10 (42afb8b).
// UI-independent reference implementation. No network, storage or credentials.

'use strict';
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
function hexTopology(r){const coords=[];for(let q=-r;q<=r;q++)for(let s=-r;s<=r;s++)if(Math.abs(q+s)<=r)coords.push([q,s]);const map=new Map(coords.map(([q,s],i)=>[`${q},${s}`,i]));const neighbors=coords.map(([q,s])=>DIRS.map(([a,b])=>map.get(`${q+a},${s+b}`)).filter(x=>x!==undefined));return {coords,neighbors,center:map.get('0,0'),n:coords.length,geometry:'hex'};}
function squareTopology(side){const coords=[];for(let y=0;y<side;y++)for(let x=0;x<side;x++)coords.push([x,y]);const neighbors=coords.map(([x,y])=>{const a=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&x+dx>=0&&x+dx<side&&y+dy>=0&&y+dy<side)a.push((y+dy)*side+x+dx);return a;});return {coords,neighbors,center:Math.floor(side/2)*side+Math.floor(side/2),n:coords.length,geometry:'square'};}
function hashSeed(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function rngFor(seed){let a=hashSeed(String(seed));return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=t+Math.imul(t^(t>>>7),61|t)^t;return ((t^(t>>>14))>>>0)/4294967296;};}
function makeLayout(top,m,rng){const forbidden=new Set([top.center,...top.neighbors[top.center]]);const eligible=Array.from({length:top.n},(_,i)=>i).filter(i=>!forbidden.has(i));if(m<0||m>eligible.length)throw Error('Недопустимое число мин');const values=new Int8Array(top.n);for(let i=0;i<m;i++){const j=i+Math.floor(rng()*(eligible.length-i));[eligible[i],eligible[j]]=[eligible[j],eligible[i]];values[eligible[i]]=-1;}for(let i=0;i<top.n;i++)if(values[i]!==-1)values[i]=top.neighbors[i].reduce((s,j)=>s+(values[j]===-1),0);return values;}
// Opens only cells requested by the solver or player; flood expansion is standard Minesweeper.
function flood(top,values,state,start){let newly=0;const todo=[start];for(let k=0;k<todo.length;k++){const i=todo[k];if(state[i]!==0)continue;if(values[i]===-1)return {hit:i,newly};state[i]=1;newly++;if(values[i]===0)for(const j of top.neighbors[i])if(state[j]===0)todo.push(j);}return {hit:-1,newly};}
// The deduction engine gets ONLY revealed clue values, flags, and the total mine count.
// state: 0 unknown, 1 revealed, 2 marked mine. Observation -2 unknown, -1 marked, 0..6 visible clue.
// Enumerate connected frontier components. Collect possible assignments by mine count.
// Abort bounded searches instead of declaring uncertified layouts solvable.
function components(constraints){const by=new Map();for(let i=0;i<constraints.length;i++)for(const v of constraints[i].cells){if(!by.has(v))by.set(v,[]);by.get(v).push(i);}const seen=new Set(),out=[];for(const v of by.keys()){if(seen.has(v))continue;const cells=[v],ids=new Set();seen.add(v);for(let j=0;j<cells.length;j++)for(const id of by.get(cells[j]))if(!ids.has(id)){ids.add(id);for(const u of constraints[id].cells)if(!seen.has(u)){seen.add(u);cells.push(u);}}out.push({cells,cs:[...ids].map(i=>constraints[i])});}return {out,frontier:seen};}
function enumerate(comp,budget){const cells=comp.cells.slice();const degree=v=>comp.cs.reduce((a,c)=>a+c.cells.includes(v),0);cells.sort((a,b)=>degree(b)-degree(a)||a-b);if(cells.length>32)return null;const n=cells.length,idx=new Map(cells.map((v,i)=>[v,i])),cs=comp.cs.map(c=>({k:c.k,left:c.cells.length,sum:0,ix:c.cells.map(v=>idx.get(v))})),links=cells.map((_,i)=>cs.filter(c=>c.ix.includes(i))),groups=new Map();let aborted=false;function dfs(i,count,mask){if(--budget.left<0){aborted=true;return;}if(i===n){const x=groups.get(count);if(x){x.any|=mask;x.all&=mask;}else groups.set(count,{any:mask,all:mask});return;}for(let v=0;v<2;v++){let ok=true;for(const c of links[i]){c.left--;c.sum+=v;if(c.sum>c.k||c.sum+c.left<c.k)ok=false;}if(ok)dfs(i+1,count+v,v?mask|(1n<<BigInt(i)):mask);for(const c of links[i]){c.left++;c.sum-=v;}if(aborted)return;}}dfs(0,0,0n);return aborted||!groups.size?null:{cells,groups};}
function deduce(top,observed,m){const constraints=[],safe=new Set(),mines=new Set();let marked=0,unknown=[];for(let i=0;i<top.n;i++){if(observed[i]===-1)marked++;else if(observed[i]===-2)unknown.push(i);else{let k=observed[i];const cells=[];for(const j of top.neighbors[i]){if(observed[j]===-1)k--;else if(observed[j]===-2)cells.push(j);}if(k<0||k>cells.length)return {invalid:true};if(cells.length)constraints.push({cells,k});}}
const result=tier=>({safe,mines,tier});const found=()=>safe.size||mines.size;const apply=(cells,k)=>{if(k===0)cells.forEach(j=>safe.add(j));else if(k===cells.length)cells.forEach(j=>mines.add(j));};const remaining=m-marked;if(remaining<0||remaining>unknown.length)return {invalid:true};
for(const c of constraints)apply(c.cells,c.k);apply(unknown,remaining);if(found())return result(1);
// Pairwise intersection bounds: includes subset and partially overlapping witnesses.
for(let a=0;a<constraints.length;a++)for(let b=a+1;b<constraints.length;b++){const A=constraints[a],B=constraints[b],common=A.cells.filter(j=>B.cells.includes(j));if(!common.length)continue;const x=A.cells.filter(j=>!B.cells.includes(j)),y=B.cells.filter(j=>!A.cells.includes(j));const lo=Math.max(0,A.k-x.length,B.k-y.length),hi=Math.min(common.length,A.k,B.k);if(lo>hi)return {invalid:true};if(lo===hi){apply(common,lo);apply(x,A.k-lo);apply(y,B.k-lo);}}if(found())return result(2);
const {out,frontier}=components(constraints),free=unknown.filter(i=>!frontier.has(i)),budget={left:80000},parts=[];const collect=(part,counts)=>{let any=0n,all=null;for(const k of counts){const g=part.groups.get(k);any|=g.any;all=all===null?g.all:all&g.all;}if(all===null)return;part.cells.forEach((v,i)=>{const bit=1n<<BigInt(i);if(!(any&bit))safe.add(v);else if(all&bit)mines.add(v);});};
for(const comp of out){const p=enumerate(comp,budget);if(!p)return result(3);parts.push(p);collect(p,p.groups.keys());}if(found())return result(3);
// Global exact cardinality: only component counts compatible with total are allowed.
const sums=(a,b)=>{const s=new Set(),bb=[...b];for(const x of a)for(const y of bb)if(x+y<=remaining)s.add(x+y);return s;};const pre=[new Set([0])],post=Array(parts.length+1);post[parts.length]=new Set([0]);for(let i=0;i<parts.length;i++)pre.push(sums(pre[i],parts[i].groups.keys()));for(let i=parts.length-1;i>=0;i--)post[i]=sums(post[i+1],parts[i].groups.keys());const totals=pre[parts.length];const freeCounts=[...totals].map(t=>remaining-t).filter(k=>k>=0&&k<=free.length);if(!freeCounts.length)return {invalid:true};if(freeCounts.every(k=>k===0))free.forEach(v=>safe.add(v));if(freeCounts.every(k=>k===free.length))free.forEach(v=>mines.add(v));for(let i=0;i<parts.length;i++){const others=sums(pre[i],post[i+1]);const possible=[...parts[i].groups.keys()].filter(k=>[...others].some(t=>remaining-k-t>=0&&remaining-k-t<=free.length));collect(parts[i],possible);}return result(4);}
function certify(top,values,m,lo=0,hi=100){const state=new Uint8Array(top.n),observed=new Int8Array(top.n).fill(-2);let opened=0,rounds=0,tier=1,steps=[0,0,0,0,0],trace=[];const open=i=>{const res=flood(top,values,state,i);if(res.hit!==-1)throw Error('Solver requested a mine');opened+=res.newly;for(let j=0;j<top.n;j++)if(state[j]===1)observed[j]=values[j];};open(top.center);const island=opened,pct=100*island/(top.n-m);if(pct<lo||pct>hi)return null;while(opened<top.n-m){const r=deduce(top,observed,m);if(r.invalid||(!r.safe.size&&!r.mines.size))return null;const before=top.n-m-opened,unknown=observed.reduce((n,v)=>n+(v===-2),0),frontier=observed.reduce((n,v,i)=>n+(v===-2&&top.neighbors[i].some(j=>observed[j]>=0)),0);trace.push({method:r.tier,before,unknown,frontier,explicit:r.safe.size+r.mines.size,safe:r.safe.size,mines:r.mines.size});rounds++;tier=Math.max(tier,r.tier);steps[r.tier]++;for(const j of r.mines){if(r.safe.has(j)||values[j]!==-1)throw Error('Invalid mine deduction');if(state[j]===0){state[j]=2;observed[j]=-1;}}for(const j of r.safe)if(state[j]===0)open(j);if(rounds>top.n)throw Error('Solver did not converge');}const p={island,pct,rounds,tier,steps,trace};p.rating=gradeProof(p);return p;}

const GRADES=['Любая','Easy','Medium · поиск','Medium · логика','Hard · логика'];
// Experimental rating, not a human-validated difficulty scale.
function gradeProof(p){const t=p.trace,meaningful=t.filter(x=>x.method>1&&x.before>=6&&x.unknown>=10),local=meaningful.filter(x=>x.method===2||x.method===3),deep=meaningful.filter(x=>x.method===3),global=meaningful.filter(x=>x.method===4),scarce=t.filter(x=>x.method===1&&x.before>=6&&x.explicit<=2&&x.frontier>=5).length;let grade=1;if(local.length>=3||(deep.length>=1&&meaningful.length>=2))grade=4;else if(local.length>=1||global.length>=2)grade=3;else if(scarce>=4&&p.pct<=65)grade=2;return {grade,scarce,meaningful:meaningful.length,local:local.length,deep:deep.length,global:global.length};}
function matchesGrade(p,g){return g===0||p.rating.grade===g;}


function challengeScore(p,n,m){const t=p.trace,hidden=n-m-p.island,meaningful=t.filter(x=>x.method>1&&x.before>=Math.max(6,Math.ceil((n-m)*.10))&&x.unknown>=10);let score=0;for(const x of meaningful){const weight=x.method===3?28:x.method===2?18:10;score+=weight*(.6+.4*x.before/(n-m))*(1+1/Math.sqrt(Math.max(1,x.explicit)));}return score+Math.min(20,p.rating.scarce*1.3)+Math.min(12,hidden/(n-m)*15)+Math.min(8,p.rounds*.22);}
function challengeSearch(top,rng,scoreFn=challengeScore){const forbidden=new Set([top.center,...top.neighbors[top.center]]),eligible=Array.from({length:top.n},(_,i)=>i).filter(i=>!forbidden.has(i)),max=eligible.length,low=Math.min(max,Math.max(1,Math.round(top.n*.10))),high=Math.min(max,Math.max(low,Math.round(top.n*.38)));let best=null,tries=0,accepted=0,elite=[],per=new Map();function pick(a){return a[Math.floor(rng()*a.length)]}function mutate(parent){const v=Int8Array.from(parent.values);let m=parent.m;const swaps=rng()<.8?1:2+Math.floor(rng()*3);for(let k=0;k<swaps;k++){const a=eligible.filter(i=>v[i]===-1),b=eligible.filter(i=>v[i]!==-1);if(!a.length||!b.length)break;const choice=rng();if(choice<.12&&m<high){v[pick(b)]=-1;m++;}else if(choice<.24&&m>low){v[pick(a)]=0;m--;}else{v[pick(a)]=0;v[pick(b)]=-1;}}for(let i=0;i<v.length;i++)if(v[i]!==-1)v[i]=top.neighbors[i].reduce((s,j)=>s+(v[j]===-1),0);return {values:v,m};}return {step(){tries++;let candidate;if(elite.length&&rng()<.72){const pool=rng()<.45?[...per.values()]:elite;candidate=mutate(pick(pool));}else{const m=low+Math.floor(rng()*(high-low+1));candidate={m,values:makeLayout(top,m,rng)};}const {m,values}=candidate,p=certify(top,values,m);if(!p)return;accepted++;const score=scoreFn(p,top.n,m),key=Array.from(values).map(x=>x===-1?'1':'0').join(''),item={m,values,proof:p,score,key};if(!best||score>best.score)best=item;if(!per.has(m)||score>per.get(m).score)per.set(m,item);if(!elite.some(x=>x.key===key)){elite.push(item);elite.sort((a,b)=>b.score-a.score);elite.length=Math.min(elite.length,16);}},get best(){return best},get tries(){return tries},get accepted(){return accepted},low,high};}

function chordTargets(top,values,state,i){if(state[i]!==1||values[i]<=0)return [];const adj=top.neighbors[i];return adj.filter(j=>state[j]===2).length===values[i]?adj.filter(j=>state[j]===0):[];}


// Research objective used to reproduce SBM-1 and SBM-2.
// Experimental heuristic, not a calibrated human difficulty rating.
function sbmScore(p,n,m){
 const h=n-m-p.island;
 if(h<25)return -100+(h-25);
 let s=0;
 for(const x of p.trace){
  if(x.method!==2&&x.method!==3)continue;
  const q=1-x.before/h;
  if(x.before<10)continue;
  const w=x.method===3?28:13;
  const center=Math.max(0,1-Math.abs(q-.50)/.5);
  s+=w*(.15+2*center);
  if(q>=.25&&q<=.75)s+=18;
  if(q<.25&&x.method===3)s-=18;
 }
 return s;
}

const REFERENCE_BOARDS=[
  {
    "id": "SBM-1",
    "seed": "bounded-mid-a",
    "m": 16,
    "mines": [
      7,
      10,
      15,
      16,
      27,
      28,
      30,
      32,
      33,
      36,
      37,
      48,
      52,
      62,
      69,
      74
    ],
    "accepted": 5403
  },
  {
    "id": "SBM-2",
    "seed": "bounded-mid-b",
    "m": 19,
    "mines": [
      1,
      7,
      9,
      12,
      15,
      28,
      33,
      38,
      50,
      53,
      57,
      61,
      64,
      66,
      67,
      75,
      80,
      87,
      88
    ],
    "accepted": 5062
  }
];
function searchSBM(top,seed,attempts=8000){
 if(!Number.isInteger(attempts)||attempts<1)throw Error('Invalid attempt count');
 const search=challengeSearch(top,rngFor(seed),sbmScore);
 for(let i=0;i<attempts;i++)search.step();
 return {best:search.best,tries:search.tries,accepted:search.accepted,low:search.low,high:search.high};
}
function referenceBoard(id){
 const b=REFERENCE_BOARDS.find(x=>x.id===id);
 if(!b)throw Error('Unknown reference board');
 const top=hexTopology(5),values=new Int8Array(top.n);
 for(const k of b.mines)values[k]=-1;
 for(let k=0;k<top.n;k++)if(values[k]!==-1)values[k]=top.neighbors[k].reduce((n,j)=>n+(values[j]===-1),0);
 return {id:b.id,seed:b.seed,m:b.m,top,values,proof:certify(top,values,b.m)};
}
const api={hexTopology,squareTopology,rngFor,makeLayout,flood,deduce,certify,gradeProof,challengeScore,challengeSearch,sbmScore,searchSBM,referenceBoard};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.RogueNoidResearch=api;
