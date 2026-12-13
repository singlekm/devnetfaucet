import {createHash,timingSafeEqual} from 'node:crypto';
import {Keypair,PublicKey,Transaction,SystemProgram} from '@solana/web3.js';
import bs58 from 'bs58';
export const ORIGIN='https://mergercast-devnet-faucet.netlify.app';
const GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',RPC='https://api.devnet.solana.com';
const AMOUNT=50_000_000;
const claimKey='frinstazone-phantom-pilot-v1';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const digest=x=>createHash('sha256').update(x).digest();
export async function devnetRPC(method,params=[]){
 const r=await fetch(RPC,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(8000)});
 const j=await r.json();if(!r.ok||j.error||!Object.hasOwn(j,'result'))throw Error('Devnet request failed');return j.result;
}
function secret(value){
 const x=Buffer.from(value||'','base64');if(x.length!==64)throw Error('Invalid configured faucet key');return Keypair.fromSecretKey(x);
}
function matches(code,hash){
 return typeof code==='string'&&/^[a-f0-9]{48}$/.test(code)&&/^[a-f0-9]{64}$/.test(hash||'')&&timingSafeEqual(digest(code),Buffer.from(hash,'hex'));
}
async function body(req){
 const rd=req.body?.getReader();if(!rd)throw Error();const dec=new TextDecoder();let size=0,s='';
 for(;;){const {done,value}=await rd.read();if(done)break;if((size+=value.length)>512){await rd.cancel();throw Error();}s+=dec.decode(value,{stream:true});}
 return JSON.parse(s+dec.decode());
}
export function handler({env,rpc=devnetRPC,store}){
 return async req=>{
  const u=new URL(req.url);if(u.origin!==ORIGIN)return json({error:'Use the official Mergercast faucet address.'},403);
  const dest=env('FAUCET_RECIPIENT'),source=env('FAUCET_PUBLIC_KEY'),hash=env('FAUCET_CODE_SHA256');
  if(req.method==='GET'){
   if(!source)return json({network:'devnet',status:'not_configured'});
   try{
    if(await rpc('getGenesisHash')!==GENESIS)throw Error();
    const b=await rpc('getBalance',[source,{commitment:'confirmed'}]);if(!Number.isSafeInteger(b?.value))throw Error();
    return json({network:'devnet',source,amount:AMOUNT,balance:b.value});
   }catch{return json({network:'devnet',source,amount:AMOUNT,status:'rpc_unavailable'},503);}
  }
  if(req.method!=='POST'||req.headers.get('Origin')!==ORIGIN||req.headers.get('content-type')?.split(';')[0]!=='application/json')return json({error:'Forbidden.'},403);
  let v;try{v=await body(req);}catch{return json({error:'Invalid request.'},400);}
  if(!matches(v?.code,hash)||!['status','claim'].includes(v?.action))return json({error:'Invalid faucet code or request.'},401);
  if(!dest||!source||!env('FAUCET_SENDER_KEY'))return json({error:'Faucet signing is not configured.'},503);
  try{
   if(await rpc('getGenesisHash')!==GENESIS)return json({error:'Wrong network. Nothing was sent.'},503);
   const target=new PublicKey(dest),sender=secret(env('FAUCET_SENDER_KEY'));
   if(sender.publicKey.toBase58()!==source||sender.publicKey.equals(target))throw Error();
   const db=store();
   const prior=await db.get(claimKey,{type:'json'});
   const inspect=async p=>{
    if(!p)return {state:'ready',recipient:target.toBase58(),amount:AMOUNT};
    const t=await rpc('getTransaction',[p.signature,{commitment:'finalized',encoding:'base64',maxSupportedTransactionVersion:0}]);
    if(!t){
      const h=await rpc('getBlockHeight',[{commitment:'finalized'}]);
      return {state:h>p.lastValidBlockHeight?'review':'pending',signature:p.signature};
    }
    return {state:t.meta?.err||!t.meta||t.meta.fee!==p.fee||t.transaction?.[0]!==p.bytes||t.transaction?.[1]!=='base64'?'review':'finalized',signature:p.signature};
   };
   if(v.action==='status'||prior)return json(await inspect(prior));
   const x=(await rpc('getLatestBlockhash',[{commitment:'confirmed'}])).value;
   const tx=new Transaction({recentBlockhash:x.blockhash,feePayer:sender.publicKey}).add(SystemProgram.transfer({fromPubkey:sender.publicKey,toPubkey:target,lamports:AMOUNT}));
   const fee=(await rpc('getFeeForMessage',[tx.serializeMessage().toString('base64'),{commitment:'confirmed'}])).value;
   const balance=(await rpc('getBalance',[source,{commitment:'confirmed'}])).value;
   if(!Number.isSafeInteger(fee)||fee<0||!Number.isSafeInteger(balance)||!Number.isSafeInteger(x.lastValidBlockHeight))throw Error();
   if(balance<AMOUNT+fee)return json({error:'Faucet is not funded on Devnet.',state:'unfunded',required:AMOUNT+fee},409);
   tx.sign(sender);
   const record={signature:bs58.encode(tx.signature),bytes:tx.serialize().toString('base64'),fee,lastValidBlockHeight:x.lastValidBlockHeight};
   const sim=await rpc('simulateTransaction',[record.bytes,{encoding:'base64',sigVerify:true,replaceRecentBlockhash:false,commitment:'confirmed'}]);
   if(!sim?.value||sim.value.err!==null)return json({error:'Simulation failed. Nothing was sent.'},409);
   const claim=await db.setJSON(claimKey,record,{onlyIfNew:true});
   if(claim.modified!==true)return json(await inspect(await db.get(claimKey,{type:'json'})));
   // Exactly one reservation. Never create a second transfer on timeout or retries.
   try{const result=await rpc('sendTransaction',[record.bytes,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:2}]);if(result!==record.signature)throw Error();}
   catch{return json({state:'pending',signature:record.signature});}
   return json({state:'pending',signature:record.signature});
  }catch{return json({error:'Unable to confirm faucet status. Check status before trying again.'},503);}
 };
}
