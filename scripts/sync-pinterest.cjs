const fs=require('node:fs'),path=require('node:path');
const BASE='https://lipatov-potolki-chelny.ru';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function sync(payload,root='.'){
 if(payload.version!==1||!Array.isArray(payload.items))throw Error('Unexpected queue format');
 const catalog=JSON.parse(fs.readFileSync(path.join(root,'pinterest/catalog.json'),'utf8'));
 const cache=path.join(root,'pinterest/pins.json');
 const previous=fs.existsSync(cache)?JSON.parse(fs.readFileSync(cache,'utf8')):[];
 const merged=new Map(previous.map(p=>[p.id,p]));
 for(const p of payload.items){
  if(!/^pexels-\d+$/.test(p.id||''))throw Error('Invalid pin ID');
  const id=p.id.slice(7),source=catalog.find(x=>x.id===id);
  if(!source||source.reviewedNoPeople!==true||source.reviewedNoWatermark!==true||source.attributionRequired!==false)throw Error('Unreviewed image');
  if(p.imageUrl!==source.imageUrl||p.link!==`${BASE}/pinterest/ideas/${id}.html`)throw Error('Unexpected image or destination URL');
  for(const [key,limit] of [['title',100],['description',500]])if(typeof p[key]!=='string'||!p[key].trim()||p[key].length>limit||/https?:\/\/|www\.|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i.test(p[key]))throw Error('Invalid '+key);
  if(!Number.isFinite(Date.parse(p.publishedAt)))throw Error('Invalid publication date');
  if(!merged.has(p.id))merged.set(p.id,p);
 }
 const pins=[...merged.values()].sort((a,b)=>a.publishedAt.localeCompare(b.publishedAt));
 const pages=path.join(root,'pinterest/ideas');fs.mkdirSync(pages,{recursive:true});
 const items=pins.slice(-200).map(p=>{
  const id=p.id.slice(7),length=fs.statSync(path.join(root,`pinterest/images/${id}.jpg`)).size;
  return `<item><title>${esc(p.title)}</title><description>${esc(p.description)}</description><link>${esc(p.link)}</link><guid isPermaLink="false">${p.id}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><enclosure url="${esc(p.imageUrl)}" type="image/jpeg" length="${length}"/></item>`;
 });
 for(const p of pins){
  const [title,desc,img,link]=[p.title,p.description,p.imageUrl,p.link].map(esc);
  const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${link}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:image" content="${img}"><style>body{font:18px/1.65 system-ui;max-width:900px;margin:40px auto;padding:0 20px;color:#222;background:#faf8f5}img{width:100%;border-radius:16px}a{color:#784522}</style><main><a href="/">Андрей Липатов · Натяжные потолки</a><h1>${title}</h1><img src="${img}" alt="${title}"><p>${desc}</p><p>Идея для интерьера. Фотография служит иллюстрацией и не является примером выполненного нами монтажа.</p><a href="/">Обсудить потолок в Набережных Челнах →</a></main></html>`;
  fs.writeFileSync(path.join(pages,p.id.slice(7)+'.html'),html);
 }
 fs.writeFileSync(cache,JSON.stringify(pins,null,2)+'\n');
 fs.writeFileSync(path.join(root,'feed.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Натяжные потолки — Андрей Липатов</title><link>${BASE}</link><description>Идеи потолков и освещения для интерьера. Набережные Челны.</description><language>ru-RU</language><atom:link href="${BASE}/feed.xml" rel="self" type="application/rss+xml"/>\n${items.join('\n')}\n</channel></rss>\n`);
 console.log(`RSS: ${pins.length} pins; new: ${pins.length-previous.length}; exhausted: ${!!payload.exhausted}`);return pins;
}
module.exports={sync};
if(require.main===module)sync(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
