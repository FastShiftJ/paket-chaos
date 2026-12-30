import './ui/style.css';
import { Game } from './game';

const go = document.getElementById('go') as HTMLButtonElement;
Game.create().then(game => {
  go.disabled = false; go.textContent = 'Los!';
  const start = () => {
    if (game.running) return;
    document.getElementById('start')!.classList.add('gone');
    document.getElementById('hud')!.hidden = false;
    go.blur(); game.start();
  };
  go.addEventListener('click', start);
  addEventListener('keydown', e => { if (e.code === 'Enter' && !game.running) { e.preventDefault(); start(); } });
  (window as unknown as { game: Game }).game = game;
}).catch(err => {
  console.error(err);
  go.textContent = 'Start fehlgeschlagen';
  document.getElementById('lead')!.textContent = 'Dieser Browser konnte die 3D-Grafik oder die Physik nicht starten. Bitte Seite neu laden oder einen aktuellen Browser verwenden.';
});
