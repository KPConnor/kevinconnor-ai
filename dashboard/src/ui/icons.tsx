// Inline SVG icons (no icon library, no external requests). Decorative: aria-hidden unless given a title.
import type { ReactNode } from 'react';

const Svg = ({ children, className = 'h-6 w-6', fill = false }: { children: ReactNode; className?: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} fill={fill ? 'currentColor' : 'none'}
    stroke={fill ? 'none' : 'currentColor'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>);

type P = { className?: string };
export const IconUsers = ({ className }: P) => (
  <Svg className={className} fill><circle cx="12" cy="7.5" r="3.2" /><circle cx="5.5" cy="9" r="2.5" /><circle cx="18.5" cy="9" r="2.5" />
    <path d="M6.5 19.5c0-3.3 2.5-5.6 5.5-5.6s5.5 2.3 5.5 5.6z" /><path d="M1 18.5c0-2.6 1.9-4.4 4.3-4.4 1 0 1.9.3 2.6.8-1.2 1.1-2 2.6-2.2 4.4H1z" />
    <path d="M23 18.5c0-2.6-1.9-4.4-4.3-4.4-1 0-1.9.3-2.6.8 1.2 1.1 2 2.6 2.2 4.4H23z" /></Svg>);
export const IconTarget = ({ className }: P) => (
  <Svg className={className}><circle cx="11" cy="13" r="8.5" /><circle cx="11" cy="13" r="4.5" /><circle cx="11" cy="13" r="0.8" fill="currentColor" />
    <path d="M11 13l8.5-8.5M16.5 4.5h3v3" /></Svg>);
export const IconExit = ({ className }: P) => (
  <Svg className={className}><path d="M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" /><path d="M10 12h11M17 8l4 4-4 4" /></Svg>);
export const IconStar = ({ className }: P) => (
  <Svg className={className} fill><path d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.5 6.6-.7z" /></Svg>);
export const IconCoins = ({ className }: P) => (
  <Svg className={className}><ellipse cx="9" cy="6" rx="6" ry="2.5" /><path d="M3 6v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V6" />
    <path d="M3 10v4c0 1.4 2.7 2.5 6 2.5" /><ellipse cx="15" cy="14" rx="6" ry="2.5" /><path d="M9 14v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4" /></Svg>);
export const IconBuilding = ({ className }: P) => (
  <Svg className={className}><path d="M3 21h18" /><rect x="5" y="3" width="9" height="18" rx="1" /><path d="M14 9h4a1 1 0 0 1 1 1v11" />
    <path d="M8 7h3M8 11h3M8 15h3" /><path d="M16.5 13h.01M16.5 17h.01" /></Svg>);
export const IconBars = ({ className }: P) => (
  <Svg className={className} fill><rect x="3" y="12" width="4" height="9" rx="1" /><rect x="10" y="7" width="4" height="14" rx="1" /><rect x="17" y="3" width="4" height="18" rx="1" /></Svg>);
export const IconClipboard = ({ className }: P) => (
  <Svg className={className}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1" /><path d="M8.5 10h7M8.5 14h7M8.5 18h4" /></Svg>);
export const IconSwap = ({ className }: P) => (
  <Svg className={className}><path d="M4 8h15M15 4l4 4-4 4" /><path d="M20 16H5M9 12l-4 4 4 4" /></Svg>);
export const IconInfo = ({ className = 'h-4 w-4' }: P) => (
  <Svg className={className}><circle cx="12" cy="12" r="9.5" /><path d="M12 11v5.5" /><circle cx="12" cy="7.6" r="0.6" fill="currentColor" /></Svg>);
export const IconChevronDown = ({ className = 'h-4 w-4' }: P) => (<Svg className={className}><path d="M6 9l6 6 6-6" /></Svg>);
export const IconChevronRight = ({ className = 'h-3.5 w-3.5' }: P) => (<Svg className={className}><path d="M9 6l6 6-6 6" /></Svg>);
export const IconOrg = ({ className }: P) => (
  <Svg className={className}><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="9" r="2.3" /><path d="M7.5 17c.8-2.2 2.5-3.4 4.5-3.4s3.7 1.2 4.5 3.4" /></Svg>);
export const IconSliders = ({ className }: P) => (
  <Svg className={className}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></Svg>);
export const IconFlag = ({ className = 'h-3.5 w-3.5' }: P) => (
  <Svg className={className}><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" fill="currentColor" /></Svg>);
export const IconMenu = ({ className = 'h-5 w-5' }: P) => (<Svg className={className}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>);
export const IconSearch = ({ className = 'h-3.5 w-3.5' }: P) => (<Svg className={className}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></Svg>);
