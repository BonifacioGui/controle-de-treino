import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, ArrowRight, ChevronDown, Search, X, Dumbbell, CheckSquare, Square, AlertTriangle, Cpu } from 'lucide-react';
import { getLoadModeOption, inferLegacyLoadMode, LOAD_MODE_OPTIONS, LOAD_MODES } from '../../utils/loadModel';
import { filterExerciseCatalog, ALL_EXERCISES, EXERCISE_CATALOG } from '../../data/exerciseCatalog';
import BackupImport from './BackupImport';
import PlanRecoveryPreview from './PlanRecoveryPreview';

function ExerciseEditor({ initiallyOpen, children }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details className="solo-exercise-preview rounded-2xl border border-border bg-card px-4"
      open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      {children}
    </details>
  );
}

const ManageView = ({ 
  activeDay, setActiveDay, addDay, removeDay, workoutData, addExercise, 
  removeExercise, editExerciseBase, setView, addFromCatalog, sessionActive = false,
  recoverWorkoutPlan, setWorkoutData,
}) => {
  
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('Peito');
  const [selectedExercises, setSelectedExercises] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Modais Customizados
  const [isAddDayModalOpen, setIsAddDayModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [newDayInput, setNewDayInput] = useState('');

  const openCatalog = () => {
    setSelectedExercises([]);
    setSearchQuery('');
    setIsCatalogOpen(true);
  };

  const toggleSelection = (exercise) => {
    setSelectedExercises(prev => prev.includes(exercise) ? prev.filter(e => e !== exercise) : [...prev, exercise]);
  };

  const confirmSelection = () => {
    if (selectedExercises.length > 0 && addFromCatalog) {
      addFromCatalog(activeDay, selectedExercises);
    }
    setIsCatalogOpen(false);
  };

  const getFilteredExercises = () => {
    if (!searchQuery) return EXERCISE_CATALOG[activeTab];
    return filterExerciseCatalog(searchQuery);
  };

  const openAddDayModal = () => {
    setNewDayInput('');
    setIsAddDayModalOpen(true);
  };

  const confirmAddDay = () => {
    if (newDayInput && newDayInput.trim() !== "") {
      const upperName = newDayInput.trim().toUpperCase();
      addDay(upperName);
      setActiveDay(upperName);
    }
    setIsAddDayModalOpen(false);
  };

  const requestDeleteDay = () => {
    if (Object.keys(workoutData).length <= 1) {
      return;
    }
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteDay = () => {
    removeDay(activeDay);
    const remaining = Object.keys(workoutData).filter(d => d !== activeDay);
    setActiveDay(remaining[0]);
    setIsDeleteModalOpen(false);
  };

  return (
    <main className="space-y-6 animate-in slide-in-from-right duration-500 font-sans pb-24 relative">
      {recoverWorkoutPlan && <PlanRecoveryPreview onRecover={recoverWorkoutPlan} />}
      
      {/* SELETOR DE PROTOCOLOS */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide px-1">
        {Object.keys(workoutData).map(day => (
          <button 
            key={day} 
            onClick={() => setActiveDay(day)}
            className={`px-4 py-3 rounded-xl font-black text-sm uppercase tracking-widest whitespace-nowrap transition-all border-2 ${activeDay === day ? 'bg-primary border-primary text-on-primary scale-105 shadow-md' : 'bg-card border-border text-muted hover:border-primary/50 hover:text-main dark:hover:text-white'}`}
          >
            {day}
          </button>
        ))}
        <button 
          onClick={openAddDayModal}
          className="px-4 py-3 rounded-xl font-black text-sm uppercase tracking-widest whitespace-nowrap transition-all border-2 border-dashed border-success/50 bg-success/10 text-success hover:bg-success hover:text-on-success flex items-center gap-1 shadow-sm"
        >
          <Plus size={16} /> NOVO
        </button>
      </div>

      {sessionActive && (
        <div role="status" className="mx-1 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <p className="text-xs font-black uppercase tracking-wider text-primary">Treino em andamento</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">Nome, meta, modo de carga e estrutura valem para os próximos treinos. Alterações somente nas alternativas também são refletidas na sessão atual.</p>
        </div>
      )}

      {/* Header de Configuração */}
      <div className="flex justify-between items-center pb-1 px-1">
        <div className="flex items-center gap-2">

          <h2 className="text-2xl font-bold tracking-tight text-main">
            {workoutData[activeDay] ? <>Ficha {activeDay}</> : 'Crie seu primeiro treino'}
          </h2>
        </div>
        
        <div className="flex gap-2 items-center">
          {workoutData[activeDay] && (
            <button onClick={() => addExercise(activeDay)} className="bg-success/10 border border-success/50 p-2 rounded-lg text-success hover:bg-success hover:text-on-success transition-all shadow-sm dark:shadow-[0_0_10px_rgba(var(--success),0.2)] active:scale-95" aria-label="Adicionar exercício manualmente" title="Adicionar exercício manualmente">
              <Plus size={18} strokeWidth={2.5} />
            </button>
          )}

          {workoutData[activeDay] && <button onClick={requestDeleteDay} className="bg-danger/10 border border-danger/50 p-2 rounded-lg text-danger hover:bg-danger hover:text-on-danger transition-all shadow-sm active:scale-95 ml-1" title="Apagar treino"><Trash2 size={18} strokeWidth={2.5} /></button>}
        </div>
      </div>

      <div className="px-1 border-b border-secondary/30 pb-4 mb-4">
        <button 
          onClick={() => setView('importer')}
          className="w-full py-3 px-4 border border-dashed border-primary/50 text-primary bg-primary/10 rounded-xl font-bold uppercase tracking-wider hover:bg-primary/20 transition-all text-sm flex items-center justify-center gap-2 active:scale-95"
        >
          <Cpu size={18} />
          <span>Importar treino com IA</span>
        </button>
      </div>

      {!workoutData[activeDay] ? (
        <div className="mx-1 mt-6 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-6 text-center">
          <span className="block text-base font-black text-main">Seu plano está vazio</span>
          <span className="mt-2 block text-sm leading-relaxed text-muted">Use o botão “Novo” acima para criar um treino ou importe uma ficha já existente.</span>
        </div>
      ) : (
        <div className="space-y-3 px-1">
        {(workoutData[activeDay]?.exercises || []).map((ex, i) => (
          <ExerciseEditor key={activeDay + '-' + i} initiallyOpen={!ex.name}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3">
              <span className="text-xs font-semibold text-muted">{String(i+1).padStart(2,'0')}</span>
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{ex.name || 'Novo exercício'}</span>
              <span className="text-sm font-semibold text-primary">{ex.sets}</span>
              <ChevronDown size={16} aria-hidden="true" className="text-muted" />
            </summary>

            
            <div className="space-y-3 border-t border-border py-4">
              
              {/* 1. NOME PRINCIPAL */}
              <div className="space-y-1">
                <label className="text-[10px] font-black text-muted uppercase tracking-[0.1em] ml-1">Nome do exercício</label>
                <input 
                  className="bg-input/50 border-b border-border focus:border-primary text-main dark:text-white font-bold text-sm w-full outline-none p-2 rounded-t transition-all placeholder-muted/50 uppercase" 
                  aria-label={`Nome do exercício ${i+1}`} value={ex.name || ''}
                  onChange={(e) => editExerciseBase(activeDay, i, 'name', e.target.value)} 
                  placeholder="Ex: Supino Reto (Barra)"
                />
              </div>

              <div className="space-y-2">
                <span className="ml-1 block text-[10px] font-black uppercase tracking-[0.1em] text-warning">Alternativas de substituição</span>
                {(ex.alternatives || []).map((alternative, alternativeIndex) => (
                  <div key={`${i}-${alternativeIndex}`} className="flex gap-2">
                    <input
                      list={`exercise-options-${i}`}
                      aria-label={`Alternativa ${alternativeIndex + 1} de ${ex.name}`}
                      className="min-w-0 flex-1 rounded-lg border border-warning/30 bg-input p-2 text-xs font-bold text-main outline-none focus:border-warning"
                      value={alternative}
                      onChange={(event) => {
                        const alternatives = [...(ex.alternatives || [])];
                        alternatives[alternativeIndex] = event.target.value;
                        editExerciseBase(activeDay, i, 'alternatives', alternatives);
                      }}
                      placeholder="Ex.: Remada Baixa"
                    />
                    <button
                      type="button"
                      aria-label={`Remover alternativa ${alternativeIndex + 1}`}
                      onClick={() => editExerciseBase(activeDay, i, 'alternatives', (ex.alternatives || []).filter((_, index) => index !== alternativeIndex))}
                      className="touch-target flex w-11 shrink-0 items-center justify-center rounded-lg border border-danger/30 text-danger"
                    >
                      <X size={17} />
                    </button>
                  </div>
                ))}
                <datalist id={`exercise-options-${i}`}>{ALL_EXERCISES.map((exercise) => <option key={exercise} value={exercise} />)}</datalist>
                <button
                  type="button"
                  onClick={() => editExerciseBase(activeDay, i, 'alternatives', [...(ex.alternatives || []), ''])}
                  className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-warning/40 text-xs font-bold text-warning"
                >
                  <Plus size={15} /> Adicionar alternativa
                </button>
              </div>

              {/* 3. META E LIXEIRA */}
              <div className="flex gap-3 items-end">
                <div className="flex-1 space-y-1">
                  <label className="text-[10px] font-black text-muted uppercase tracking-[0.1em] ml-1">Meta</label>
                  <input 
                    className="bg-input border border-border focus:border-secondary text-secondary text-sm font-black p-2 rounded-lg w-full outline-none transition-all uppercase placeholder-muted/30" 
                    aria-label={`Meta de ${ex.name}`} value={ex.sets || ''}
                    onChange={(e) => editExerciseBase(activeDay, i, 'sets', e.target.value)} 
                  />
                </div>
                <button onClick={() => removeExercise(activeDay, i)} className="bg-input border border-danger/30 text-danger p-2 hover:bg-danger hover:text-on-danger rounded-lg transition-all shadow-sm active:scale-95" title="Remover Exercício">
                  <Trash2 size={18}/>
                </button>
              </div>

              <label className="flex items-center justify-between gap-3 text-sm font-semibold text-muted">
                Descanso entre séries
                <select className="h-11 rounded-lg border border-border bg-input px-3 text-main"
                  value={ex.restSeconds ?? 90}
                  onChange={event => editExerciseBase(activeDay, i, 'restSeconds', Number(event.target.value))}>
                  {[...new Set([0, 15, 30, 45, 60, 90, 120, 150, 180, 240, 300, Number(ex.restSeconds ?? 90)])]
                    .sort((a,b) => a-b).map(seconds => <option key={seconds} value={seconds}>{seconds ? seconds + ' s' : 'Desativado'}</option>)}
                </select>
              </label>
              <details className="group rounded-xl border border-border px-3">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm">
                  <span className="text-muted">Registro</span>
                  <span className="ml-auto text-right font-semibold text-main">{getLoadModeOption(inferLegacyLoadMode(ex)).label}</span>
                  <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted group-open:rotate-180" />
                </summary>
                <div className={`grid gap-3 pb-3 ${inferLegacyLoadMode(ex) === LOAD_MODES.perSide ? 'sm:grid-cols-2' : ''}`}>
                  <label className="space-y-1">
                    <span className="ml-1 block text-[10px] font-black uppercase tracking-[0.1em] text-muted">Como preencher as séries</span>
                    <select
                      value={ex.loadMode || inferLegacyLoadMode(ex)}
                      onChange={(event) => editExerciseBase(activeDay, i, 'loadMode', event.target.value)}
                      className="h-11 w-full rounded-lg border border-border bg-input px-3 text-sm font-bold text-main outline-none focus:border-primary"
                    >
                      {LOAD_MODE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                  {(ex.loadMode || inferLegacyLoadMode(ex)) === LOAD_MODES.perSide && (
                    <label className="space-y-1">
                      <span className="ml-1 block text-[10px] font-black uppercase tracking-[0.1em] text-muted">Peso da barra (kg)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ex.barWeight ?? '20'}
                        onChange={(event) => editExerciseBase(activeDay, i, 'barWeight', event.target.value)}
                        className="h-11 w-full rounded-lg border border-border bg-input px-3 text-sm font-black text-main outline-none focus:border-primary"
                      />
                    </label>
                  )}
                </div>
              </details>

            </div>
          </ExerciseEditor>
        ))}
        {/* BOTÃO DE ADICIONAR NOVO */}
        <button onClick={openCatalog} className="w-full mt-4 py-4 border-2 border-dashed border-primary/50 text-primary bg-primary/5 hover:bg-primary/10 rounded-xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm">
          <Search size={18} /> Adicionar exercícios
        </button>
      </div>
      )}

      {workoutData[activeDay] && <div className="pt-4 px-1">
        <button 
          onClick={() => setView('workout')} 
          className="touch-target flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-on-primary"
        >
          Voltar ao treino <ArrowRight size={18} />
        </button>
      </div>}

      {setWorkoutData && <BackupImport setWorkoutData={setWorkoutData} sessionActive={sessionActive} />}
      {/* MODAL DO ARSENAL */}
      {isCatalogOpen && createPortal(
        <div className="fixed inset-0 z-[99999] flex flex-col justify-end p-2 sm:p-4">
          <div className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm" onClick={() => setIsCatalogOpen(false)}></div>
          <div className="bg-card border-t-2 sm:border-2 border-primary w-full max-w-lg mx-auto rounded-t-3xl sm:rounded-3xl shadow-2xl dark:shadow-[0_-10px_40px_rgba(var(--primary),0.2)] relative z-10 overflow-hidden animate-in slide-in-from-bottom-full duration-300 flex flex-col max-h-[85vh]">
            
            <div className="bg-input/50 dark:bg-black/50 p-4 border-b border-border flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Dumbbell className="text-primary" size={20} />
                <h3 className="font-black uppercase tracking-widest text-sm text-primary">Arsenal de Combate</h3>
              </div>
              <button onClick={() => setIsCatalogOpen(false)} className="text-muted hover:text-main dark:hover:text-white p-1 hover:bg-input rounded transition-colors"><X size={24} /></button>
            </div>
            
            <div className="p-4 shrink-0 border-b border-border bg-input/20">
              <div className="relative">
                <Search className="absolute left-3 top-3 text-muted" size={18} />
                <input type="text" placeholder="Buscar exercício..." className="w-full bg-input border-2 border-border p-3 pl-10 rounded-xl outline-none focus:border-primary text-sm text-main dark:text-white font-bold uppercase transition-all placeholder-muted/50 shadow-sm" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              </div>
            </div>
            
            {!searchQuery && (
              <div className="flex overflow-x-auto p-2 gap-2 border-b border-border shrink-0 scrollbar-hide">
                {Object.keys(EXERCISE_CATALOG).map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 rounded-lg font-black text-xs uppercase tracking-widest whitespace-nowrap transition-all shadow-sm ${activeTab === tab ? 'bg-primary text-on-primary' : 'bg-input/50 text-muted hover:text-main dark:hover:text-white border border-border hover:bg-input'}`}> {tab} </button>
                ))}
              </div>
            )}
            
            <div className="overflow-y-auto p-4 space-y-2 flex-1 min-h-[40vh]">
              {getFilteredExercises().map((ex, idx) => {
                const isSelected = selectedExercises.includes(ex);
                return (
                  <div key={idx} onClick={() => toggleSelection(ex)} className={`flex items-center justify-between p-4 rounded-xl cursor-pointer transition-all border-2 ${isSelected ? 'border-primary bg-primary/10 shadow-sm dark:shadow-[0_0_10px_rgba(var(--primary),0.2)]' : 'border-border bg-card hover:border-primary/50'}`}>
                    <span className={`font-bold text-xs uppercase ${isSelected ? 'text-primary' : 'text-main dark:text-white'}`}>{ex}</span>
                    {isSelected ? <CheckSquare className="text-primary" size={20} /> : <Square className="text-muted" size={20} />}
                  </div>
                );
              })}
              {getFilteredExercises().length === 0 && (
                <div className="text-center p-8 opacity-50"><span className="font-black text-main dark:text-white uppercase tracking-widest text-xs">Exercício não encontrado</span></div>
              )}
            </div>
            
            <div className="p-4 bg-card/90 dark:bg-black/80 border-t border-border shrink-0 backdrop-blur-md">
              <button onClick={confirmSelection} disabled={selectedExercises.length === 0} className="w-full bg-primary text-on-primary font-black uppercase tracking-widest p-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-30 disabled:grayscale transition-all hover:scale-[1.02] shadow-md dark:shadow-[0_0_20px_rgba(var(--primary),0.3)]">
                {selectedExercises.length > 0 ? `EQUIPAR ${selectedExercises.length} EXERCÍCIO${selectedExercises.length > 1 ? 'S' : ''}` : 'SELECIONE NO ARSENAL'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL NOVO PROTOCOLO */}
      {isAddDayModalOpen && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm" onClick={() => setIsAddDayModalOpen(false)}></div>
          <div className="bg-card border-2 border-primary w-full max-w-sm p-6 rounded-2xl shadow-2xl dark:shadow-[0_0_30px_rgba(var(--primary),0.3)] relative z-10 animate-in zoom-in-95 duration-200">
            <h3 className="font-black uppercase tracking-widest text-primary mb-4 flex items-center gap-2"><Plus size={18} /> Novo Protocolo</h3>
            <input autoFocus type="text" placeholder="EX: A, B, PUSH..." className="w-full bg-input border-2 border-border p-4 rounded-xl outline-none focus:border-primary text-main dark:text-white font-black uppercase transition-all placeholder-muted/50 mb-6 text-center tracking-widest shadow-inner" value={newDayInput} onChange={(e) => setNewDayInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && confirmAddDay()} />
            <div className="flex gap-3">
              <button onClick={() => setIsAddDayModalOpen(false)} className="flex-1 p-3 rounded-xl border border-border text-muted font-bold uppercase text-xs hover:text-main dark:hover:text-white hover:bg-input transition-all">Cancelar</button>
              <button onClick={confirmAddDay} className="flex-1 p-3 rounded-xl bg-primary text-on-primary font-black uppercase text-xs hover:scale-105 transition-all shadow-md dark:shadow-[0_0_15px_rgba(var(--primary),0.4)]">Criar</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {isDeleteModalOpen && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 dark:bg-black/90 backdrop-blur-md" onClick={() => setIsDeleteModalOpen(false)}></div>
          <div className="bg-card border-2 border-red-500 w-full max-w-sm p-8 rounded-3xl shadow-2xl dark:shadow-[0_0_40px_rgba(239,68,68,0.2)] relative z-10 animate-in zoom-in-95 duration-200 text-center">
            <div className="w-16 h-16 bg-red-500/10 border-2 border-red-500 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="font-black uppercase tracking-widest text-red-500 mb-2 text-xl">Confirmar Exclusão</h3>
            <p className="text-muted text-sm font-bold mb-8 uppercase tracking-tighter">
              Você está prestes a apagar o protocolo <span className="text-main dark:text-white">"{activeDay}"</span> e todos os seus exercícios. Esta ação é irreversível.
            </p>
            <div className="flex flex-col gap-3">
              <button onClick={confirmDeleteDay} className="w-full p-4 rounded-xl bg-danger text-on-danger font-black uppercase text-xs transition-all shadow-md active:scale-95">
                DESTRUIR PROTOCOLO
              </button>
              <button onClick={() => setIsDeleteModalOpen(false)} className="w-full p-4 rounded-xl border border-border text-muted font-black uppercase text-xs hover:text-main dark:hover:text-white hover:bg-input transition-all">
                ABORTAR MISSÃO
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </main>
  );
};

export default ManageView;
