import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 18): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const IconSearch = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
export const IconX = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M18 6 6 18M6 6l12 12" /></svg>
);
export const IconChevronDown = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m6 9 6 6 6-6" /></svg>
);
export const IconChevronRight = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m9 6 6 6-6 6" /></svg>
);
export const IconSliders = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h7M15 18h5" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="13" cy="18" r="2" /></svg>
);
export const IconStar = ({ size = 18, filled = false, ...p }: P & { filled?: boolean }) => (
  <svg {...base(size)} {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3Z" />
  </svg>
);
export const IconPlus = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconCheck = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m5 12.5 4.2 4.2L19 7" /></svg>
);
export const IconDownload = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" /></svg>
);
export const IconCompare = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 4v16M16 4v16M4 8h4M4 16h4M16 8h4M16 16h4" /><path d="m8 7 8-3M8 17l8 3" /></svg>
);
export const IconReset = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 4v6h6M20 20v-6h-6" /><path d="M5.5 15a8 8 0 0 0 13 -3M18.5 9A8 8 0 0 0 5.5 12" /></svg>
);
export const IconArrowUp = ({ size = 14, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 19V5m0 0-6 6m6-6 6 6" /></svg>
);
export const IconArrowDown = ({ size = 14, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 5v14m0 0 6-6m-6 6-6-6" /></svg>
);
export const IconArrowUpRight = ({ size = 16, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 17 17 7M8 7h9v9" /></svg>
);
export const IconInfo = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
);
export const IconBasketball = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M3.5 9.5c4 1 8 4 10.5 10M9 3.5c3.5 3.5 6 8.5 6.5 15.5M20 10c-5 .5-10 3.5-13 9M20.5 14c-4-2-9-2.5-14-.5" /></svg>
);
export const IconFilter = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 5h16l-6.2 7.3V19l-3.6 1.5v-8.2L4 5Z" /></svg>
);
export const IconGrid = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
);
export const IconTrophy = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M9 17h6v4H9z" /></svg>
);
export const IconUsers = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5" /></svg>
);
export const IconUpload = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 16V4m0 0 4 4m-4-4L8 8M4 20h16" /></svg>
);
export const IconCopy = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
);
export const IconTrash = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
);
export const IconEdit = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
);
export const IconSun = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" /></svg>
);
export const IconMoon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" /></svg>
);
export const IconGrip = ({ size = 16, ...p }: P) => (
  <svg {...base(size)} {...p} fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>
);
export const IconRefresh = ({ size = 16, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20 11a8 8 0 0 0-14.8-3.7L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.8 3.7L21 15"/><path d="M21 20v-5h-5"/></svg>
);
