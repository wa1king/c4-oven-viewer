(()=>{
'use strict'
const enc=new TextEncoder(),dec=new TextDecoder()
const cfg={"start":"7627438ed7e4efd01908f80f5a83","iterations":600000,"salt":"K0/vsmTDTJZTkXepSeSL4g=="}
const form=document.getElementById('unlock'),field=document.getElementById('pass'),hint=document.getElementById('hint'),go=form.querySelector('button')
if(document.location.protocol!=='https:'&&location.hostname!=='127.0.0.1'){go.disabled=true;hint.textContent='请通过 HTTPS 打开审图台。';return}
function execute(js){const script=document.createElement('script');script.textContent=js;document.head.appendChild(script);script.remove()}
async function container(key,ref){
 const r=await fetch('./data/'+ref+'.bin',{credentials:'omit',referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error('fetch')
 const body=new Uint8Array(await r.arrayBuffer())
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12),additionalData:enc.encode(ref)},key,body.subarray(12))
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function init(meta,key){
 const read=async path=>{
  const ref=meta.paths[path]
  if(!ref)throw Error('未找到资料')
  return container(key,ref)
 }
 const urls={}
 window.C4vault={
  async script(path){
   if(!path.endsWith('.js'))throw Error('类型错误')
   execute(dec.decode(await read(path)))
  },
  async still(name){
   return URL.createObjectURL(new Blob([await read('render/'+name+'.jpg')],{type:'image/jpeg'}))
  },
  preview(name){
   if(!urls[name])urls[name]=read('compare/'+name+'.png').then(b=>URL.createObjectURL(new Blob([b],{type:'image/png'}))).catch(()=>{delete urls[name];throw Error('对照图加载失败')})
   return urls[name]
  }
 }
 const onImages=()=>{
  for(const img of document.querySelectorAll('img[data-c4pic]')){
   let name=img.dataset.c4pic
   img.removeAttribute('data-c4pic')
   window.C4vault.preview(name).then(u=>img.src=u).catch(()=>{img.alt='加载失败，请重新选择视图'})
  }
 }
 new MutationObserver(onImages).observe(document.body,{childList:true,subtree:true})
 const types={pdf:'application/pdf',csv:'text/csv',step:'application/step',json:'application/json',txt:'text/plain',dxf:'application/dxf'}
 let last,archive
 async function file(name){
  const zip=name.split('/')[0].replace(/\.zip$/,'')+'.zip'
  if(last!==zip){last=zip;archive=read(zip).catch(e=>{if(last===zip)last=null;throw e})}
  const blob=new Blob([await archive],{type:'application/zip'})
  if(name===zip)return blob
  const [start,n,method,size,hash]=meta.files[name],src=blob.slice(start,start+n)
  const b=await (method===0?src.arrayBuffer():new Response(src.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
  if(b.byteLength!==size||Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('')!==hash)throw Error('原件校验错误')
  return new Blob([b],{type:types[name.split('.').pop()]||'application/octet-stream'})
 }
 document.addEventListener('click',async e=>{
  const link=e.target.closest('a[href]'),href=link?.getAttribute('href')
  if(!href)return
  const [name,frag]=href.split('#')
  if(!Object.hasOwn(meta.files,name)&&!(Object.hasOwn(meta.paths,name)&&name.endsWith('.zip')))return
  e.preventDefault();e.stopImmediatePropagation()
  const tab=link.target==='_blank'&&name.endsWith('.pdf')?window.open('about:blank','_blank'):null
  if(tab){tab.opener=null;tab.document.body.textContent='正在解密图纸…'}
  const previous=link.textContent
  link.setAttribute('aria-busy','true')
  const busy=document.createElement('span')
  busy.textContent='　解密中…';link.appendChild(busy)
  try{
   const url=URL.createObjectURL(await file(name))
   if(tab)tab.location.replace(url+(frag?'#'+frag:''))
   else{
    const a=document.createElement('a');a.download=name.split('/').pop();a.href=url;document.body.appendChild(a);a.click();a.remove()
   }
   setTimeout(()=>URL.revokeObjectURL(url),240000)
  }catch{tab?.close();alert('读取工程文件失败，请检查网络后重试。')}
  finally{link.removeAttribute('aria-busy');busy.remove()}
 },true)
 document.title=meta.title
 document.getElementById('cover').textContent=meta.css
 document.body.innerHTML=meta.body
 window.C4Tables=meta.tables
 execute(meta.js)
}
form.addEventListener('submit',async e=>{
 e.preventDefault()
 if(go.disabled)return
 go.disabled=true;hint.className='';go.textContent='正在解锁…'
 try{
  if(!crypto.subtle||!globalThis.DecompressionStream)throw Error('browser')
  const p=await crypto.subtle.importKey('raw',enc.encode(field.value.trim()),'PBKDF2',false,['deriveKey'])
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:Uint8Array.from(atob(cfg.salt),s=>s.charCodeAt(0)),iterations:cfg.iterations,hash:'SHA-256'},p,{name:'AES-GCM',length:256},false,['decrypt'])
  const data=JSON.parse(dec.decode(await container(key,cfg.start)))
  field.value='';init(data,key)
 }catch(err){
  go.disabled=false;go.textContent='解锁查看';hint.className='err'
  hint.textContent=err.name==='OperationError'?'口令不正确，或资料已更新。请重试。':err.message==='browser'?'请使用新版 Edge、Chrome 或 Safari。':'加载失败，请检查网络或刷新重试。'
  field.focus();field.select()
 }
})
})()
