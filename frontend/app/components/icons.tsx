export type IconName = "dashboard" | "chat" | "review" | "upload" | "chevron" | "arrow" | "file" | "clock" | "alert" | "trash" | "menu" | "close" | "refresh" | "check" | "external" | "customers";

const paths: Record<IconName, React.ReactNode> = {
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="4.5" rx="1.4"/><rect x="13.5" y="10.5" width="7" height="10" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/></>,
  chat: <><path d="M20 11.2a7.7 7.7 0 0 1-8 7.3 8.8 8.8 0 0 1-3.7-.8L4 19l1.4-3.4A7 7 0 0 1 4 11.2 7.7 7.7 0 0 1 12 4a7.7 7.7 0 0 1 8 7.2Z"/><path d="M8 11h8M8 14h5"/></>,
  review: <><path d="m8 12.5 2.4 2.4L16.5 9"/><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V2M20.5 12H22"/></>,
  upload: <><path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M4.5 14.5v4A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-4"/></>,
  chevron: <path d="m8 10 4 4 4-4"/>,
  arrow: <><path d="M4.5 12h14"/><path d="m12.5 6 6 6-6 6"/></>,
  file: <><path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6"/></>,
  clock: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/></>,
  alert: <><path d="M12 3.5 21 20H3z"/><path d="M12 9v5m0 3h.01"/></>,
  trash: <><path d="M4.5 7h15M9 7V4.5h6V7m-8 0 1 13h8l1-13M10 10v6m4-6v6"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  refresh: <><path d="M19 8V4l-2.2 2.2A7.5 7.5 0 0 0 5 9M5 16v4l2.2-2.2A7.5 7.5 0 0 0 19 15"/><path d="M5 9v3h3m11 3v-3h-3"/></>,
  check: <path d="m5.5 12.5 4 4L18.5 7.5"/>,
  external: <><path d="M13 5h6v6m0-6-9 9"/><path d="M18 13v5.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H11"/></>,
  customers: <><circle cx="9" cy="8" r="3.3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3.3 3.3 0 0 1 0 6.3m1 2.5a5.4 5.4 0 0 1 3.5 4.7"/></>,
};

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}
