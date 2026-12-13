(()=>{'use strict';
const $=x=>document.getElementById(x),p=$('pool'),n=$('result'),b=$('claim'),a=$('receipt');
const f=x=>new Intl.NumberFormat('en-US',{maximumFractionDigits:9}).format(x/1e9)+' test SOL';
let busy=false;
fetch('/api/faucet',{cache:'no-store'}).then(r=>r.json()).then(j=>{
 if(j.source)$('source').textContent=j.source;
 p.textContent=typeof j.balance==='number'?'Available: '+f(j.balance)+(j.balance<50005000?' (not enough for the grant and fee).':'.'):'Unable to verify Devnet balance.';
}).catch(()=>p.textContent='Unable to verify Devnet balance.');
async function doAction(action){if(busy)return;busy=true;b.hidden=true;a.hidden=true;$('check').disabled=true;n.textContent='Checking Devnet…';
 try{
 const r=await fetch('/api/faucet',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code:$('code').value.trim()})});
 const j=await r.json();if(!r.ok)throw Error(j.error||'Unavailable.');
 n.textContent=j.state==='ready'?'Approved receiver: '+j.recipient+'. Grant: '+f(j.amount):j.state==='finalized'?'Claim finalized on Devnet.':j.state==='review'?'Unable to verify the existing claim. Do not send again.':'Claim pending. Check status, do not send again.';
 b.hidden=j.state!=='ready';if(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(j.signature||'')){a.href='https://explorer.solana.com/tx/'+j.signature+'?cluster=devnet';a.hidden=false;}
 }catch(e){n.textContent=e.message||'Unable to check faucet.';}finally{busy=false;$('check').disabled=false;}
}
$('form').onsubmit=e=>{e.preventDefault();doAction('status');};b.onclick=()=>doAction('claim');$('code').oninput=()=>{b.hidden=true;};
})();