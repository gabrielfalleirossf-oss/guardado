import {projeto,chavePublica} from './config.js';
const el=id=>document.getElementById(id);
const status=msg=>el('status').textContent=msg;
let token='', papel='', offset=0;
const url=projeto.replace(/\/$/,'');
const confere=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&chavePublica.startsWith('sb_publishable_');
function limpar(){
  token='';papel='';el('lista').replaceChildren();el('nova').reset();el('login').reset();
  el('sair').hidden=true;el('acervo').hidden=true;el('entrada').hidden=false;el('login').hidden=false;
}
async function api(path,method='GET',data){
  const headers={apikey:chavePublica,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(url+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit'});
  if(!r.ok){if(r.status===401&&token){limpar();throw Error('A sessão expirou. Entre novamente.')}throw Error('Pedido recusado. Confira o acesso e tente novamente.')}
  const t=await r.text();return t?JSON.parse(t):null;
}
function enviar(id,acao){el(id).onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');btn.disabled=true;try{await acao(new FormData(form))}catch(err){status(err.message)}finally{btn.disabled=false}}}
enviar('login',async f=>{
  if(!confere)throw Error('Configure o projeto em config.js antes de entrar.');
  const session=await api('/auth/v1/token?grant_type=password','POST',{
    email:f.get('email').trim(),password:f.get('senha')
  });
  el('login').elements.senha.value='';
  token=session.access_token;
  const rows=await api('/rest/v1/guardado_acessos?select=papel');
  if(!rows.length){limpar();throw Error('Esta conta ainda não recebeu acesso ao mural.')}
  papel=rows[0].papel;el('entrada').hidden=true;el('acervo').hidden=false;el('sair').hidden=false;
  preencherData();status('');await listar(true);
});
function preencherData(){const d=new Date();el('nova').elements.dia.value=new Date(d.getTime()-60000*d.getTimezoneOffset()).toISOString().slice(0,10)}
el('sair').onclick=async()=>{try{await api('/auth/v1/logout?scope=local','POST')}finally{limpar();status('Você saiu do mural.')}};
function criar(tag,txt){const n=document.createElement(tag);if(txt)n.textContent=txt;return n}
async function listar(inicio){
  const inicioSessao=token;
  const base=inicio?0:offset;
  const rows=await api('/rest/v1/guardado_memorias?select=id,dia,texto,foto&order=dia.desc,criado.desc,id.desc&limit=4&offset='+base);
  if(!token||token!==inicioSessao)return;
  if(inicio)el('lista').replaceChildren();
  for(const m of rows){const card=criar('article');if(m.foto){const img=criar('img');img.alt=m.texto.slice(0,120)||'Imagem da lembrança';img.src=m.foto;card.append(img)}
    card.append(criar('time',m.dia.split('-').reverse().join('/')),criar('p',m.texto));
    if(papel==='dono'){const btn=criar('button','Excluir memória');btn.onclick=async()=>{if(!confirm('Excluir esta memória para todos?'))return;try{await api('/rest/v1/guardado_memorias?id=eq.'+m.id,'DELETE');await listar(true)}catch(e){status(e.message)}};card.append(btn)}
    el('lista').append(card)}
  if(!rows.length&&inicio)el('lista').append(criar('p','O acervo está vazio. Adicione a primeira memória.'));
  offset=base+rows.length;el('mais').hidden=rows.length<4;
}
el('mais').onclick=async()=>{el('mais').disabled=true;try{await listar(false)}catch(e){status(e.message)}finally{el('mais').disabled=false}};
enviar('nova',async f=>{
  const texto=f.get('texto').trim(),file=f.get('arquivo');let foto=null;
  if(file.size){if(file.size>2*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error('Escolha uma imagem JPG, PNG ou WebP de até 2 MB.');
    foto=await new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=()=>reject(Error('Falha ao ler a foto.'));rd.readAsDataURL(file)})}
  if(!texto&&!foto)throw Error('Adicione uma foto ou escreva um texto.');
  await api('/rest/v1/guardado_memorias','POST',{dia:f.get('dia'),texto,foto});
  el('nova').reset();preencherData();status('Memória publicada.');await listar(true);
});
if(!confere)status('Aguardando configuração do projeto Supabase.');
