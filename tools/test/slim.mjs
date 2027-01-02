/* node slim.mjs   proves that the page players get (without the notes for programmers) is the same program as the full one: every word, number, text and pattern, in the same order */
import {createRequire} from 'module';import {execSync} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';import {fileURLToPath} from 'url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),rq=createRequire(import.meta.url);let acorn;try{acorn=rq('acorn')}catch(e){acorn=createRequire('/opt/node-tools/')('acorn')}
const full=path.join(os.tmpdir(),'dm-full-'+process.pid+'.html'),before=fs.readFileSync(root+'/site/index.html','utf8');
execSync('python3 build.py',{cwd:root,env:{...process.env,DM_FULL:full}});const A=fs.readFileSync(full,'utf8'),B=fs.readFileSync(root+'/site/index.html','utf8');fs.unlinkSync(full);
const parts=s=>[...s.matchAll(/<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g)].map(m=>[m[1],m[2],m[3]]),tok=s=>[...acorn.tokenizer(s,{ecmaVersion:2024})].map(t=>t.type.label+'|'+(t.value&&t.value.pattern!==undefined?t.value.pattern+'/'+t.value.flags:t.value));
const css=s=>s.replace(/\/\*[\s\S]*?\*\//g,''),rest=s=>s.replace(/<(script|style)([^>]*)>[\s\S]*?<\/\1>/g,'#').replace(/VER='\w+'/,'');
let bad=0;const ok=(c,t)=>{console.log((c?'ok    ':'FAIL  ')+t);if(!c)bad++};
ok(before===B,'site/index.html is built from the game file as it is now');
const P=parts(A),Q=parts(B);ok(P.length===Q.length,P.length+' blocks of code and styles in both');let n=0,same=true;
P.forEach(([k,a,s],i)=>{const [k2,a2,s2]=Q[i]||[];if(k!==k2||a!==a2)same=false;else if(k==='style'){if(css(s)!==s2)same=false}else if(/json/.test(a)){if(s!==s2)same=false}else{const x=tok(s.replace(/VER='\w+'/,"VER=''")),y=tok(s2.replace(/VER='\w+'/,"VER=''"));n+=x.length;for(let j=0;j<Math.max(x.length,y.length);j++)if(x[j]!==y[j]){same=false;console.log('   differs in block '+i+' at piece '+j+': '+String(x[j]).slice(0,80)+'  <>  '+String(y[j]).slice(0,80));break}
  /* a line break decides where a statement ends when there is no semicolon: the tree must be the same as well */
  const T=q=>JSON.stringify(acorn.parse(q,{ecmaVersion:2024}),(k,v)=>k==='start'||k==='end'?undefined:typeof v==='bigint'?String(v):v);if(T(s.replace(/VER='\w+'/,"VER=''"))!==T(s2.replace(/VER='\w+'/,"VER=''"))){same=false;console.log('   other meaning in block '+i)}}});
ok(same,'the same program: '+n+' pieces compared one by one');ok(rest(A)===rest(B),'the rest of the page is untouched');ok(B.length<A.length*.95,Math.round((A.length-B.length)/1024)+' KB less to fetch');
console.log(bad?'\n'+bad+' problem(s)':'\nall good');process.exit(bad?1:0);
