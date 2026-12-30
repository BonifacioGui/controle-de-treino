import Weekly from '../../features/Weekly';
import React, { useState, useEffect, useMemo } from 'react';
import { Search } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

// 🛠️ Importando as lógicas pesadas
import { daysBetweenLocalDates, formatLocalDate, getLocalDateKey, normalizeLocalDateKey } from '../../utils/dateUtils';
import { calculateCompletedVolume } from '../../utils/sessionModel';
import { getMuscleVolumeDistribution, lastTrainingByGroup } from '../../utils/muscleVolumeModel';
import {
  getSemanticHallOfFame,
  getSemanticLoadSeries,
  getTrackableExerciseNames,
} from '../../utils/statsPerformanceModel';

// 🧩 Importando os Módulos (Nossos novos soldados)
import MuscleHeatmap from '../profile/MuscleHeatmap';
import BiometryChart from './BiometryChart';
import VolumeChart from './VolumeChart';
import TopRecords from './TopRecords';
import ExerciseSearchModal from '../workout/ExerciseSearchModal';

// Componente auxiliar de Seção (mantido para padronizar blocos internos)
const Section = ({ title, children, h = "h-48" }) => (
  <section className="space-y-2">
    <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-black text-muted uppercase tracking-[0.16em] flex items-center gap-2">
            {title}
        </h3>
    </div>
    <div className={`bg-card border border-border p-3 rounded-2xl ${h} w-full min-w-0 backdrop-blur-md relative shadow-inner overflow-hidden`}>
      {children}
    </div>
  </section>
);

