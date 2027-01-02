import React, { useState } from 'react';
import { baseline, reconcile } from './sync';
import { fields } from './body';

async function request(body) {
  const res = await fetch('/api/reborn-sync', {
    method: body ? 'PUT' : 'GET', cache:'no-store', credentials:'same-origin', redirect:'error',
    headers:{'X-Solo-Client':'reborn', 'Content-Type':'application/json'},
    body:body && JSON.stringify(body),
    signal:AbortSignal.timeout(20000),
  });
  if (res.status === 409) throw Error('Outro aparelho sincronizou. Confira novamente antes de enviar.');
  if (res.status === 413) throw Error('Dados acima do limite de 12 MB. Guarde um backup local.');
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json'))
    throw Error('Abra a versão privada do Reborn com sua conta do ChatGPT para sincronizar.');
  const value = await res.json();
  if (!body && (!value.owner || (value.etag === null ? value.data !== null : !value.etag || !value.data)))
    throw Error('Não foi possível validar a cópia da nuvem.');
  if (body && !value.etag) throw Error('Envio sem confirmação. Confira novamente.');
  return value;
}

function describe(v) {
  if (!v) return 'Remover';
  if (v.date) return fields.filter(([k]) => v[k] != null).map(([k,label,u]) =>
    label+' '+v[k]+' '+(u ?? 'cm')).join(' · ');
  if (v.rows) return v.rows.map(r => r.name+' '+r.kg+' kg × '+r.reps).join(' · ') +
    Object.entries(v.goals).map(([id,g]) => ' • '+id+' '+g.min+'–'+g.max+' (+'+g.step+' kg)').join('');
  return [v.name, v.goal+' treinos/semana', v.rest+' s', v.rpg ? 'RPG ativo' : 'RPG desligado',
    v.fighter,v.title,v.look,v.frame].filter(Boolean).join(' · ');
}

function stats(v) {
  return v ? v.history.filter(x => !x.demo).length+' treinos · '+(v.measurements?.length ?? 0)+' medições · '+
    Object.keys(v.templates).length+' fichas editadas' : 'Sem cópia';
}

export function CloudSync({ data, database, busy, lock }) {
  const [review, show] = useState(null);
  const [error, warn] = useState('');
  const [choices, select] = useState({});
  const result = review && reconcile(data,review.remote.data,review.base,choices);
  async function run() {
    if (busy) return;
    lock(true);
    warn('');
    let written = false;
    try {
      if (!review) {
        const remote = await request();
        const base = await database.review(remote.owner);
        reconcile(data,remote.data,base);
        select({});
        show({remote,base});
      } else {
        const {owner,etag} = review.remote;
        await database.review(owner);
        const {saved} = await request({owner,etag,data:result.data});
        written = true;
        await database.write({...result.data, friends:data.friends ?? []},true,
          {owner,base:baseline(result.data),saved});
        location.reload();
        return;
      }
    } catch (e) {
      show(null);
      warn(written ? 'Nuvem atualizada. Recarregue e confira a cópia local antes de continuar.' :
        e.name === 'Error' ? e.message : 'Sem confirmação da nuvem. Verifique a conexão e confira novamente.');
    }
    lock(false);
  }
  return <section className="syncReview">
    <h2>Sincronizar dispositivos</h2>
    <p>Use a mesma conta do ChatGPT em cada aparelho. A conferência só consulta a nuvem.</p>
    {review && <>
      <strong>{review.remote.email || 'Conta atual do ChatGPT'}</strong>
      {review.remote.saved && <small>Último envio em {new Date(review.remote.saved).toLocaleString('pt-BR')}</small>}
      <p>Este aparelho · {stats(data)}<br/>Nuvem · {stats(review.remote.data)}</p>
      {result.conflicts.map(({key,title,left,right}) => <fieldset key={key} disabled={busy}>
        <legend>{title} — escolha o que manter</legend>
        {[['local','Aparelho',left],['cloud','Nuvem',right]].map(([id,label,v]) =>
          <label key={id}><input type="radio" name={key} checked={choices[key] === id}
            onChange={() => select({...choices,[key]:id})}/><span><b>{label}</b><br/>{describe(v)}</span></label>)}
      </fieldset>)}
      {!result.pending && <strong>Após sincronizar · {stats(result.data)}</strong>}
      <p>Ao confirmar, você vincula este navegador à conta e salva o resultado nos dois locais.
        A cópia anterior do aparelho fica em Backup e recuperação. Os exemplos saem do histórico.</p>
    </>}
    <small>Inclui perfil, preferências, fichas, metas, medidas corporais e treinos concluídos. Contatos e treinos em andamento ficam no aparelho. Repita a sincronização no outro dispositivo.</small>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy || result?.pending} onClick={run}>
      {busy ? 'Aguarde…' : review ? 'Confirmar sincronização' : 'Conferir conta e dados'}
    </button>
  </section>;
}
