import type { PackageKind } from '../sim/tuning';

const ICON: Record<PackageKind, string> = {
  normal: '<rect x="5" y="7" width="30" height="24" rx="3" fill="#dca564"/><rect x="16.5" y="7" width="7" height="24" fill="#f5dca8" stroke-width="2"/>',
  fragile: '<rect x="7" y="4" width="26" height="28" rx="3" fill="#dff4ff"/><path d="M15 10h10c0 6-2 9-5 9s-5-3-5-9zM20 19v7M16 26.500h8" fill="#f0412f" stroke-width="2"/>',
  heavy: '<path d="M10 15h20l5 17H5z" fill="#6b7389"/><circle cx="20" cy="9.500" r="4.500" fill="none"/><path d="M15 25h10" stroke="#ffd02e" stroke-width="4"/>',
  bouncy: '<rect x="6" y="5" width="28" height="26" rx="9" fill="#ff5fa2"/><circle cx="15" cy="15" r="3.600" fill="#fff" stroke-width="2"/><circle cx="25" cy="15" r="3.600" fill="#fff" stroke-width="2"/><path d="M15 23q5 4 10 0" fill="none"/>',
  ticking: '<rect x="5" y="12" width="30" height="20" rx="3" fill="#e8352a"/><path d="M12 12v20M28 12v20" stroke="#ffd02e" stroke-width="4"/><circle cx="20" cy="16" r="10" fill="#fff"/><path d="M20 10v6l4 2" fill="none"/>',
};
export const packageIcon = (k: PackageKind) => `<svg viewBox="0 0 40 36" fill="none" stroke="#15101c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;
export const star = (on: boolean) => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l5.200 11.200 12.200 1.500-9 8.400 2.300 12.100L20 30.200 9.300 36.200l2.300-12.100-9-8.400 12.200-1.500z"/></svg>`;
export const stars = (n: number) => `<span class="stars" role="img" aria-label="${n} von 3 Sternen">${[1, 2, 3].map(i => star(i <= n)).join('')}</span>`;
