import { calculateSetCanonicalVolume } from './loadModel';

export const calculateSessionVolume = (session) => {
    if (!session.exercises) return 0;
    return session.exercises.reduce((acc, ex) => {
       if (!ex.sets) return acc;
       return acc + ex.sets.reduce((sAcc, s) => {
         if (!s.completed) return sAcc;
         return sAcc + calculateSetCanonicalVolume(s, ex);
       }, 0);
    }, 0);
};
