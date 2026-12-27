// Начальная разница светлоты от 0.06 до 0.30. Чем больше, тем легче старт.
const INITIAL_GAP = 0.2188
// Скорость усложнения. 1 — обычная, 0.5 — вдвое медленнее, 2 — вдвое быстрее.
const DIFFICULTY_SPEED = 2
const MIN_GAP = 0.03

function sz(s){return 2 + Math.floor((Math.sqrt(8*s + 1) - 1)/2)}
function gap(s){
  const start=Math.max(MIN_GAP,Math.min(0.30,INITIAL_GAP))
  return MIN_GAP+(start-MIN_GAP)*Math.exp(-s*Math.max(0,DIFFICULTY_SPEED)/10)
}
function linear(L,C,h){
  const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180)
  const l=(L+.3963377774*a+.2158037573*b)**3
  const m=(L-.1055613458*a-.0638541728*b)**3
  const s=(L-.0894841775*a-1.291485548*b)**3
  return [
    4.0767416621*l-3.3077115913*m+.2309699292*s,
    -1.2684380046*l+2.6097574011*m-.3413193965*s,
    -.0041960863*l-.7034186147*m+1.707614701*s]
}
function bytes(rgb){
  return rgb.map(x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)))
}
function light(rgb){
  const [r,g,b]=rgb.map(y=>y/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  return .2104542553*l+.793617785*m-.0040720468*s
}
function pair(score,h,sign,prior=null){
  if(score===0){h=2;sign=1}
  const L=prior?prior.target:(score===0?.60:.66), c0=prior?prior.C:.14
  if(prior){h=prior.h; sign=-prior.sign}
  for(let step=0;step<5;step++){
    const target=L+sign*(gap(score)+step*.001)
    let C=c0,raw
    do {
      raw=[linear(L,C,h),linear(target,C,h)]
      if(raw.every(row=>row.every(x=>x>=0&&x<=1)))break
      C=Math.max(0,C-.005)
    } while(true)
    const rgb=raw.map(bytes)
    const actual=Math.abs(light(rgb[1])-light(rgb[0]))
    if(actual>=MIN_GAP)return {colors:rgb.map(x=>'rgb('+x.join(',')+')'),actual,C,h,sign,target,step}
  }
  if(prior)return {colors:[...prior.colors].reverse(),actual:prior.actual,C:c0,h,sign,target:.66,step:5}
  return pair(score,330,1)
}

const $=id=>document.getElementById(id)
const key='color-test:records:v1'
const random=n=>Math.floor(Math.random()*n)
const pick=a=>a[random(a.length)]
let ctx,sound=true,playing=false,frame,score,misses,end,n,historyCells,used,last,colors,hue,target,focusIndex,serial=0
let memory=false,records=[]
function offline(){memory=true;$('warning').hidden=false}
function read(){
 if(memory)return
 let data
 try{data=localStorage.getItem(key)}catch{offline();return}
 try{
  const rows=JSON.parse(data)
  records=Array.isArray(rows)?rows.filter(r=>r&&[r.score,r.misses].every(x=>Number.isSafeInteger(x)&&x>=0)&&typeof r.finishedAt==='string'&&Number.isFinite(Date.parse(r.finishedAt))):[]
 }catch{records=[]}
 sort()
}
function sort(){
 records.sort((a,b)=>b.score-a.score||a.misses-b.misses||Date.parse(a.finishedAt)-Date.parse(b.finishedAt))
 records=records.slice(0,10)
}
function best(){ $('best').textContent=records.length?'Рекорд · '+records[0].score:'Рекорды' }
read();best()
$('records').onclick=()=>{
 read();best()
 const list=$('list')
 list.replaceChildren()
 if(!records.length)list.textContent='Пока нет результатов'
 records.forEach((r,i)=>{
  const row=document.createElement('div')
  for(const [j,text] of [i+1+'. '+new Date(r.finishedAt).toLocaleDateString('ru-RU'),'Промахи '+r.misses,r.score+' очк.'].entries()){
   const cell=document.createElement(j===2?'b':'span')
   cell.textContent=text;row.append(cell)
  }
  list.append(row)
 })
 document.querySelector('dialog').showModal()
}
function unlock(){
 if(!sound)return
 try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}
}
function beep(hit){
 if(!sound||!ctx)return
 const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime,d=hit?.105:.15
 osc.type=hit?'sine':'triangle'
 osc.frequency.setValueAtTime(hit?650:210,t)
 osc.frequency.exponentialRampToValueAtTime(hit?1100:86,t+d*.7)
 gain.gain.setValueAtTime(0,t)
 gain.gain.linearRampToValueAtTime(.14,t+.006)
 gain.gain.exponentialRampToValueAtTime(.0001,t+d)
 osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+d)
}
$('sound').onclick=()=>{
 sound=!sound;$('sound').setAttribute('aria-pressed',String(sound));unlock()
}
function nextBoard(keyboard=false){
 const size=sz(score),round=score+1
 if(size!==n){n=size;historyCells=[]}
 const prev=historyCells.at(-1),cells=Array.from({length:n*n},(_,i)=>i)
 let trick=''
 if(n>=4&&prev!==undefined&&round-last>3&&used.size<3){
  let pool=['echo','edge','step','flip'].filter(t=>!used.has(t)&&(t!=='edge'||n>=6)&&(t!=='echo'||prev!==historyCells.at(-2)))
  if(pool.length&&Math.random()<.15){trick=pick(pool);used.add(trick);last=round}
 }
 const row=i=>Math.floor(i/n),col=i=>i%n
 if(trick==='echo')target=prev
 else if(trick==='edge')target=pick(cells.filter(i=>i!==prev&&(row(i)===0||row(i)===n-1||col(i)===0||col(i)===n-1)))
 else if(trick==='step')target=pick(cells.filter(i=>Math.abs(row(i)-row(prev))+Math.abs(col(i)-col(prev))===1))
 else if(trick==='flip')target=pick(cells.filter(i=>i!==prev))
 else target=pick(cells)
 historyCells.push(target)
 if(trick!=='flip')hue=score?(hue+60+random(241))%360:2
 colors=pair(score,hue,random(2)?1:-1,trick==='flip'?colors:null)
 const board=$('board'),id=++serial
 board.style.setProperty('--n',n)
 board.style.setProperty('--gap',Math.max(2,Math.min(6,Math.floor(24/n)))+'px')
 const frag=document.createDocumentFragment()
 cells.forEach(i=>{
  const b=document.createElement('button')
  b.style.backgroundColor=colors.colors[Number(i===target)]
  b.setAttribute('aria-label','Строка '+(row(i)+1)+', столбец '+(col(i)+1))
  b.tabIndex=i===focusIndex?0:-1
  b.onclick=e=>{if(id===serial)choose(i,b,e.detail===0)}
  frag.append(b)
 })
 board.replaceChildren(frag)
 if(keyboard)board.children[focusIndex].focus({preventScroll:true})
}
function flash(el,frames,duration){
 if(el.animate)el.animate(frames,{duration,easing:'ease-out'})
}
function choose(i,button,keyboard){
 if(!playing)return
 if(performance.now()>=end)return finish()
 const hit=i===target
 beep(hit)
 if(hit){
  $('points').textContent=++score
  flash($('points'),[{transform:'scale(1.4)',color:'#ff80b7'},{transform:'scale(1)',color:'#fff'}],180)
  focusIndex=i;nextBoard(keyboard)
 }else{
  misses++;end-=3000
  flash(button,[{boxShadow:'inset 0 0 0 4px #ff315d'},{boxShadow:'inset 0 0 0 4px transparent'}],320)
  flash($('loss'),[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(18px)'}],560)
  update()
 }
}
$('board').onkeydown=e=>{
 if(!playing)return
 if(e.repeat&&['Enter',' '].includes(e.key)){e.preventDefault();return}
 const i=Array.from($('board').children).indexOf(e.target)
 const j=({ArrowUp:i-n,ArrowDown:i+n,ArrowLeft:i-1,ArrowRight:i+1})[e.key]
 if(j===undefined)return
 e.preventDefault()
 if(j<0||j>=n*n||Math.abs(j-i)===1&&Math.floor(i/n)!==Math.floor(j/n))return
 for(const cell of $('board').children)cell.tabIndex=-1
 focusIndex=j
 $('board').children[j].tabIndex=0;$('board').children[j].focus()
}
function update(){
 const ms=Math.max(0,end-performance.now())
 $('seconds').textContent=Math.ceil(ms/1000)
 $('bar').style.width=ms/600+'%'
 if(!ms)finish()
}
function tick(){if(playing)update();if(playing)frame=requestAnimationFrame(tick)}
document.addEventListener('visibilitychange',()=>{if(playing)update()})
function finish(){
 if(!playing)return
 playing=false;cancelAnimationFrame(frame)
 read()
 const high=score>(records[0]?.score||0)
 records.push({score,misses,finishedAt:new Date().toISOString()})
 sort()
 if(!memory)try{localStorage.setItem(key,JSON.stringify(records))}catch{offline()}
 best()
 $('game').hidden=$('hud').hidden=$('rules').hidden=true
 $('home').hidden=$('result').hidden=false
 document.querySelector('.art').style.display='none'
 document.querySelector('h1').textContent=high?'Новый рекорд!':'Время вышло'
 $('total').textContent=score+' '+(score%100>=11&&score%100<=14?'очков':score%10===1?'очко':[2,3,4].includes(score%10)?'очка':'очков')
 $('stats').textContent='Промахи · '+misses
 $('start').textContent='Ещё раз'
 $('start').focus({preventScroll:true})
}
$('start').onclick=e=>{
 if(playing)return
 unlock()
 score=misses=n=focusIndex=0
 used=new Set();last=-Infinity
 $('home').hidden=true
 $('game').hidden=$('hud').hidden=false
 $('points').textContent=0
 nextBoard(e.detail===0)
 playing=true;end=performance.now()+60000;tick()
}
