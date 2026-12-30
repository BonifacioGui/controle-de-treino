import React, { useEffect, useRef, useState } from 'react';
import { device } from './device';
import { getSoloBackup } from '../utils/storage';
import { downloadBackup } from '../utils/dataCenter';

function ProgressPhoto({ photo }) {
  const image = useRef(null);
  useEffect(() => {
    const source = URL.createObjectURL(photo.blob);
    image.current.src = source;
    return () => URL.revokeObjectURL(source);
  }, [photo]);
  return (
    <figure>
      <img
        loading="lazy"
        alt="Progresso corporal"
        className="aspect-[3/4] w-full rounded-xl object-contain bg-input"
        ref={image}
      />
      <figcaption>{new Date(photo.at).toLocaleDateString('pt-BR')}</figcaption>
    </figure>
  );
}

export default function DevicePanel({ userId }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="v2-panel space-y-3"
      onToggle={(event) => {
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      <summary>Fotos, versões e diagnóstico</summary>
      {open && <DeviceContents userId={userId} />}
    </details>
  );
}

function DeviceContents({ userId }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all(['photos', 'versions', 'diagnostics'].map((key) => device(key, userId)))
      .then(([photos = [], versions = [], diagnostics = []]) => {
        if (live) setRows({ photos, versions, diagnostics });
      })
      .catch(() => {
        if (live) setError('Armazenamento privado indisponível neste navegador.');
      });
    return () => {
      live = false;
    };
  }, [userId]);
  async function save(key, items) {
    setBusy(true);
    try {
      await device(key, userId, 'put', items);
      setRows((prev) => ({ ...prev, [key]: items }));
      setError('');
    } catch {
      setError('Falha ao gravar. Verifique o espaço livre no aparelho.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <>
          <p className="text-sm text-muted">
            Fotos ficam neste navegador, fora do backup e da nuvem. Quem usa este perfil no aparelho pode
            vê-las.
          </p>
          <label className="block">
            Adicionar foto de progresso
            <input
              type="file"
              disabled={busy}
              accept="image/png,image/jpeg,image/webp"
              className="block max-w-full py-3"
              onChange={(e) => {
                const file = e.target.files[0];
                e.target.value = '';
                if (!file) return;
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10000000)
                  return setError('Escolha JPEG, PNG ou WebP até 10 MB.');
                save('photos', [{ at: Date.now(), blob: file }, ...rows.photos]);
              }}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {rows.photos.map((photo, i) => (
              <div key={photo.at}>
                <ProgressPhoto photo={photo} />
                <button
                  disabled={busy}
                  className="touch-target text-danger"
                  onClick={() => {
                    if (window.confirm('Excluir esta foto do aparelho?'))
                      save(
                        'photos',
                        rows.photos.filter((_, j) => i !== j),
                      );
                  }}
                >
                  Excluir foto
                </button>
              </div>
            ))}
          </div>
          <button
            className="v2-chip"
            disabled={busy}
            onClick={() => save('versions', [getSoloBackup(userId), ...rows.versions].slice(0, 5))}
          >
            Guardar versão local
          </button>
          <p className="text-sm text-muted">
            As cinco últimas versões ficam neste navegador. Baixe o JSON para recuperar no Beta.
          </p>
          {rows.versions.map((item) => (
            <button
              key={item.exportedAt}
              className="block touch-target text-primary"
              onClick={() => downloadBackup(userId, item)}
            >
              Baixar · {new Date(item.exportedAt).toLocaleString('pt-BR')}
            </button>
          ))}
          <details>
            <summary>Falhas recentes · {rows.diagnostics.length}</summary>
            {rows.diagnostics.map((row, i) => (
              <p key={i}>
                {new Date(row.at).toLocaleString('pt-BR')} · {row.kind}
              </p>
            ))}
          </details>
        </>
      )}
    </>
  );
}
