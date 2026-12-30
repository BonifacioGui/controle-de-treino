import { describe,it,expect } from 'vitest';
import { betaProfiles, prepareRestore, restoreBeta, switchBeta } from './betaRestore';
import { getSoloBackup, getUserStorageKey, STORAGE_KEYS } from './storage';
import { snapshots } from '../../beta/worker.mjs';

function memory() {
  const map = new Map();
  return { getItem:key => map.get(key) ?? null, setItem:(k,v) => map.set(k,v), removeItem:k => map.delete(k), map };
}
const sample = {
  version:4, exportedAt:'2026-12-29T18:30:00Z',
  data:{
    workoutPlan:{ A:{ exercises:[{name:'Supino',sets:'3x8'}] } }, activeDay:'A',
    history:[{dateKey:'2026-12-28',workoutName:'A',sessionId:'a',exercises:[],earnedXp:90},
      {dateKey:'2026-12-27',sessionId:'b',syncStatus:'pending-delete',exercises:[]}],
    bodyHistory:[{date:'2026-12-28',weight:80,user_id:'official'}],
    progress:{ supino:8 }, quests:[{type:'x'}],
    activeSession:{sessionId:'c',status:'active',workoutName:'A',startedAt:Date.parse('2026-12-29T18:29:00Z')},
  },
};
const prepare = () => prepareRestore(JSON.stringify(sample)).values;

describe('Restauração no Beta', () => {
  it('recupera ficha, sessão em pausa, medidas e progresso sem repetir exclusões', () => {
    const store = memory();
    const id = restoreBeta(prepare(),'beta-local',store);
    const { data } = getSoloBackup(id,store);
    expect(data.workoutPlan).toEqual(sample.data.workoutPlan);
    expect(data.history).toHaveLength(1);
    expect(data.history[0].earnedXp).toBe(90);
    expect(data.progress).toEqual(sample.data.progress);
    expect(data.quests).toEqual(sample.data.quests);
    expect(data.bodyHistory[0]).toMatchObject({weight:80});
    expect(data.bodyHistory[0]).not.toHaveProperty('user_id');
    expect(data.activeSession).toMatchObject({status:'paused',elapsedSeconds:60});
    expect(() => switchBeta(id,'beta-local',store)).toThrow();
    store.removeItem(getUserStorageKey(id,STORAGE_KEYS.activeSession));
    switchBeta(id,'beta-local',store);
    expect(betaProfiles(store)[0]).toBe('beta-local');
    expect(getSoloBackup(id,store).data.history).toHaveLength(1);
  });
  it('desfaz gravações parciais sem substituir a cópia anterior', () => {
    const store = memory();
    const set = store.setItem;
    store.setItem = (key,value) => { if (store.map.size === 3) throw Error('quota'); set(key,value); };
    expect(() => restoreBeta(prepare(),'beta-local',store)).toThrow('quota');
    expect(store.map.size).toBe(0);
  });
  it('rejeita outra aba desatualizada e datas inválidas', () => {
    expect(() => restoreBeta(prepare(),'outro',memory())).toThrow();
    expect(() => prepareRestore(JSON.stringify(sample).replace('2026-12-28','2026-02-30'))).toThrow();
  });
  it('isola os arquivos privados e recusa requisições sem identidade ou de outra origem', async () => {
    const files = new Map();
    const bucket = {put:(k,v) => files.set(k,{body:v}),get:k => files.get(k)};
    const origin = 'https://example.test';
    const body = JSON.stringify(sample);
    const send = (user,method,path='',from=origin) => snapshots(new Request(origin + '/api/backups' + path,{
      method,body:method === 'POST' ? body : null, headers:{'oai-authenticated-user-id':user,origin:from,'content-type':'application/json','content-length':String(body.length)},
    }),bucket);
    expect((await send('','GET')).status).toBe(401);
    expect((await send('a','POST','','https://else.test')).status).toBe(403);
    const { id } = await (await send('a','POST')).json();
    expect((await send('b','GET','/' + id)).status).toBe(404);
    expect(await (await send('a','GET','/' + id)).json()).toEqual(sample);
  });
});
