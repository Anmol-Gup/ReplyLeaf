"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import Logo from "./Logo";
import SubmitButton from "./SubmitButton";
import NotificationCenter, { alertOutside, usePrefs } from "./NotificationCenter";
import { useLive } from "./useLive";
import { PRODUCT_NAME } from "../lib/brand";
import { safeLink, type LiveCounts, type LiveNotification } from "../lib/notifications";

// Sidebar on desktop, a menu button + dropdown on phones. Navigation only:
// the same routes as before, no data access here.
const ITEMS: { href: string; label: string; icon: IconName; group?: string }[] = [
  { href: "/dashboard", label: "Overview", icon: "home" },
  { href: "/dashboard/conversations", label: "Chats", icon: "chat", group: "Inbox" },
  { href: "/dashboard/handoff", label: "Needs a person", icon: "shield" },
  { href: "/dashboard/contacts", label: "Contacts", icon: "users", group: "Customers" },
  { href: "/dashboard/leads", label: "Leads", icon: "zap" },
  { href: "/dashboard/appointments", label: "Appointments", icon: "calendar" },
  { href: "/dashboard/tickets", label: "Tickets", icon: "alert" },
  { href: "/dashboard/knowledge", label: "About your business", icon: "book", group: "Assistant" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
  { href: "/dashboard/usage", label: "Usage", icon: "chart", group: "Account" },
  { href: "/dashboard/billing", label: "Billing", icon: "card" },
];

// Sidebar counts: chats with new customer messages, and handoffs that need someone.
const badgeFor = (href: string, c: LiveCounts) => (href === "/dashboard/conversations" ? c.unreadChats : href === "/dashboard/handoff" ? c.waiting : 0);

function Help({ email }: { email: string | null }) {
  return (
    <p className="nav-help">
      <a href="/guide" target="_blank" rel="noopener">Setup guide</a>
      {email && <><br />Need help or have a question?<br /><a href={`mailto:${email}?subject=Replyleaf%20help`}>{email}</a></>}
    </p>
  );
}

function Nav({ pathname, isAdmin, counts }: { pathname: string; isAdmin: boolean; counts: LiveCounts }) {
  const items = isAdmin ? [...ITEMS, { href: "/admin/signups", label: "Admin: sign-ups", icon: "shield" as IconName }] : ITEMS;
  return (
    <nav className="nav" aria-label="Main">
      {items.map((i) => {
        const active = i.href === "/dashboard" ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`);
        return (
          <Fragment key={i.href}>
            {"group" in i && i.group && <p className="nav-group">{i.group}</p>}
            <Link href={i.href} aria-current={active ? "page" : undefined}>
              <Icon name={i.icon} /> {i.label}
              {badgeFor(i.href, counts) > 0 && <span className="nav-badge" aria-label={`${badgeFor(i.href, counts)} need attention`}>{badgeFor(i.href, counts)}</span>}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

export default function DashboardShell({
  businessName, signOut, isAdmin = false, supportEmail = null, children,
}: { businessName: string; signOut: () => Promise<void>; isAdmin?: boolean; supportEmail?: string | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]); // close the phone menu after navigating
  const { prefs, save } = usePrefs();
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [toasts, setToasts] = useState<LiveNotification[]>([]);
  const live = useLive((fresh) => {
    setToasts((t) => [...t, ...fresh].slice(-3));
    alertOutside(fresh, prefsRef.current);
    for (const n of fresh) setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), 9000);
  });

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar">
        <Link href="/dashboard" className="brand"><Logo size={34} /> {PRODUCT_NAME}</Link>
        <Nav pathname={pathname} isAdmin={isAdmin} counts={live.data.counts} />
        <Help email={supportEmail} />
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="row" style={{ flexWrap: "nowrap", minWidth: 0 }}>
            <button
              type="button" className="btn btn-secondary btn-sm menu-button" aria-expanded={open} aria-controls="mobile-nav"
              onClick={() => setOpen((o) => !o)}
            >
              <Icon name={open ? "x" : "menu"} /> <span>Menu</span>
            </button>
            <span className="who" title={businessName}>{businessName}</span>
          </div>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <NotificationCenter data={live.data} offline={live.offline} markRead={live.markRead} prefs={prefs} savePrefs={save} />
            <form action={signOut}>
              <SubmitButton variant="secondary" small pendingText="Signing out..."><Icon name="logout" size={16} /> Sign out</SubmitButton>
            </form>
          </div>
        </header>
        <div id="mobile-nav" className="mobile-nav" hidden={!open}><Nav pathname={pathname} isAdmin={isAdmin} counts={live.data.counts} /><Help email={supportEmail} /></div>
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map((n) => (
            <Link key={n.id} className="toast" href={safeLink(n.link)} onClick={() => { live.markRead({ id: n.id }); setToasts((t) => t.filter((x) => x.id !== n.id)); }}>
              <b>{n.title}</b>{n.body && <span>{n.body}</span>}
            </Link>
          ))}
        </div>
        <main id="main" className="content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
