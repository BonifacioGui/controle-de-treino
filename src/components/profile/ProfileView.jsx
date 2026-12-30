import {identities} from '../../features/identity';
import Circle from "../../features/Circle";
import DevicePanel from '../../features/DevicePanel';
import Collection from '../../features/Collection';
import DataCenter from './DataCenter';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { calculateStats } from '../../utils/rpgSystem';
import { getLocalDateKey, normalizeLocalDateKey } from '../../utils/dateUtils';
import { parseDecimalInput } from '../../utils/numberUtils';
import {
  calculateBmi,
  calculateWaistHipRatio,
  formatBiometricValue,
} from '../../utils/biometricsModel';
import { readUserStoredJSON, writeUserStoredJSON, readUserStoredText, STORAGE_KEYS, writeUserStoredText } from '../../utils/storage';
import {
  getClassDetails,
  getGoalLabels,
  getProfileFocus,
  getUserGoalIds,
  normalizeGender,
  toCompatibleProfileGoals,
} from '../../utils/profileMetadata';

// Importando o exército de componentes que criamos:
import ProfileHeader from './ProfileHeader';
import BiometricsDashboard from './BiometricsDashboard';
import BodyScanner from './BodyScanner';
import ProfileSettingsModal from './ProfileSettingsModal';
import ClassDetailsDialog from './ClassDetailsDialog';
import CharacterSheet from '../rpg/CharacterSheet'; 
import BadgeList from '../rpg/BadgeList';
import QuestBoard from '../rpg/QuestBoard';

