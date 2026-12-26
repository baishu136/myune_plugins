/* Android adaptation of https://github.com/GaBoron/SPW-Lyrics
 * MatchEngine gates, source selection and provider mapping adapted for Myune, 2026-12-26.
MIT License

Copyright (c) 2026 GaBoron

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

 */

const sources = ['网易云', '酷狗', 'QQ 音乐', 'LRCLIB'];
const clean = s => String(s || '').slice(0, 120).replace(/^未知(专辑|歌手|艺术家).*$/, '').trim();
const compact = s => clean(s).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const version = s => (clean(s).toLowerCase().match(/\b(live|remix|cover|instrumental|acoustic|demo|remaster(?:ed)?)\b|现场|伴奏|翻唱/g) || []).sort().join();
function similarity(a,b) {
  a=compact(a); b=compact(b);
  if(!a || !b) return null;
  if(a===b) return 1;
  const d=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    let prev=d[0]; d[0]=i;
    for(let j=1;j<=b.length;j++) {
      const old=d[j];
      d[j]=Math.min(old+1,d[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));
      prev=old;
    }
  }
  return 1-d[b.length]/Math.max(a.length,b.length);
}
function rank(song,c) {
  const t=similarity(song.title,c.title)||0, a=similarity(song.artist,c.artist), b=similarity(song.album,c.album);
  const ms=Math.abs(song.durationMs-c.ms);
  const d=!song.durationMs || !c.ms ? null : ms<=1500?1:ms<=3000?.85:ms<=5000?.60:ms<=8000?.30:0;
  const parts=[[t,.55],[a,.30],[b,.10],[d,.20]].filter(pair=>pair[0]!=null);
  const score=parts.reduce((s,p)=>s+p[0]*p[1],0)/parts.reduce((s,p)=>s+p[1],0);
  const pass=(d==null || d>=.60) && version(song.title)===version(c.title) &&
    ((t>=.84 && a>=.72 && score>=.80) || (t>=.90 && b>=.78 && score>=.82) ||
     (t>=.78 && a>=.88 && b>=.82 && score>=.80));
  return {...c,score,pass};
}
const enc=encodeURIComponent;
const musicu=(module,method,param)=>'https://u.y.qq.com/cgi-bin/musicu.fcg?format=json&data='+
  enc(JSON.stringify({comm:{ct:19,cv:1873,uin:'0'},req_0:{module,method,param}}));
