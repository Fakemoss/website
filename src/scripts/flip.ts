// Plusieurs photos : à chaque clic, la carte se retourne et montre la suivante, placée juste avant sur la face cachée.
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLElement>('[data-flip]');
  const sides = button?.previousElementSibling as HTMLElement | null | undefined;
  if (!button || !sides || sides.getAnimations().length) return; // elle tourne déjà
  const photos = [...sides.querySelectorAll('img')];
  const turn = Number(sides.dataset.turn ?? 0) + 1;
  const face = String(turn % 2);
  const next = photos[turn % photos.length];
  for (const photo of photos) {
    if (photo.dataset.face === face) delete photo.dataset.face;
    photo.ariaHidden = String(photo !== next);
  }
  next.dataset.face = face;
  sides.dataset.turn = String(turn);
  sides.style.transform = `rotateY(${turn * 180}deg)`;
  // La flèche s'efface pendant le mouvement.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) button.firstElementChild!.animate({ opacity: [0, 0, 1], offset: [0, 0.75, 1] }, 1200);
});
