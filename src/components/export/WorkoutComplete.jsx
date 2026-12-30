import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Flame,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  Settings2,
  Share2,
  Skull,
  Trophy,
  X,
} from 'lucide-react';
import { toBlob } from 'html-to-image';
import ShareCard from './ShareCard';
import ShareCardControls from './ShareCardControls';
import {
  calcDensity,
  createShareCardMetricSelection,
  formatShareDuration,
  getShareCardLevelProgress,
  parseDurationSeconds,
  parseMetricNumber,
  waitForShareCardImages,
} from './ShareCardUtils';

const SessionMetric = ({ label, value }) => (
  <div className="min-w-0 text-center">
    <p className="break-words text-base font-bold tabular-nums tracking-tight text-main sm:text-xl">{value}</p>
    <p className="mt-1 text-xs font-medium text-muted">{label}</p>
  </div>
);

const WorkoutHighlights = ({ prs, recordNames, streak, bossEncounter }) => {
  const bossDefeated = bossEncounter?.defeated === true;
  if (prs <= 0 && streak <= 0 && !bossDefeated) return null;

  return (
    <div className="mx-auto mt-5 grid max-w-[420px] gap-3 text-sm font-semibold text-main">
      {prs > 0 && <span className="flex items-center gap-3"><Trophy aria-hidden="true" size={18} className="text-gold" /> {prs} {prs === 1 ? 'novo PR' : 'novos PRs'}{recordNames?.length > 0 && ` · ${recordNames.join(', ')}`}</span>}
      {streak > 0 && <span className="flex items-center gap-3"><Flame aria-hidden="true" size={18} className="text-muted" /> {streak} {streak === 1 ? 'dia' : 'dias'} em sequência</span>}
      {bossDefeated && <span className="flex items-center gap-3"><Skull aria-hidden="true" size={18} className="text-secondary" /> Boss derrotado: {bossEncounter.bossName}</span>}
    </div>
  );
};