async function search(get,source,q) {
  let rows;
  if(source==='网易云') {
    const r=await get('https://music.163.com/api/search/get/?type=1&limit=8&s='+enc(q));
    rows=(r.result?.songs||[]).map(x=>[x.id,x.name,(x.artists||x.ar||[]).map(a=>a.name).join('/'),(x.album||x.al)?.name,x.duration||x.dt]);
  } else if(source==='酷狗') {
    const r=await get('https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword='+enc(q));
    rows=(r.candidates||[]).filter(x=>x.accesskey).map(x=>[x.id,x.song,x.singer,x.album,x.duration,x.accesskey]);
  } else if(source==='QQ 音乐') {
    const r=await get(musicu('music.search.SearchCgiService','DoSearchForQQMusicDesktop',
      {grp:1,num_per_page:8,page_num:1,query:q,search_type:0})).catch(()=>({}));
    let list=r.req_0?.data?.body?.song?.list;
    if(!list?.length) list=(await get('https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?format=json&key='+enc(q))).data?.song?.itemlist;
    rows=(list||[]).filter(x=>x.mid).map(x=>[x.id,x.name,Array.isArray(x.singer)?x.singer.map(a=>a.name).join('/'):x.singer,x.album?.name,x.interval*1000,x.mid]);
  } else {
    const r=await get('https://lrclib.net/api/v2/search?q='+enc(q));
    rows=r.filter(x=>x.hasSyncedLyrics!==false).map(x=>[x.id,x.trackName||x.name,x.artistName,x.albumName,x.duration*1000]);
  }
  return rows.slice(0,10).filter(x=>x[0] && clean(x[1])).map(([id,title,artist,album,ms,key])=>
    ({source,id:clean(id),title:clean(title),artist:clean(artist),album:clean(album),ms:Number(ms)||0,key:clean(key)}));
}
async function download(get,decode,c,lang) {
  const id=enc(c.id);
  if(c.source==='网易云') {
    const query='?id='+id+'&lv=-1&tv=-1&rv=-1&yv=-1&ytv=-1&yrv=-1';
    let r=await get('https://music.163.com/api/song/lyric/v1'+query).catch(()=>({}));
    if(!r.yrc?.lyric && !r.lrc?.lyric) r=await get('https://music.163.com/api/song/lyric'+query);
    const alt=lang==='音译' ? (r.yromalrc||r.romalrc) : null;
    return decode('netease',{yrc:r.yrc,lrc:r.lrc,ytlrc:alt||r.ytlrc,tlyric:alt||r.tlyric});
  }
  if(c.source==='酷狗') {
    const base='https://lyrics.kugou.com/download?ver=1&charset=utf8&id='+id+'&accesskey='+enc(c.key)+'&fmt=';
    const words=await get(base+'krc').then(x=>decode('krc',x)).catch(()=>null);
    return words?.lrc ? words : decode('kugouLrc',await get(base+'lrc'));
  }
  if(c.source==='QQ 音乐') {
    const r=await get(musicu('music.musichallSong.PlayLyricInfo','GetPlayLyricInfo',
      {songId:Number(c.id),songMid:c.key,qrc:1,crypt:1,trans:1,roma:1})).catch(()=>({}));
    const data=r.req_0?.data;
    if(data?.lyric) {
      const out=await decode('qq',{...data,trans:lang==='音译' && data.roma || data.trans});
      if(out.lrc) return out;
    }
    return decode('qqLrc',await get('https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?format=json&songmid='+enc(c.key)+'&musicid='+id));
  }
  const r=await get('https://lrclib.net/api/get/'+id);
  return {lrc:r.syncedLyrics||'',translation:'',timed:false};
}
function shift(text,ms) {
  return (text||'').replace(/([\[<])(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?([\]>])/g,(_,l,m,s,f,r)=>{
    const t=Math.max(0,(+m*60 + +s)*1000 + Number((f||'').padEnd(3,'0')) + ms);
    return l+String(Math.floor(t/60000)).padStart(2,'0')+':'+String(Math.floor(t/1000)%60).padStart(2,'0')+'.'+String(t%1000).padStart(3,'0')+r;
  });
}

globalThis.myunePlugin=async (event,api)=>{
  if(event.type==='lifecycle.enable') return null;
  const song=event.type==='lyrics.resolve'?event.data:event.playback?.song;
  const call=(name,args)=>api.request(name,args);
  const deadline=Date.now()+8300;
  async function get(url){
    const left=deadline-Date.now();
    if(left<550) throw Error('查询超时');
    const result=await call('network.fetch',{url,timeoutMs:Math.min(left,2100)});
    if(result.status!==200) throw Error('来源暂不可用');
    return JSON.parse(result.body);
  }
  const decode=(format,data)=>call('lyrics.decode',{format,data});
  const saved=await call('storage.get',{key:'settings'});
  const state={
    source:sources.includes(saved?.source)?saved.source:'自动',
    lang:['音译','不显示'].includes(saved?.lang)?saved.lang:'翻译',
    mode:saved?.mode==='来源优先'?'来源优先':'逐字优先',
    songs:saved?.songs && typeof saved.songs==='object' && !Array.isArray(saved.songs)?saved.songs:{}
  };
  const chosen=song && state.songs[song.id] || {delay:0};
  const order=state.source==='自动'?sources:[state.source,...sources.filter(x=>x!==state.source)];
  const query=song?[clean(song.title),clean(song.artist)].filter(Boolean).join(' '):'';
  const read=c=>download(get,decode,c,state.lang).catch(()=>null);
  const valid=x=>x && x.lrc && x.lrc.length<=47000 && /\[\d{1,2}:\d{2}/.test(x.lrc);
  const output=x=>({lrc:shift(x.lrc,chosen.delay),translation:state.lang==='不显示'?'':shift(x.translation,chosen.delay)});
  if(event.type==='lyrics.resolve'){
    if(!query || chosen.disabled) return null;
    if(chosen.track) {
      const result=await read(chosen.track);
      if(valid(result)) return output(result);
    }
    let best=null;
    for(const source of order) {
      if(Date.now()>deadline-500) break;
      const matches=(await search(get,source,query).catch(()=>[])).map(c=>rank(song,c))
        .filter(c=>c.pass).sort((a,b)=>b.score-a.score);
      const c=matches[0];
      if(!c) continue;
      const conflict=matches.find(other=>compact(other.artist)!==compact(c.artist) ||
        (c.ms && other.ms && Math.abs(c.ms-other.ms)>3000 && compact(c.album)!==compact(other.album)));
      if(conflict && c.score-conflict.score<.04) continue;
      const result=await read(c);
      if(!valid(result)) continue;
      if(result.timed || state.mode==='来源优先') return output(result);
      if(!best) best=result;
    }
    return best ? output(best) : null;
  }
  const text=(text,style)=>({type:'text',text,style});
  const btn=(text,action,data)=>({type:'button',text,action,data});
  const item=(title,subtitle,action,data)=>({type:'item',text:title.slice(0,80),subtitle:subtitle.slice(0,200),action,data});
  const view=(...children)=>({view:{type:'column',children}});
  const id=event.data?.id, value=event.data?.value;
  const key=song?.id;
  const choices={source:['自动',...sources],lang:['翻译','音译','不显示'],mode:['逐字优先','来源优先']};
  const choice=(text,action)=>({type:'choice',text,action,options:choices[action],value:state[action]});
  const detail=c=>[c.source,c.artist,c.album,c.ms?Math.round(c.ms/1000)+' 秒':''].filter(Boolean).join(' · ');
  const save=async()=>{
    await call('storage.set',{key:'settings',value:state});
    await call('lyrics.refresh',{});
  };
  let notice='';
  if(event.type==='ui.action') {
    const ref=value?.data||value;
    if(ref?.key && ref.key!==key) notice='当前歌曲已改变，请重新选择';
    else if(id==='refresh') {
      await call('lyrics.refresh',{});
      notice='正在刷新歌词';
    } else if(['query','find','filter'].includes(id) && song){
      const q=id==='query'?value.query:(ref?.q||query);
      const candidates=[],seen=new Set();
      const selected=id==='filter'?value.value:value?.filter;
      const filter=sources.includes(selected)?selected:null;
      for(const s of filter?[filter]:order) {
        const found=await search(get,s,q).catch(()=>[]);
        const distinct=found.filter(c=>{
          const id=c.source+':'+c.id;
          if(seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        candidates.push(...distinct.map(c=>rank(song,c)).sort((a,b)=>b.score-a.score).slice(0,filter?10:4));
      }
      return view(btn('返回歌词设置','back'),text(q,'title'),
        {type:'choice',text:'筛选',action:'filter',data:{key,q},value:filter||'全部',options:['全部',...sources]},
        ...(!candidates.length?[text('没有同步歌词候选，请尝试其他关键词')]:
          candidates.sort((a,b)=>b.score-a.score).map(c=>item(c.title,detail(c),'preview',{key,c,q,filter}))));
    } else if(id==='preview'){
      const x=await read(value.c);
      const back=btn('返回搜索结果','find',{key,q:value.q,filter:value.filter});
      if(!valid(x)) return view(text('此候选暂无可用的同步歌词'),back,btn('返回歌词设置','back'));
      return view(text(value.c.title,'title'),text((x.timed?'逐字':'逐行')+' · '+detail(value.c),'muted'),
        text(x.lrc.replace(/<\d+:\d+\.\d+>/g,'').split('\n').filter(Boolean).slice(0,8).join('\n').slice(0,1400)),
        btn('应用到当前歌曲','choose',{key,c:value.c}),back);
    } else if(['choose','delay','reset','skip'].includes(id) && song) {
      if(id==='choose') {
        const {pass,score,...binding}=value.c;
        chosen.track=binding;
        chosen.disabled=false;
      }
      if(id==='delay') chosen.delay=Math.min(10000,Math.max(-10000,chosen.delay+100*value.value));
      if(id==='skip') chosen.disabled=!value.value;
      if(event.playback.song.id!==(await call('playback.get')).song?.id) return view(text('歌曲已切换'),btn('返回','back'));
      delete state.songs[key];
      if(id!=='reset') state.songs[key]=chosen;
      else {delete chosen.track;chosen.delay=0;chosen.disabled=false;}
      while(encodeURIComponent(JSON.stringify(state)).replace(/%../g,'x').length>15000)
        delete state.songs[Object.keys(state.songs)[0]];
      await save();
    } else if(choices[id]?.includes(value?.value)) {
      state[id]=value.value;
      await save();
    }
  }
  return view(...(notice?[text(notice)]:[]),
    ...(song?[
      item(clean(song.title),chosen.track?detail(chosen.track):clean(song.artist)+' · 自动匹配','find',{key}),
      {type:'search',text:'搜索歌名或歌手',action:'query',data:{key}},
      {type:'stepper',text:'偏移 '+(chosen.delay>0?'+':'')+chosen.delay+' ms',action:'delay',data:{key}},
      {type:'toggle',text:'此曲使用 SPW',action:'skip',value:!chosen.disabled,data:{key}},
      ...(chosen.delay||chosen.track||chosen.disabled?[btn('重置此曲','reset',{key})]:[]),
    ]:[text('播放歌曲后可手动匹配','muted')]),
    choice('首选来源','source'),choice('匹配策略','mode'),choice('副行','lang'),
    ...(song?[btn('刷新当前歌词','refresh')]:[]));
};
