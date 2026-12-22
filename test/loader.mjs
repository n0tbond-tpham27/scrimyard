import { register } from 'node:module';
const src=`export async function resolve(s,c,n){ if(s==='rapier') return {url:new URL('../vendor/rapier.mjs',${JSON.stringify(import.meta.url)}).href,shortCircuit:true}; return n(s,c);}`;
register('data:text/javascript,'+encodeURIComponent(src));