const WorkoutComplete = ({
  onClose,
  onBackup,
  sessionVolume = '0 kg',
  sessionDuration = '0 min',
  sessionPoints = '+0 XP',
  sessionPrs = 0,
  recordNames = [],
  completedSets = 0,
  partial = false,
  syncStatus = 'synced',
  workoutTitle = 'Treino',
  bossEncounter = null,
  streak = null,
  totalXp = null,
  sessionDate = null,
  levelUp = false,
  newBadges = [],
  nextWorkout = null,
}) => {
  const [selfieUrl, setSelfieUrl] = useState(null);
  const [photoPosition, setPhotoPosition] = useState('center');
  const [isGenerating, setIsGenerating] = useState(true);
  const [generatedImage, setGeneratedImage] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const cardRef = useRef(null);
  const previousImageUrl = useRef(null);
  const earnedXp = parseMetricNumber(sessionPoints);
  const numericStreak = parseMetricNumber(streak);
  const shareAvailability = {
    hasDuration: parseDurationSeconds(sessionDuration) !== null,
    hasXp: earnedXp !== null,
    hasStreak: numericStreak !== null && numericStreak > 0,
    hasSets: Number(completedSets) > 0,
    hasDensity: calcDensity(sessionVolume, sessionDuration) !== null,
  };
  const [metricSelection, setMetricSelection] = useState(() => createShareCardMetricSelection(shareAvailability));
  const [highlightSelection, setHighlightSelection] = useState('auto');
  const levelProgress = getShareCardLevelProgress(totalXp);

  useEffect(() => {
    if (!cardRef.current) return undefined;
    let cancelled = false;
    if (previousImageUrl.current) {
      URL.revokeObjectURL(previousImageUrl.current);
      previousImageUrl.current = null;
    }
    setGeneratedImage(null);
    setImageFile(null);
    setIsGenerating(true);
    setFeedback('');
    const timer = window.setTimeout(async () => {
      try {
        await waitForShareCardImages(cardRef.current);
        if (cancelled) return;
        const blob = await toBlob(cardRef.current, {
          pixelRatio: 1,
          backgroundColor: '#050B14',
          skipFonts: true,
          filter: (node) => node.tagName === 'IMG' ? node.complete && node.naturalWidth > 0 : true,
        });
        if (!blob || cancelled) return;
        if (previousImageUrl.current) URL.revokeObjectURL(previousImageUrl.current);
        const url = URL.createObjectURL(blob);
        previousImageUrl.current = url;
        setImageFile(new File([blob], 'SOLO-TREINO.png', { type: 'image/png' }));
        setGeneratedImage(url);
      } catch {
        if (!cancelled) setFeedback('Não foi possível gerar o card agora. O treino continua salvo.');
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [highlightSelection, metricSelection, photoPosition, selfieUrl]);

  useEffect(() => () => {
    if (previousImageUrl.current) URL.revokeObjectURL(previousImageUrl.current);
  }, []);

  const updateMetricSelection = (nextSelection) => {
    setIsGenerating(true);
    setMetricSelection(nextSelection);
  };

  const updateHighlightSelection = (nextSelection) => {
    setIsGenerating(true);
    setHighlightSelection(nextSelection);
  };

  const updatePhotoPosition = (nextPosition) => {
    setIsGenerating(true);
    setPhotoPosition(nextPosition);
  };

  const handleSelfieCapture = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsGenerating(true);
    const reader = new FileReader();
    reader.onload = () => setSelfieUrl(reader.result);
    reader.onerror = () => {
      setIsGenerating(false);
      setFeedback('Não foi possível carregar esta foto. O card atual foi preservado.');
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const clearSelfie = () => {
    setIsGenerating(true);
    setSelfieUrl(null);
  };

  const handleShare = async () => {
    if (!imageFile) return;
    if (navigator.canShare?.({ files: [imageFile] })) {
      try {
        await navigator.share({ title: 'Meu treino no SOLO', text: 'Treino concluído no SOLO.', files: [imageFile] });
      } catch (error) {
        if (error?.name !== 'AbortError') setFeedback('Não foi possível compartilhar. Você ainda pode baixar o card.');
      }
      return;
    }
    setFeedback('Compartilhamento direto indisponível neste navegador. Use “Baixar card”.');
  };

  const handleDownload = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = 'SOLO-TREINO.png';
    link.click();
  };

  const savedInCloud = import.meta.env.MODE !== 'beta' && syncStatus === 'synced';
  const durationLabel = formatShareDuration(sessionDuration) || '—';

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="workout-summary-title" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 backdrop-blur-md sm:p-4">
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', top: '-9999px', width: '1080px', height: '1920px' }}>
        <ShareCard cardRef={cardRef} stats={{ volume: sessionVolume, duration: sessionDuration, prs: sessionPrs, sets: completedSets }} workoutTitle={workoutTitle} bossEncounter={bossEncounter} streak={numericStreak} xp={earnedXp} selfieUrl={selfieUrl} photoPosition={photoPosition} totalXp={totalXp} metricSelection={metricSelection} highlightSelection={highlightSelection} sessionDate={sessionDate} levelUp={levelUp} newBadges={newBadges} />
      </div>

      <div className="workout-complete-panel h-dvh w-full max-w-xl overflow-y-auto bg-page sm:h-auto sm:max-h-[97dvh] sm:rounded-3xl sm:border sm:border-border shadow-2xl">
        <header className="relative px-6 pb-1 pt-[max(2rem,env(safe-area-inset-top))] text-center">
          <div className="flex min-w-0 flex-col items-center gap-3">
            <svg className="solo-rank" aria-hidden="true" width="92" height="74" viewBox="0 0 92 74">
              <defs>
                <linearGradient id="rank-steel" x2="1" y2=".35">
                  <stop stopColor="#657586" /><stop offset=".49" stopColor="#f1f6ff" />
                  <stop offset=".5" stopColor="#8494a8" /><stop offset="1" stopColor="#c6d3e1" />
                </linearGradient>
              </defs>
              {[0, 26].map((offset) => (
                <g key={offset} transform={`translate(0 ${offset})`}>
                  <path d="M5 28 46 2 87 28V45L46 19 5 45Z" fill="url(#rank-steel)" />
                  <path d="M5 45 46 19 87 45" fill="none" stroke="currentColor" className={levelProgress?.level >= 20 ? 'text-gold' : levelProgress?.level >= 10 ? 'text-secondary' : 'text-primary'} strokeWidth="2" />
                </g>
              ))}
            </svg>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-primary">{workoutTitle}</p>
              <h2 id="workout-summary-title" className="mt-0.5 text-3xl font-black text-main">{partial ? 'Treino parcial salvo' : 'Treino concluído'}</h2>
              {partial && <p className="mt-0.5 text-xs text-muted">Seu progresso foi registrado.</p>}
              <p className="mt-2 text-2xl font-black text-secondary">{sessionPoints}</p>
              {levelProgress && (
                <div className="mx-auto mt-3 w-full max-w-xs">
                  <div className="flex items-center justify-between gap-4 text-xs font-medium">
                    <span>{levelUp ? 'Novo nível' : 'Nível'} {levelProgress.level}</span>
                    <span className="text-muted">Faltam {levelProgress.xpRemaining.toLocaleString('pt-BR')} XP</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-input">
                    <div className="solo-xp-fill h-full rounded-full bg-secondary" style={{ width: `${levelProgress.progress}%` }} />
                  </div>
                </div>
              )}
              {nextWorkout?.title && (
                <p className="mt-4 flex items-start justify-center gap-1.5 text-xs leading-relaxed text-muted">
                  <ArrowRight aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Próximo treino: <strong className="font-black text-main">{nextWorkout.title}{nextWorkout.focus ? ` — ${nextWorkout.focus}` : ''}</strong></span>
                </p>
              )}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar resumo" className="absolute right-3 top-3 touch-target flex shrink-0 items-center justify-center rounded-xl text-muted hover:text-main"><X /></button>
        </header>

        <div className="px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:px-5">
          <section aria-label="Resumo da sessão" className="grid grid-cols-3 divide-x divide-border border-y border-border py-4">
            <SessionMetric label="Duração" value={durationLabel} />
            <SessionMetric label="Séries" value={completedSets} />
            <SessionMetric label="Volume" value={sessionVolume} />

          </section>

          <WorkoutHighlights recordNames={recordNames} prs={Number(sessionPrs) || 0} streak={numericStreak || 0} bossEncounter={bossEncounter} />

          <details className="mx-auto mt-5 max-w-[420px]">
            <summary className="cursor-pointer py-3 text-center font-bold text-primary">Ver card e adicionar foto</summary>
          <section aria-label="Prévia do Share Card" className="mt-4">
            <div className="relative mx-auto aspect-[9/16] w-full max-w-[330px] overflow-hidden rounded-2xl border border-primary/40 bg-black shadow-[0_18px_50px_rgba(0,0,0,0.4)]">
              {isGenerating && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/65"><Loader2 className="animate-spin text-primary" /><span className="text-xs font-bold text-white/70">Atualizando card</span></div>}
              {generatedImage && <img src={generatedImage} alt="Prévia do card do treino" className="h-full w-full object-contain" />}
            </div>
          </section>

          <section aria-label="Personalização do Share Card" className="mx-auto mt-4 max-w-[420px] space-y-3">
            <div className="flex items-center justify-center gap-2">
              <label aria-label={selfieUrl ? 'Trocar foto; modo foto ativo' : 'Adicionar foto'} className={`touch-target inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-xs font-black ${selfieUrl ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted'}`}><Camera size={17} /> {selfieUrl ? 'FOTO ATIVA' : 'Usar foto'}<input type="file" accept="image/*" capture="user" className="sr-only" onChange={handleSelfieCapture} /></label>
              {selfieUrl && <button type="button" onClick={clearSelfie} aria-label="Remover foto" className="touch-target flex items-center justify-center rounded-xl border border-border px-3 text-muted"><X size={17} /></button>}
            </div>
            <p className="text-center text-xs leading-relaxed text-muted">
              {selfieUrl ? 'Modo foto ativo: sua imagem ocupa o card e os dados aparecem em um resumo compacto.' : 'Modo dados ativo: o resultado do treino é o destaque principal.'}
            </p>

            <div className="overflow-hidden rounded-xl border border-border">
              <button type="button" onClick={() => setCustomizerOpen((value) => !value)} aria-expanded={customizerOpen} className="touch-target flex w-full items-center gap-2 px-4 text-left text-sm font-black text-main">
                <Settings2 aria-hidden="true" size={17} className="text-primary" />
                <span className="flex-1">Personalizar card</span>
                <ChevronDown aria-hidden="true" size={18} className={`text-muted transition-transform ${customizerOpen ? 'rotate-180' : ''}`} />
              </button>
              {customizerOpen && <div className="border-t border-border px-3 py-3">
                <ShareCardControls
                  metricSelection={metricSelection}
                  onMetricChange={updateMetricSelection}
                  highlightSelection={highlightSelection}
                  onHighlightChange={updateHighlightSelection}
                  levelUp={levelUp}
                  levelProgress={levelProgress}
                  newBadges={newBadges}
                  prs={sessionPrs}
                  bossEncounter={bossEncounter}
                  photoMode={Boolean(selfieUrl)}
                  photoPosition={photoPosition}
                  onPhotoPositionChange={updatePhotoPosition}
                  embedded
                  {...shareAvailability}
                />
              </div>}
            </div>
          </section>

          </details>
          <div className={`mx-auto mt-4 flex max-w-[420px] items-center justify-center gap-2 text-xs ${savedInCloud ? 'text-muted' : 'text-warning'}`}>
            {savedInCloud ? <Cloud aria-hidden="true" size={14} className="text-success" /> : <CloudOff aria-hidden="true" size={14} />}
            <span>{import.meta.env.MODE === 'beta' ? 'Beta · salvo neste aparelho' : savedInCloud ? 'Treino sincronizado' : 'Salvo neste dispositivo · aguardando sincronização'}</span>
          </div>

          <div className="mx-auto mt-4 grid max-w-[420px] grid-cols-[1fr_auto] gap-2">
            <button type="button" onClick={handleShare} disabled={isGenerating || !generatedImage} className="touch-target inline-flex items-center justify-center gap-2 min-h-14 rounded-xl bg-primary text-base font-black text-on-primary disabled:opacity-40"><Share2 size={17} /> Compartilhar</button>
            <button type="button" onClick={handleDownload} disabled={isGenerating || !generatedImage} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-input px-4 text-sm font-black text-main disabled:opacity-40"><Download size={17} /><span className="sr-only">Baixar card</span></button>
          </div>
          {onBackup && <button type="button" onClick={onBackup} className="touch-target mx-auto mt-2 block w-full max-w-[420px] rounded-xl border border-border text-sm font-bold text-main">Baixar backup com este treino</button>}
          <button type="button" onClick={onClose} className="touch-target mx-auto mt-2 block w-full max-w-[420px] rounded-xl text-sm font-bold text-muted">Concluir sem compartilhar</button>

          {feedback && <p role="status" className="mx-auto mt-3 max-w-[420px] rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-muted">{feedback}</p>}
        </div>
      </div>
    </div>
  );
};

export default WorkoutComplete;
