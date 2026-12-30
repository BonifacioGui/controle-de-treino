import React, {useState} from 'react';
import {Download, Share2} from 'lucide-react';
import {total,clock,plans} from './model';
import {contours,glyph} from './signature';

export function SymbolMark(){
  return <svg viewBox="-9 -2 60 54" fill="none" stroke="currentColor" aria-hidden="true">
    <g strokeWidth="3.1" transform="translate(6 0) skewX(-14)">
      {glyph.map(d=><path key={d} d={d}/>)}
    </g>
  </svg>
}

export function Print({entry,mini=false}){
  const lines=contours(entry);
  return <svg className={mini?'print smallPrint':'print'} viewBox="-135 -135 270 270" aria-hidden="true" fill="none">
    {lines.map(({d,color,angle,r},i)=>
      <path key={i} d={d} transform={'rotate('+angle+') scale('+r+')'} stroke={color}
        strokeWidth={(mini?5:lines.length<4?3.4:1.65)/r}/>)}
  </svg>
}

export function Current({id}){
  return <svg className="current" viewBox="0 0 500 500" preserveAspectRatio="none" aria-hidden="true">
    {Array.from({length:23},(_,i)=>{
      const p=i/22;
      const a=65*id;
      const d='M '+(265+275*p)+' -65 C '+(405+60*p)+' '+(164-a)+' '+(15+170*p)+' 115 '+(170+82*p)+' 270 S '+(350+130*p-a)+' 430 '+(-65+240*p)+' 560';
      return <path key={i} d={d} strokeWidth={i===0||i===22?1.5:1} opacity={0.21+0.58*p}/>;
    })}
  </svg>
}

async function poster(entry){
  await Promise.all([document.fonts.load('800 104px Sport'),document.fonts.load('800 32px Manrope')]);
  const canvas=document.createElement('canvas');
  canvas.width=1080;
  canvas.height=1920;
  const c=canvas.getContext('2d');
  const bg=c.createRadialGradient(510,820,0,540,850,970);
  bg.addColorStop(0,'#322052');
  bg.addColorStop(1,'#09090b');
  c.fillStyle=bg;
  c.fillRect(0,0,1080,1920);
  c.save();
  c.translate(102,96);
  c.scale(1.7,1.7);
  c.transform(1,0,-0.25,1,0,0);
  c.strokeStyle='#c4b5fd';
  c.lineWidth=3.1;
  glyph.forEach(d=>c.stroke(new Path2D(d)));
  c.restore();
  const text=(label,x,y,font,color='#f5faf8')=>{
    c.fillStyle=color;
    c.font=font;
    c.fillText(label,x,y);
  };
  text('SOLO',188,165,'italic 800 84px Sport');
  c.textAlign='right';
  text(new Date(entry.at).toLocaleDateString('pt-BR'),992,150,'800 34px Manrope');
  c.save();
  c.translate(540,805);
  c.scale(4.1,4.1);
  const lines=contours(entry);
  for(const {angle,r,d,color} of lines){
    c.save();
    c.rotate(angle*Math.PI/180);
    c.scale(r,r);
    c.lineWidth=(lines.length<4?3.4:1.65)/r;
    c.strokeStyle=color;
    c.stroke(new Path2D(d));
    c.restore();
  }
  c.restore();
  c.textAlign='left';
  text(entry.demo?'TREINO DE EXEMPLO':'TREINO CONCLUÍDO',84,1420,'800 32px Manrope','#c4b5fd');
  text(plans[entry.id].name.toLocaleUpperCase('pt-BR'),80,1545,'800 110px Sport');
  c.fillStyle='#40334f';
  c.fillRect(84,1615,912,2);
  const stats=[['Séries',entry.rows.length],['Tempo',clock(entry.seconds)],['Volume (kg)',total(entry.rows).toLocaleString('pt-BR',{maximumFractionDigits:1})]];
  stats.forEach(([label,value],i)=>{
    text(label,84+i*303,1712,'600 32px Manrope','#beb4cd');
    text(value,84+i*303,1800,'800 74px Sport');
  });
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error()),'image/png'));
}

export function Stamp({entry}){
  const [busy,working]=useState(false);
  const [message,notify]=useState('');
  const share=typeof navigator.canShare==='function'&&typeof navigator.share==='function';
  async function send(native){
    working(true);
    notify('');
    try{
      const file=new File([await poster(entry)],'SOLO-'+entry.at+'.png',{type:'image/png'});
      if(native&&navigator.canShare({files:[file]})){
        await navigator.share({files:[file]});
      }else{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(file);
        link.download=file.name;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        if(native)notify('Seu navegador só permite baixar a imagem.');
      }
    }catch(e){
      if(e.name!=='AbortError')notify('Não foi possível gerar ou enviar a imagem. Tente baixar o cartão.');
    }finally{working(false)}
  }
  return <section className="stamp">
    <Print entry={entry}/>
    <div className="row"><div><small className="tag">Sua marca</small><small>Uma linha por série</small></div>
    <button className="soft" disabled={busy} onClick={()=>send(false)}><Download/>Baixar PNG</button>
    {share&&<button className="circle" aria-label="Compartilhar imagem" disabled={busy} onClick={()=>send(true)}><Share2/></button>}</div>
    {message&&<p role="status">{message}</p>}
  </section>
}
