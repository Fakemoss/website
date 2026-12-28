// L'état de pourriture du site pour ce visiteur, de 0 (propre) à 1 (au pire) : mould.ts le mesure, la petite chaîne sous « Fake Moss » le montre (moss.ts).
export const DAY = 24 * 3600; // secondes après la première spore : la page redevient propre
export const rot = { level: 0, alive: false }; // alive : la moisissure tourne (pas sans WebGL 2, ni si moins d'animations est demandé)
try {
  const { since, level } = JSON.parse(localStorage.getItem('mould') ?? '{}');
  if (level > 0 && Date.now() / 1000 - since < DAY) rot.level = Math.min(1, level);
} catch { /* stockage bloqué ou abîmé */ }
