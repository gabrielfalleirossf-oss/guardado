import {projeto,chavePublica} from './config.js';
const el=id=>document.getElementById(id);
const status=msg=>el('status').textContent=msg;
let token='', papel='', offset=0;
const url=projeto.replace(/\/$/,'');
const confere=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&chavePublica.startsWith('sb_publishable_');
function limpar(){
  token='';papel='';el('confirmar').close('cancelar');esvaziar();el('editor').close();fecharZoom();redefinirFiltros();filtro='';consulta++;el('nova').reset();opcoes();el('login').reset();
  el('sair').hidden=true;el('acervo').hidden=true;el('entrada').hidden=false;el('login').hidden=false;
}
async function api(path,method='GET',data){
  const headers={apikey:chavePublica,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(url+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit'});
  if(!r.ok){if(r.status===401&&token){limpar();throw Error('A sessão expirou. Entre novamente.')}throw Error('Pedido recusado. Confira o acesso e tente novamente.')}
  const t=await r.text();return t?JSON.parse(t):null;
}
function enviar(id,acao){el(id).onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');btn.disabled=true;try{await acao(new FormData(form))}catch(err){if(el('editor').open)el('erroNova').textContent=err.message;else status(err.message)}finally{btn.disabled=false}}}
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
function opcoes(){
  const campos=el('nova').elements;
  campos.ocultar.checked=false;
  el('opcao').hidden=!campos.arquivo.files.length;
  el('aviso').hidden=true;
}
el('nova').elements.arquivo.onchange=opcoes;
el('nova').elements.ocultar.onchange=e=>el('aviso').hidden=!e.target.checked;
const relogio=new Intl.DateTimeFormat('pt-BR',{
  timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
function mostrarFoto(area,fonte){
  const img=criar('img');
  img.alt='Foto da memória';
  img.src=fonte;
  const abrir=criar('button');
  abrir.className='miniatura';
  abrir.setAttribute('aria-label','Ampliar foto');
  abrir.append(img);
  abrir.onclick=()=>{
    el('fotoGrande').src=fonte;
    el('ampliar').showModal();
  };
  area.replaceChildren(abrir);
}
function cobrir(area,id){
  const capa=criar('button','Foto oculta');
  capa.className='capa';
  capa.append(criar('small','Clique para abrir'));
  area.replaceChildren(capa);
  capa.onclick=()=>{
    const dialogo=el('confirmar');
    dialogo.returnValue='cancelar';
    dialogo.onclose=async()=>{
      if(dialogo.returnValue!=='revelar'||!area.isConnected||!token)return;
      const sessao=token;
      capa.disabled=true;
      try{
        const fotos=await api('/rest/v1/guardado_memorias?select=foto&id=eq.'+encodeURIComponent(id)+'&ocultar_foto=eq.true');
        if(sessao!==token||!area.isConnected)return;
        if(!fotos[0]?.foto)throw Error('Foto indisponível.');
        mostrarFoto(area,fotos[0].foto);
        const ocultar=criar('button','Ocultar novamente');
        ocultar.onclick=()=>{cobrir(area,id);area.firstChild.focus()};
        area.append(ocultar);
        ocultar.focus();
      }catch(erro){
        if(area.isConnected){capa.disabled=false;capa.textContent='Tentar revelar novamente';status(erro.message)}
      }
    };
    dialogo.showModal();
  };
}
function montarMemoria(card,m){
  if(!m.ocultar_foto&&!m.foto)card.className='bilhete';
  if(m.ocultar_foto||m.foto){
    const area=criar('div');
    card.append(area);
    if(m.ocultar_foto)cobrir(area,m.id);
    else mostrarFoto(area,m.foto);
  }
  const dia=criar('time',m.dia.split('-').reverse().join('/'));
  dia.dateTime=m.dia;
  const registro=criar('time','Adicionada em '+relogio.format(new Date(m.criado)).replace(',', ' às'));
  registro.dateTime=m.criado;
  registro.title='Horário de Brasília';
  registro.className='registro';
  card.append(dia,registro);
  if(m.texto){
    const texto=criar('p',m.texto);
    texto.className='resumo';
    const ler=criar('button','Ler mais');
    ler.hidden=true;
    ler.className='leitura';
    ler.setAttribute('aria-expanded','false');
    ler.onclick=()=>{
      const expandido=!texto.classList.toggle('resumo');
      ler.textContent=expandido?'Ler menos':'Ler mais';
      ler.setAttribute('aria-expanded',String(expandido));
      if(!expandido && card.getBoundingClientRect().top<0)card.scrollIntoView({block:'start'});
    };
    card.append(texto,ler);
  }
}
const lista=el('lista');
let filtro='',consulta=0;
function fecharZoom(){
  el('ampliar').close();
  el('fotoGrande').removeAttribute('src');
}
el('fecharFoto').onclick=fecharZoom;
el('ampliar').onclose=()=>el('fotoGrande').removeAttribute('src');
el('ampliar').onclick=e=>{if(e.target===el('ampliar'))fecharZoom()};
el('adicionar').onclick=()=>{
  el('erroNova').textContent='';
  el('editor').showModal();
};
el('fecharEditor').onclick=()=>el('editor').close();

// Distribui as próximas memórias na coluna mais curta, em ordem de leitura.
function quantidadeColunas(largura){
  if(largura<310)return 1;
  return Math.max(2,Math.floor((largura+16)/246));
}
function organizar(){
  const largura=lista.clientWidth;
  if(!largura)return;
  const espaco=largura<600?10:16;
  const colunas=Math.min(lista.children.length || 1, quantidadeColunas(largura));
  const tamanho=Math.min(540,(largura-espaco*(colunas-1))/colunas);
  const alturas=Array(colunas).fill(0);
  const filhos=Array.from(lista.children);
  for(const item of filhos)item.style.width=tamanho+'px';
  for(const item of filhos){
    const trecho=item.querySelector('.resumo');
    if(trecho)trecho.nextElementSibling.hidden=trecho.scrollHeight<=trecho.clientHeight+1;
    const indice=alturas.indexOf(Math.min(...alturas));
    item.style.left=indice*(tamanho+espaco)+'px';
    item.style.top=alturas[indice]+'px';
    alturas[indice]+=item.offsetHeight+espaco;
  }
  lista.style.height=Math.max(...alturas)+'px';
}
const observador=new ResizeObserver(organizar);
const larguraAcervo=new ResizeObserver(organizar);
larguraAcervo.observe(el('acervo'));
function esvaziar(){
  observador.disconnect();
  lista.replaceChildren();
  lista.style.height='0px';
  el('mais').hidden=true;
  el('carregando').hidden=true;
}
function alterarPainel(aberto){
  el('filtros').hidden=!aberto;
  el('periodo').setAttribute('aria-expanded',String(aberto));
}
function redefinirFiltros(){
  el('filtros').reset();
  el('periodo').textContent='Filtrar por data';
  alterarPainel(false);
}
el('periodo').onclick=()=>alterarPainel(el('filtros').hidden);
function datas(inicio,fim){
  if(inicio && fim && inicio>fim)throw Error('A data final precisa ser igual ou posterior à inicial.');
  const parametros=new URLSearchParams();
  if(inicio)parametros.append('dia','gte.'+inicio);
  if(fim)parametros.append('dia','lte.'+fim);
  return parametros.toString();
}
enviar('filtros',async dados=>{
  filtro=datas(dados.get('inicio'),dados.get('fim'));
  el('periodo').textContent=filtro?'Data filtrada ▾':'Filtrar por data';
  alterarPainel(false);
  status('');
  await listar(true);
});
el('limpar').onclick=async()=>{
  redefinirFiltros();
  filtro='';
  status('');
  try{await listar(true)}catch(e){status(e.message)}
};
async function listar(inicio){
  const numero=++consulta;
  const base=inicio?0:offset;
  if(inicio)esvaziar();
  el('carregando').hidden=false;
  el('mais').hidden=true;
  try{
  const caminho='/rest/v1/guardado_acervo?select=id,dia,texto,criado,foto,ocultar_foto&order=dia.desc,criado.desc,id.desc&limit=4&offset='+base;
  const rows=await api(caminho+(filtro?'&'+filtro:''));
  if(!token||numero!==consulta)return;
  for(const m of rows){
    const card=criar('article');
    montarMemoria(card,m);
    if(papel==='dono'){
      const btn=criar('button','Excluir memória');
      btn.className='excluir';
      btn.onclick=async()=>{
        if(!confirm('Excluir esta memória para todos?'))return;
        btn.disabled=true;
        try{
          await api('/rest/v1/guardado_memorias?id=eq.'+encodeURIComponent(m.id),'DELETE');
          await listar(true);
        }catch(e){status(e.message)}finally{btn.disabled=false}
      };
      const menu=criar('details');
      menu.className='opcoes-card';
      const abrir=criar('summary','•••');
      abrir.setAttribute('aria-label','Opções da memória');
      menu.append(abrir,btn);
      card.append(menu);
    }
    lista.append(card);
    observador.observe(card);
  }
  if(!rows.length&&inicio){
    lista.append(criar('p',filtro?'Nenhuma memória nesse período.':'O acervo está vazio. Adicione a primeira memória.'));
  }
  offset=base+rows.length;
  organizar();
  if(rows.length===4 && offset<quantidadeColunas(lista.clientWidth)*2){
    return await listar(false);
  }
  el('mais').hidden=rows.length<4;
  }catch(erro){
    if(numero!==consulta)return;
    offset=base;
    el('mais').hidden=false;
    throw erro;
  }finally{
    if(numero===consulta)el('carregando').hidden=true;
  }
}
el('mais').onclick=async()=>{
  el('mais').disabled=true;
  try{await listar(false)}catch(e){status(e.message)}finally{el('mais').disabled=false}
};
enviar('nova',async f=>{
  const texto=f.get('texto').trim(),file=f.get('arquivo');let foto=null;
  if(file.size){if(file.size>2*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error('Escolha uma imagem JPG, PNG ou WebP de até 2 MB.');
    foto=await new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=()=>reject(Error('Falha ao ler a foto.'));rd.readAsDataURL(file)})}
  if(!texto&&!foto)throw Error('Adicione uma foto ou escreva um texto.');
  await api('/rest/v1/guardado_memorias','POST',{dia:f.get('dia'),texto,foto,ocultar_foto:Boolean(foto && f.has('ocultar'))});
  el('nova').reset();
  opcoes();
  preencherData();
  el('editor').close();
  redefinirFiltros();
  filtro='';
  status('Memória publicada.');
  await listar(true);
});
document.addEventListener('click',e=>{
  for(const menu of lista.querySelectorAll('details[open]')){
    if(!menu.contains(e.target))menu.open=false;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')for(const menu of lista.querySelectorAll('details[open]'))menu.open=false;
});
if(!confere)status('Aguardando configuração do projeto Supabase.');
