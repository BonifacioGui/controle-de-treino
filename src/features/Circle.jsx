import React, { useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { week } from './coaching';
import { appendRecoveredPlan, readBackupPlan } from '../utils/planRestore';

import { sharedPlan } from './sharedPlan';
export default function Circle({ history, plan, dataCenter }) {
  const [group, setGroup] = useState(undefined);
  const [nickname, setNickname] = useState('');
  const [invite, setInvite] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const summary = week(history);
  async function run(op, payload = {}) {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('solo_circle', { op, payload });
      if (error) throw error;
      setGroup(data);
      setMessage(op === 'read' ? '' : 'Alteração confirmada.');
    } catch {
      setMessage('Grupo indisponível. Confira a conexão, o convite e a configuração do servidor.');
    } finally {
      setBusy(false);
    }
  }
  const hits = group?.members.reduce((n, m) => n + (m.days || 0), 0) || 0;
  const target = (group?.members.length || 0) * 3;
  return (
    <details className="v2-panel">
      <summary>Grupo privado</summary>
      <p className="text-sm text-muted">
        Participação opcional por convite. Só o apelido é exibido ao entrar. Você escolhe se quer enviar o
        resumo ou a ficha.
      </p>
      {import.meta.env.MODE === 'beta' ? (
        <p>Grupos indisponíveis no Beta local.</p>
      ) : (
        <fieldset disabled={busy} className="my-3 space-y-3">
          <button className="v2-chip" onClick={() => run('read')}>
            {group ? 'Atualizar' : 'Consultar meu grupo'}
          </button>
          {group === null && (
            <>
              <input
                className="block w-full rounded-xl bg-input p-3"
                aria-label="Apelido"
                placeholder="Apelido"
                maxLength={30}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
              <button
                className="v2-chip"
                disabled={!nickname.trim()}
                onClick={() => run('create', { nickname })}
              >
                Criar grupo
              </button>
              <input
                className="block w-full rounded-xl bg-input p-3"
                aria-label="Código de convite"
                placeholder="Código de convite"
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
              />
              <button
                className="v2-chip"
                disabled={!nickname.trim() || !invite.trim()}
                onClick={() => run('join', { nickname, invite: invite.trim() })}
              >
                Entrar com convite
              </button>
            </>
          )}
          {group && (
            <>
              {group.invite && (
                <details>
                  <summary>Seu convite</summary>
                  <code className="break-all">{group.invite}</code>
                  <button className="v2-chip" onClick={() => run('rotate')}>
                    Substituir convite
                  </button>
                </details>
              )}
              <h3>
                {hits >= target ? 'Titã derrotado' : 'Titã da semana'} · {hits}/{target} dias somados
              </h3>
              <progress className="w-full" value={Math.min(target, hits)} max={target} />
              <button
                className="v2-chip"
                onClick={() => run('report', { days: summary.days, records: summary.records })}
              >
                Compartilhar {summary.days} dias de treino e {summary.records} recordes
              </button>
              <button
                className="v2-chip"
                disabled={!Object.keys(plan || {}).length}
                onClick={() => {
                  if (
                    window.confirm(
                      'Compartilhar os nomes dos treinos, exercícios, séries modos de carga e peso da barra com o grupo?',
                    )
                  )
                    run('plan', { plan: sharedPlan(plan) });
                }}
              >
                Compartilhar ficha
              </button>
              <button className="v2-chip" onClick={() => run('plan')}>
                Retirar ficha
              </button>
              {group.members.map((m) => (
                <div key={m.token} className="py-2">
                  <p>
                    {m.nickname} ·{' '}
                    {m.days == null
                      ? 'Sem resumo'
                      : m.days + ' dias · ' + m.records + ' recordes · ' + m.cheers + ' aplausos'}
                  </p>
                  {!m.me && m.records > 0 && (
                    <button className="v2-chip" onClick={() => run('cheer', { token: m.token })}>
                      Aplaudir
                    </button>
                  )}
                  {!m.me && m.plan && (
                    <button
                      className="v2-chip"
                      disabled={dataCenter.sessionActive}
                      onClick={() => {
                        try {
                          const copy = readBackupPlan(
                            JSON.stringify({ version: 4, data: { workoutPlan: m.plan } }),
                          );
                          dataCenter.setWorkoutData((current) => appendRecoveredPlan(current, copy));
                          setMessage('Ficha adicionada como cópia.');
                        } catch {
                          setMessage('Ficha incompatível.');
                        }
                      }}
                    >
                      Adicionar cópia da ficha
                    </button>
                  )}
                </div>
              ))}
              <button
                className="touch-target text-danger"
                onClick={() => {
                  if (window.confirm(group.invite ? 'Encerrar o grupo para todos?' : 'Sair do grupo?'))
                    run('leave');
                }}
              >
                {group.invite ? 'Encerrar grupo' : 'Sair do grupo'}
              </button>
            </>
          )}
        </fieldset>
      )}
      <p role="status">{busy ? 'Aguarde…' : message}</p>
    </details>
  );
}
