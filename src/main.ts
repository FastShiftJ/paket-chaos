import './ui/style.css';
import { Game } from './game';

const go = document.getElementById('go') as HTMLButtonElement, track = document.getElementById('go-track') as HTMLButtonElement;
Game.create().then(game => {
  go.disabled = false; go.textContent = 'Los!'; track.hidden = false; go.focus({ preventScroll: true });
  const start = async (level: 'town' | 'track') => {
    if (game.running) return;
    go.blur(); track.blur();
    document.getElementById('hud')!.hidden = false;
    await game.start(level);
    document.getElementById('start')!.classList.add('gone');
  };
  go.addEventListener('click', () => start('town'));
  track.addEventListener('click', () => start('track'));
  (window as unknown as { game: Game }).game = game;
}).catch(err => {
  console.error(err);
  go.textContent = 'Start fehlgeschlagen';
  document.getElementById('lead')!.textContent = 'Dieser Browser konnte die 3D-Grafik oder die Physik nicht starten. Bitte Seite neu laden oder einen aktuellen Browser verwenden.';
});
