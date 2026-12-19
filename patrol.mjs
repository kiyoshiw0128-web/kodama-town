// 読み取り専用。管理鍵を設定しないこと。
const {TOWN_ORIGIN,PATROL_KEY}=process.env
const url=new URL(TOWN_ORIGIN)
if(url.protocol!=='https:'||url.origin!==TOWN_ORIGIN||!PATROL_KEY||PATROL_KEY.length<32)throw Error('TOWN_ORIGIN と PATROL_KEY を確認してください')
const response=await fetch(url.origin+'/api/admin',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:url.origin,Authorization:'Bearer '+PATROL_KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'list'})})
if(!response.ok)throw Error('巡回失敗 '+response.status)
const {rows}=await response.json()
const queue=rows.filter(p=>!p.hidden&&(!p.reviewed||p.lastReport>p.reviewed)).map(({id,question,text,reasons,expiry})=>({id,question,text,reasons,expiry}))
console.log(JSON.stringify({untrustedPosts:queue}))
