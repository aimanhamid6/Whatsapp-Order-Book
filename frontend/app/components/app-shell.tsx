"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { BusinessProvider, useBusiness } from "../lib/business-context";
import { useAuth } from "../lib/auth-context";
import { Icon, IconName } from "./icons";
import { ErrorNotice, LoadingState } from "./ui";

const navigation: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/chats", label: "Chats", icon: "chat" },
  { href: "/review", label: "Review", icon: "review" },
  { href: "/orders", label: "Orders", icon: "file" },
  { href: "/customers", label: "Customers", icon: "customers" },
  { href: "/assistant", label: "Assistant", icon: "chat" },
];

function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { businesses, businessId, setBusinessId, loading, error, refreshBusinesses } = useBusiness();
  const { user, logout } = useAuth();
  const pageTitle = navigation.find((item) => item.href === pathname)?.label ?? "Workspace";

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="workspace-shell">
        {menuOpen && <button type="button" className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
        <aside id="workspace-sidebar" className={`sidebar${menuOpen ? " sidebar--open" : ""}`} aria-label="Main navigation">
          <Link href="/" className="brand-lockup" aria-label="WhatsApp Order Book dashboard" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark">W</span>
            <span className="brand-lockup__text"><strong>Order Book</strong><small>WhatsApp workspace</small></span>
          </Link>

          <div className="sidebar__label">Workspace</div>
          <nav className="sidebar-nav">
            {navigation.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return <Link key={item.href} href={item.href} className={`sidebar-nav__link${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)}><Icon name={item.icon} size={19} /><span>{item.label}</span>{item.href === "/review" && <span className="sidebar-nav__arrow"><Icon name="arrow" size={15} /></span>}</Link>;
            })}
          </nav>

          <div className="sidebar__bottom">
            <div className="local-status"><span className="local-status__dot" /><span><strong>Local workspace</strong><small>Connected to your API</small></span></div>
            {user && <div className="account-row"><span>{user.email}</span><button type="button" className="text-button" onClick={() => void logout()}>Log out</button></div>}
            <p className="sidebar__footnote">Chats and drafts stay in this workspace until you remove them.</p>
          </div>
        </aside>

        <div className="workspace-main">
          <header className="topbar">
            <button className="icon-button menu-toggle" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="workspace-sidebar" onClick={() => setMenuOpen((open) => !open)}><Icon name={menuOpen ? "close" : "menu"} /></button>
            <div className="topbar__title"><span className="topbar__section">Workspace</span><span className="topbar__divider">/</span><span>{pageTitle}</span></div>
            <div className="topbar__right">
              <span className="connection-pill"><span className="connection-pill__dot" />API workspace</span>
              <label className="business-picker"><span className="business-picker__label">Business</span><select aria-label="Active business" value={businessId} disabled={loading || !businesses.length} onChange={(event) => setBusinessId(event.target.value)}>{businesses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Icon name="chevron" size={16} /></label>
            </div>
          </header>

          <main id="main-content" className="main-content" tabIndex={-1}>
            {error && <ErrorNotice onRetry={() => void refreshBusinesses()}>{error}</ErrorNotice>}
            {!loading && !businesses.length && !error && <ErrorNotice onRetry={() => void refreshBusinesses()}>No business is available from the API yet.</ErrorNotice>}
            {children}
          </main>
          <footer className="workspace-footer"><span>WhatsApp Order Book</span><span>Local development workspace</span></footer>
        </div>
      </div>
    </>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const authPage = pathname === "/login" || pathname === "/register";
  useEffect(() => {
    if (!loading && !user && !authPage) router.replace("/login");
    if (!loading && user && authPage) router.replace("/");
  }, [loading, user, authPage, router]);

  if (loading) return <main className="auth-loading"><LoadingState label="Checking your session" /></main>;
  if (authPage) return user ? <main className="auth-loading"><LoadingState label="Opening your workspace" /></main> : children;
  if (!user) return <main className="auth-loading"><LoadingState label="Taking you to sign in" /></main>;
  return <BusinessProvider><WorkspaceShell>{children}</WorkspaceShell></BusinessProvider>;
}