const ProfileView = ({ dataCenter, userId, userMetadata, stats, history, bodyHistory = [], deleteEntry }) => {
  
  // ================= ESTADOS =================
  const paths = useMemo(() => identities(history || []), [history]);
  const [preferred, setPreferred] = useState(() => userId ? readUserStoredText(userId, 'identity', '') : '');
  const activeClass = paths.find(([name, n, t]) => preferred === name && n >= t);
  const [avatarUrl, setAvatarUrl] = useState(() => userMetadata?.avatar_url || userMetadata?.picture || userMetadata?.photo || (userId ? readUserStoredText(userId, STORAGE_KEYS.avatar, '') : '') || null);
  const [isEditing, setIsEditing] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false); 
  const [editForm, setEditForm] = useState({
    username: userMetadata?.username || '',
    birthdate: userMetadata?.birthdate || '',
    height: userMetadata?.height || '',
    goals: getUserGoalIds(userMetadata),
    gender: normalizeGender(userMetadata?.gender),
    class: userMetadata?.class || 'warrior',
    target_weight: userMetadata?.target_weight || '',
  });
  const [isSaving, setIsSaving] = useState(false);

  const [showBioForm, setShowBioForm] = useState(false);
  const [bioDate, setBioDate] = useState(getLocalDateKey);
  const [bioWeight, setBioWeight] = useState(''); const [bioBf, setBioBf] = useState(''); const [bioWaist, setBioWaist] = useState(''); const [bioAbdomen, setBioAbdomen] = useState(''); const [bioHip, setBioHip] = useState(''); 
  const [bioChest, setBioChest] = useState(''); const [bioShoulder, setBioShoulder] = useState('');
  const [bioArmL, setBioArmL] = useState(''); const [bioArmR, setBioArmR] = useState(''); const [bioLegL, setBioLegL] = useState(''); const [bioLegR, setBioLegR] = useState(''); const [bioCalfL, setBioCalfL] = useState(''); const [bioCalfR, setBioCalfR] = useState('');
  const [bioNote, setBioNote] = useState(''); 

  const [isSavingBio, setIsSavingBio] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [, setIsUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showClassDetails, setShowClassDetails] = useState(false);


  const sortedBody = [...bodyHistory].sort((a, b) => normalizeLocalDateKey(b.date).localeCompare(normalizeLocalDateKey(a.date)));
  const latestBio = sortedBody[0] || null;

  // ================= LÓGICA E CÁLCULOS =================
  const calculatedLeanMass = useMemo(() => {
    const w = parseDecimalInput(bioWeight); const bf = parseDecimalInput(bioBf);
    if (w > 0 && bf !== null && bf >= 0) return (w - (w * (bf / 100))).toFixed(1);
    return '--';
  }, [bioWeight, bioBf]);

  const rpgData = useMemo(() => {
    try { return calculateStats(history || []); } catch { return { level: 1, STR: {level: 1}, DEX: {level: 1}, VIT: {level: 1}, CHA: {level: 1} }; }
  }, [history]);

  const levelStats = useMemo(() => ({
    level: rpgData.level,
    xp: rpgData.xp,
    title: rpgData.title,
    progress: rpgData.nextLevelProgress,
    xpRemaining: rpgData.xpRemaining,
    ...stats,
  }), [rpgData, stats]);

  const { age, imc, rcq, currentWeight, goalProgress, isGoalMet } = useMemo(() => {
    const sm = userMetadata || {};
    let cAge = '--';
    if (sm.birthdate) {
      const bD = new Date(sm.birthdate); const td = new Date();
      cAge = td.getFullYear() - bD.getFullYear();
      if (td.getMonth() < bD.getMonth() || (td.getMonth() === bD.getMonth() && td.getDate() < bD.getDate())) cAge--;
    }
    let wToUse = stats?.latest?.weight && stats.latest.weight !== '--' ? stats.latest.weight : sm.starting_weight;
    const w = parseDecimalInput(wToUse);
    const cImc = formatBiometricValue(calculateBmi(w, sm.height), 1);
    const cRcq = formatBiometricValue(calculateWaistHipRatio(latestBio?.waist, latestBio?.hip), 2);
    let prog = null; let gMet = false;
    if (sm.target_weight && w) {
      const target = parseFloat(sm.target_weight); const start = parseFloat(sm.starting_weight) || (target > w ? w - 10 : w + 10); 
      if (target === w) { prog = 100; gMet = true; } 
      else { prog = Math.max(0, Math.min(100, ((Math.abs(start - target) - Math.abs(w - target)) / Math.abs(start - target)) * 100)).toFixed(0); }
    }
    return { age: cAge, imc: cImc, rcq: cRcq, currentWeight: wToUse || '--', goalProgress: prog, isGoalMet: gMet };
  }, [userMetadata, stats, latestBio]);

  const profileIdentity = useMemo(() => {
    const classDetails = getClassDetails(userMetadata);
    return {
      classDetails,
      classLabel: classDetails.label,
      classDescription: classDetails.description,
      goalLabels: getGoalLabels(userMetadata),
      focusLabel: getProfileFocus(userMetadata),
    };
  }, [userMetadata]);

  const donutData = useMemo(() => {
    const w = parseDecimalInput(latestBio?.weight);
    const bf = parseDecimalInput(latestBio?.bf);
    if (w > 0 && bf !== null && bf >= 0) {
      const fat = w * (bf / 100);
      return [ { name: 'Massa Magra', value: parseFloat((w - fat).toFixed(1)), color: 'rgb(var(--primary))' }, { name: 'Massa Gorda', value: parseFloat(fat.toFixed(1)), color: 'rgb(var(--secondary))' } ];
    }
    return null;
  }, [latestBio]);

  // ================= FUNÇÕES DE AÇÃO =================

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (import.meta.env.MODE === 'beta') return setFeedback('Fotos de perfil estão desativadas no Beta.');
    setIsUploadingAvatar(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!userId || session?.user?.id !== userId) throw new Error('Confira a conta ativa.');
      const oldFile = userMetadata?.avatar_url?.split('/avatars/')[1];
      const fileExt = file.name.split('.').pop();
      const fileName = `${userId}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: false });

      if (uploadError) throw uploadError;

      // 4. ATUALIZA O PERFIL AUTOMATICAMENTE
      const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
      const newUrl = data.publicUrl;

      const { error: updateError } = await supabase.auth.updateUser({ 
        data: { avatar_url: newUrl } 
      });

      if (updateError) throw updateError;
      setAvatarUrl(newUrl);
      writeUserStoredText(userId, STORAGE_KEYS.avatar, newUrl);
      if (oldFile?.startsWith(userId + '-') && !oldFile.includes('/') && oldFile !== fileName) {
        await supabase.storage.from('avatars').remove([oldFile]);
      }
      
      window.location.reload(); 

    } catch (error) {
      setFeedback(`Não foi possível atualizar a foto. Tente novamente. ${error.message}`);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const payload = { 
        username: editForm.username, 
        birthdate: editForm.birthdate, 
        height: editForm.height ? parseFloat(editForm.height) : null, 
        ...toCompatibleProfileGoals(editForm.goals),
        gender: editForm.gender,
        class: editForm.class,
        target_weight: editForm.target_weight ? parseFloat(editForm.target_weight) : null
      };

      const { error } = await supabase.auth.updateUser({ data: payload });
      
      if (error) throw error;
      
      setIsEditing(false);
      setTimeout(() => {
        window.location.reload(); 
      }, 300);

    } catch (error) { 
      setFeedback(`Não foi possível salvar o perfil. Seus dados anteriores continuam seguros. ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleForm = () => {
    if (showBioForm) {
      setBioDate(getLocalDateKey()); setBioWeight(''); setBioBf(''); setBioWaist(''); setBioAbdomen(''); setBioHip(''); setBioChest(''); setBioShoulder(''); setBioArmL(''); setBioArmR(''); setBioLegL(''); setBioLegR(''); setBioCalfL(''); setBioCalfR(''); setBioNote('');
    }
    setShowBioForm(!showBioForm);
  };

  const handleEditBio = (b) => {
    if (b.date) setBioDate(normalizeLocalDateKey(b.date));
    setBioWeight(b.weight || ''); setBioBf(b.bf || ''); setBioWaist(b.waist || ''); setBioAbdomen(b.abdomen || ''); setBioHip(b.hip || ''); setBioChest(b.chest || ''); setBioShoulder(b.shoulder || ''); setBioArmL(b.arm_left || ''); setBioArmR(b.arm_right || ''); setBioLegL(b.leg_left || ''); setBioLegR(b.leg_right || ''); setBioCalfL(b.calf_left || ''); setBioCalfR(b.calf_right || ''); setBioNote(b.note || '');
    setShowBioForm(true); 
  };

  const handleSaveBiometrics = async () => {
    if (!bioWeight) { setFeedback('Informe ao menos o peso para salvar esta medição.'); return; }
    setIsSavingBio(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!userId || session?.user?.id !== userId) throw new Error('Confira a conta ativa.');
      const payload = {
        user_id: session.user.id, date: bioDate, weight: parseDecimalInput(bioWeight), bf: parseDecimalInput(bioBf), lean_mass: calculatedLeanMass !== '--' ? parseDecimalInput(calculatedLeanMass) : null, waist: parseDecimalInput(bioWaist), abdomen: parseDecimalInput(bioAbdomen), hip: parseDecimalInput(bioHip), chest: parseDecimalInput(bioChest), shoulder: parseDecimalInput(bioShoulder), arm_left: parseDecimalInput(bioArmL), arm_right: parseDecimalInput(bioArmR), leg_left: parseDecimalInput(bioLegL), leg_right: parseDecimalInput(bioLegR), calf_left: parseDecimalInput(bioCalfL), calf_right: parseDecimalInput(bioCalfR), note: bioNote.trim() || null
      };
      if (import.meta.env.MODE === 'beta') {
        const rows = readUserStoredJSON(userId, STORAGE_KEYS.bodyHistory, []);
        const previous = rows.find(row => row.date === bioDate);
        writeUserStoredJSON(userId, STORAGE_KEYS.bodyHistory,
          [{ ...payload, id: previous?.id ?? crypto.randomUUID() }, ...rows.filter(row => row.date !== bioDate)]
            .sort((a,b) => b.date.localeCompare(a.date)));
        window.location.reload();
        return;
      }
      const { error } = await supabase.from('body_stats').upsert(payload, { onConflict: 'user_id,date' });
      if (error) throw error;
      window.location.reload();
    } catch (err) { setFeedback(`Não foi possível salvar a medição. Os dados anteriores continuam seguros. ${err.message}`); setIsSavingBio(false); }
  };

  const requestDelete = (id, type) => setItemToDelete({ id, type });

  // ================= RENDERIZAÇÃO DO MAESTRO =================
  return (
    <div className="space-y-6 animate-in fade-in duration-500 font-sans pb-24 relative px-1">
      
      <ProfileHeader 
        userMetadata={userMetadata} avatarUrl={avatarUrl} handleImageUpload={handleImageUpload} 
        setIsEditing={setIsEditing} goalProgress={goalProgress} isGoalMet={isGoalMet} 
        classLabel={activeClass?.[0] || profileIdentity.classLabel}
        classDescription={activeClass ? activeClass[1] + ' ' + activeClass[3] : profileIdentity.classDescription}
        goalLabels={profileIdentity.goalLabels}
        focusLabel={profileIdentity.focusLabel}
        stats={levelStats}
        onExplainClass={() => setShowClassDetails(true)}
      />

      {dataCenter && <DataCenter userId={userId} {...dataCenter} />}

      {feedback && <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/50 bg-warning/10 p-4 text-sm text-muted"><AlertTriangle className="shrink-0 text-warning" size={19} /><div className="flex-1">{feedback}</div><button type="button" onClick={() => setFeedback('')} aria-label="Fechar aviso" className="font-black text-main">×</button></div>}

      <BiometricsDashboard 
        age={age} currentWeight={currentWeight} latestBio={latestBio}
        imc={imc} rcq={rcq} donutData={donutData}
      />

      <BodyScanner 
        showBioForm={showBioForm} handleToggleForm={handleToggleForm} bioDate={bioDate} setBioDate={setBioDate}
        bioWeight={bioWeight} setBioWeight={setBioWeight} bioBf={bioBf} setBioBf={setBioBf} calculatedLeanMass={calculatedLeanMass}
        bioWaist={bioWaist} setBioWaist={setBioWaist} bioAbdomen={bioAbdomen} setBioAbdomen={setBioAbdomen} bioHip={bioHip} setBioHip={setBioHip}
        bioChest={bioChest} setBioChest={setBioChest} bioShoulder={bioShoulder} setBioShoulder={setBioShoulder}
        bioArmL={bioArmL} setBioArmL={setBioArmL} bioArmR={bioArmR} setBioArmR={setBioArmR} bioLegL={bioLegL} setBioLegL={setBioLegL} bioLegR={bioLegR} setBioLegR={setBioLegR}
        bioCalfL={bioCalfL} setBioCalfL={setBioCalfL} bioCalfR={bioCalfR} setBioCalfR={setBioCalfR} bioNote={bioNote} setBioNote={setBioNote}
        handleSaveBiometrics={handleSaveBiometrics} isSavingBio={isSavingBio} sortedBody={sortedBody} 
        handleEditBio={handleEditBio} requestDelete={requestDelete}
      />

      <DevicePanel key={userId} userId={userId} />
      {dataCenter && <Circle key={`circle-${userId}`} history={history} plan={dataCenter.plan} dataCenter={dataCenter} />}
      <details className="v2-panel"><summary>Conheça o SOLO PRO</summary><p className="text-sm">Proposta em estudo · R$ 9,90 por mês. Nenhuma cobrança ativa.</p><p className="my-3">Grátis · treino, histórico, recordes, sincronização, backup, recuperação e gamificação básica.</p><p>PRO · progressão avançada, relatórios, personalização, chefes exclusivos e mais análises por IA.</p></details>
      <Collection paths={paths} active={activeClass?.[0]} history={history || []} onSelect={name => {
        setPreferred(name);
        if (userId) writeUserStoredText(userId, 'identity', name);
      }} />
      <details className="v2-panel"><summary>Atributos, conquistas e missões</summary><CharacterSheet history={history} stats={stats} rpgData={rpgData} />
      <BadgeList history={history} stats={stats} rpgData={rpgData} />
      <QuestBoard userId={userId} /></details>

      <ProfileSettingsModal 
        isEditing={isEditing} setIsEditing={setIsEditing} editForm={editForm} setEditForm={setEditForm} 
        showCalendar={showCalendar} setShowCalendar={setShowCalendar} handleSaveProfile={handleSaveProfile} isSaving={isSaving} 
      />

      {showClassDetails && (
        <ClassDetailsDialog
          classDetails={profileIdentity.classDetails}
          onClose={() => setShowClassDetails(false)}
          onEdit={() => { setShowClassDetails(false); setIsEditing(true); }}
        />
      )}

      {itemToDelete && createPortal(
        <div className="fixed inset-0 z-[9999] flex justify-center items-center p-4">
          <div className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm" onClick={() => setItemToDelete(null)}></div>
          <div className="bg-card border-2 border-red-500/50 w-full max-w-xs rounded-3xl shadow-2xl dark:shadow-[0_0_50px_rgba(239,68,68,0.2)] relative z-10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center space-y-4">
              <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto border border-red-500/30">
                <AlertTriangle size={32} className="text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-red-500 uppercase tracking-widest">Excluir medição?</h3>
                <p className="text-[10px] text-muted font-bold uppercase tracking-widest mt-2 leading-relaxed">
                  A medição será removida da sua conta e deste aparelho.
                </p>
              </div>
              <div className="flex gap-3 pt-4 border-t border-border/50">
                <button onClick={() => setItemToDelete(null)} className="flex-1 py-3 rounded-xl border border-border text-muted font-black uppercase text-xs hover:bg-input hover:text-main dark:hover:text-white transition-all active:scale-95 shadow-sm">
                  Cancelar
                </button>
                <button onClick={async () => {
                  try {
                    await deleteEntry(itemToDelete.id, itemToDelete.type);
                  } catch {
                    setFeedback('Exclusão não confirmada. Confira a conexão e sincronize antes de tentar novamente.');
                  } finally {
                    setItemToDelete(null);
                  }
                }} className="flex-1 py-3 rounded-xl bg-danger/10 border border-danger text-danger font-black uppercase text-xs hover:bg-danger hover:text-on-danger transition-all shadow-sm active:scale-95">
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default ProfileView;
