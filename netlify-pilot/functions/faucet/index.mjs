import {getStore} from '@netlify/blobs';
import {handler} from '../../lib/faucet.mjs';
export const config={path:'/api/faucet'};
export default handler({env:key=>process.env[key],store:()=>getStore({name:'private-devnet-faucet-v1',consistency:'strong'})});