const StatsView = ({ bodyHistory, history, workoutData, setIsModalOpen, gender }) => {
  const [selectedExercise, setSelectedExercise] = useState('');
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);

  // Sincroniza o modal com o elemento pai (caso exista)
  useEffect(() => { setIsModalOpen?.(isSelectorOpen); }, [isSelectorOpen, setIsModalOpen]);

  // 🧠 Processamento Central de Dados
  const { biometry, volume, muscleDistribution, intervals, hallOfFame, exercises, recentWorkoutsCount, recentVolume, recentRecords } = useMemo(() => {
    const h = Array.isArray(history) ? history : [];
    const b = Array.isArray(bodyHistory) ? bodyHistory : [];
    const referenceDateKey = getLocalDateKey();
    
    // 1. Biometria
    const biometry = b.map(e => ({ 
      date: formatLocalDate(normalizeLocalDateKey(e.date), { day: '2-digit', month: '2-digit' }),
      peso: parseFloat(e.weight) || null,
      bf: parseFloat(e.bf) || null,
      lean_mass: parseFloat(e.lean_mass) || null,
      cintura: parseFloat(e.waist) || null,
      quadril: parseFloat(e.hip) || null,
      peito: parseFloat(e.chest) || null,
      ombro: parseFloat(e.shoulder) || null,
      arm_l: parseFloat(e.arm_left) || null,
      arm_r: parseFloat(e.arm_right) || null,
      leg_l: parseFloat(e.leg_left) || null,
      leg_r: parseFloat(e.leg_right) || null,
      calf_l: parseFloat(e.calf_left) || null,
      calf_r: parseFloat(e.calf_right) || null
    })).reverse();

    // 2. Heatmap, Volume & Consistência
    const muscleDistribution = getMuscleVolumeDistribution(h, { referenceDateKey });
    let recentCount = 0, recentVolume = 0, recentRecords = 0;

    const volume = h.map(s => {
      const daysAgo = daysBetweenLocalDates(s.dateKey, referenceDateKey);
      const isRecent = daysAgo !== null && daysAgo >= 0 && daysAgo < 30;
      const vol = Number(s.totalVolume) || s.exercises.reduce(
        (sum, exercise) => sum + calculateCompletedVolume(exercise.sets || [], exercise),
        0,
      );
      
      if (isRecent) {
        recentCount++;
        recentVolume += vol;
        recentRecords += Number(s.prsBroken) || 0;
      }
      return { date: formatLocalDate(s.dateKey, { day: '2-digit', month: '2-digit' }), volume: Math.round(vol), full: s.dateKey };
    }).filter(v => v.volume > 0).reverse();

    return {
      biometry, volume, recentWorkoutsCount: recentCount, recentVolume, recentRecords,
      muscleDistribution,
      intervals: lastTrainingByGroup(h, referenceDateKey),
      hallOfFame: getSemanticHallOfFame(h, workoutData),
      exercises: getTrackableExerciseNames(h, workoutData),
    };
  }, [history, bodyHistory, workoutData]);

  // Filtro de Carga Baseado no Exercício Selecionado
  const loadData = useMemo(() => {
    if (!selectedExercise) return [];
    return getSemanticLoadSeries(history, selectedExercise, workoutData)
      .reverse() // History arrives newest first, including sessions on the same day.
      .map((entry) => ({
        date: formatLocalDate(entry.dateKey, { day: '2-digit', month: '2-digit' }),
        carga: entry.canonicalLoad,
        full: entry.dateKey,
      }))
      .sort((a, b) => a.full.localeCompare(b.full));
  }, [history, selectedExercise, workoutData]);


  return (
    <main className="relative space-y-6 pb-24 font-sans">
      <Weekly history={history} plan={workoutData} />
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-base font-semibold text-main">Últimos 30 dias</h2>
        <div className="mt-4 grid grid-cols-[1fr_1.4fr_1fr] gap-2">
          {[
            ['Treinos', recentWorkoutsCount],
            ['Volume (kg)', Math.round(recentVolume).toLocaleString('pt-BR')],
            ['Recordes', recentRecords],
          ].map(([label, value]) => <div key={label}>
            <strong className="block break-words text-xl font-bold tracking-tight text-main tabular-nums sm:text-3xl">{value}</strong>
            <span className="text-xs text-muted">{label}</span>
          </div>)}
        </div>
        {!recentWorkoutsCount && <p className="mt-4 text-sm text-muted">Seu próximo treino concluído aparecerá aqui.</p>}
      </section>
      <Section title="Volume por grupo muscular" h="auto">
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
          {muscleDistribution.map((muscle) => (
            <div
              key={muscle.name}
              aria-label={`${muscle.name}: ${muscle.percentage}% do volume, ${Math.round(muscle.volume).toLocaleString('pt-BR')} kg`}
              className="relative overflow-hidden rounded-xl border border-border bg-input/30 p-2 transition-all duration-500"
            >
              <div
                aria-hidden="true"
                className="absolute bottom-0 left-0 w-full bg-primary opacity-15 transition-all duration-1000"
                style={{ height: `${muscle.percentage}%` }}
              />
              <div className="relative z-10">
                <span className="block text-xs font-black uppercase text-muted">{muscle.name}</span>
                <div className="flex flex-wrap items-baseline justify-between gap-x-1">
                  <span className="text-sm font-black text-main">{muscle.percentage}%</span>
                  <span className="text-[9px] font-bold text-muted">
                    {Math.round(muscle.volume).toLocaleString('pt-BR')} kg
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>
      
      {/* HEATMAP DO CORPO (Seu componente original) */}
      <details className="rounded-2xl border border-border bg-card px-4 text-sm">
        <summary className="cursor-pointer py-4 font-semibold text-main">Último treino por grupo muscular</summary>
        <p className="mb-3 text-xs text-muted">Intervalo desde a última série registrada no grupo principal. Não mede recuperação física.</p>
        <div className="grid grid-cols-2 gap-2 pb-4">
          {intervals.map(({ group, days }) => <div key={group} className="rounded-xl bg-input p-3">
            <p className="text-xs font-semibold text-muted">{group}</p>
            <p className="font-bold text-main">{days == null ? 'Sem registro' : days === 0 ? 'Hoje' : days === 1 ? 'Ontem' : `Há ${days} dias`}</p>
          </div>)}
        </div>
      </details>
      <MuscleHeatmap history={history} profileGender={gender} />
      
      {/* MÓDULOS EXTRAÍDOS (Nossa arquitetura limpa em ação) */}
      <BiometryChart data={biometry} />
      <VolumeChart data={volume} />
      <TopRecords records={hallOfFame} />

      {/* EVOLUÇÃO DE CARGA INDIVIDUAL */}
      <section className="space-y-3">
        <button 
          onClick={() => setIsSelectorOpen(true)} 
          className="touch-target w-full bg-card border border-success/30 text-success text-xs font-black p-3 rounded-xl flex justify-between items-center uppercase active:scale-95 shadow-sm transition-all hover:bg-success/5"
        >
          {selectedExercise || "SELECIONAR EXERCÍCIO"} <Search size={14} />
        </button>
        
        <Section title="Evolução da carga total" h="h-auto">
          <div className="w-full h-56 mt-4">
            {selectedExercise && loadData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 320, height: 200 }}>
                <LineChart data={loadData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="var(--chart-text)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--chart-text)" fontSize={11} tickLine={false} tickFormatter={(val) => `${val}kg`} width={48} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--chart-tooltip-bg)', border: '1px solid var(--chart-tooltip-border)', color: 'var(--text-main)', fontSize: '12px', borderRadius: '10px' }}
                    labelStyle={{ color: 'var(--chart-text)' }}
                    itemStyle={{ color: 'var(--chart-secondary)', fontWeight: 'bold' }}
                    formatter={(value) => [`${value} kg`, 'Maior carga total']}
                  />
                  {/* Se tiver apenas 1 ponto, a bolinha vai aparecer graças a esse "dot" */}
                  <Line type="monotone" dataKey="carga" stroke="var(--chart-secondary)" strokeWidth={3} dot={{ fill: 'var(--chart-secondary)', r: 4 }} activeDot={{ r: 6, stroke: 'var(--chart-tooltip-bg)', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-muted text-xs uppercase border-2 border-dashed border-border rounded-xl">
                {selectedExercise ? "DADOS INSUFICIENTES PARA O GRÁFICO" : "AGUARDANDO SELEÇÃO..."}
              </div>
            )}
          </div>
        </Section>
      </section>

      {/* MODAL EXTERNO */}
      {isSelectorOpen && (
        <ExerciseSearchModal 
          exercises={exercises}
          allowCustom={false}
          onSelect={setSelectedExercise} 
          onClose={() => setIsSelectorOpen(false)} 
        />
      )}
    </main>
  );
};

export default StatsView;
