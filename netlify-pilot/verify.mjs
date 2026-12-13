import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Keypair,Transaction} from '@solana/web3.js';
import bs58 from 'bs58';
import {handler,ORIGIN} from './lib/faucet.mjs';
const a=Keypair.generate(),b=Keypair.generate(),c=Keypair.generate(),blockhash=Keypair.generate().publicKey.toBase58();
const code='a'.repeat(48), envs={FAUCET_SENDER_KEY:Buffer.from(a.secretKey).toString('base64'),FAUCET_PUBLIC_KEY:a.publicKey.toBase58(),FAUCET_RECIPIENT:b.publicKey.toBase58(),FAUCET_CODE_SHA256:createHash('sha256').update(code).digest('hex')};
let row=null,balance=0,sends=0,simulateErr=null,genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',final=null;
const store=()=>({get:async()=>row,setJSON:async(_k,v,o)=>{assert.equal(o.onlyIfNew,true);if(row)return{modified:false};row=v;return{modified:true}}});
const h=handler({env:n=>envs[n],store,rpc:async (op,params)=>{
 switch(op){
 case 'getGenesisHash':return genesis;
 case 'getBalance':return {value:balance};
 case 'getBlockHeight':return 1;
 case 'getLatestBlockhash':return {value:{blockhash,lastValidBlockHeight:100}};
 case 'getFeeForMessage':return {value:5000};
 case 'simulateTransaction':return {value:{err:simulateErr}};
 case 'getTransaction':return final;
 case 'sendTransaction':{sends++;assert.equal(row.bytes,params[0]);const tx=Transaction.from(Buffer.from(params[0],'base64'));
 assert.equal(tx.instructions[0].keys[1].pubkey.toBase58(),b.publicKey.toBase58());assert.equal(tx.instructions[0].data.readBigUInt64LE(4),50000000n);return bs58.encode(tx.signature);}
 default:throw Error(op);
 }
}});
const call=(action='claim',k=code,origin=ORIGIN)=>h(new Request(ORIGIN+'/api/faucet',{method:'POST',headers:{Origin:origin,'content-type':'application/json'},body:JSON.stringify({action,code:k,recipient:c.publicKey.toBase58()})}));
assert.equal((await call('claim','wrong')).status,401);
assert.equal((await call('claim',code,'https://other.test')).status,403);
assert.equal((await call()).status,409);
balance=100000000;
genesis='other';assert.equal((await call()).status,503);genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
simulateErr='fixture';assert.equal((await call()).status,409);simulateErr=null;assert.equal(sends,0);
const concurrent=await Promise.all([call(),call(),call()]);
assert.deepEqual(await Promise.all(concurrent.map(async r=>(await r.json()).state)),['pending','pending','pending']);
assert.equal(sends,1);assert.ok(row.signature);final={meta:{fee:5000,err:null},transaction:[row.bytes,'base64']};
assert.equal((await (await call('status')).json()).state,'finalized');
assert.equal((await (await call()).json()).state,'finalized');assert.equal(sends,1);
console.log('PASS: private code, origin, Devnet lock, funding and simulation gates, destination pin, single concurrent claim, finalized receipt. No network used.');
