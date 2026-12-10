'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Menu, LogOut, ShieldCheck, User, Loader2, Bell, CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { UserRole } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';

interface TopbarProps {
  userName: string;
  userEmail?: string;
  userRole: UserRole;
  onMenuToggle: () => void;
}

export function Topbar({
  userName,
  userEmail,
  userRole,
  onMenuToggle,
}: TopbarProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      message: string;
      link_url: string;
      is_read: boolean;
      created_at: string;
    }>
  >([]);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 15000);
    const onFocus = () => loadNotifications();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleNotificationClick = async (item: {
    id: string;
    link_url: string;
    is_read: boolean;
  }) => {
    setNotifOpen(false);
    if (!item.is_read) {
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => {});
    }
    router.push(item.link_url || '/dashboard');
  };

  const handleMarkAllRead = async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAllRead: true }),
    }).catch(() => {});
  };

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await fetch('/api/auth/logout', { method: 'POST' });
      try {
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {}
      window.location.href = '/login';
    } catch (err) {
      console.error('Logout error:', err);
      window.location.href = '/login';
    } finally {
      setIsLoggingOut(false);
    }
  };

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-amber-900 border border-amber-300 whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-700 shrink-0" />
            <span>Owner</span>
          </span>
        );
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-amber-400 border border-slate-700 whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>Admin</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-700 border border-slate-300 whitespace-nowrap">
            <User className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span>Employee</span>
          </span>
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 flex min-h-14 sm:h-16 w-full items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xs sm:px-6">
      {/* Left: Mobile Toggle & Context */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onMenuToggle}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Compact mobile brand title */}
        <div className="flex flex-col sm:hidden min-w-0">
          <span className="text-xs font-bold tracking-tight text-slate-900 truncate">
            Diksha CRM
          </span>
          <span className="text-[10px] font-medium text-amber-700 truncate">
            {userName || 'Agent'}
          </span>
        </div>

        {/* Desktop context title */}
        <div className="hidden sm:flex sm:flex-col">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Diksha Real Estate
          </span>
          <span className="text-sm font-medium text-slate-600">
            Operations & Management Portal
          </span>
        </div>
      </div>

      {/* Right: Notifications, User identity, Role badge & Logout action */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              loadNotifications();
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            aria-label="Notifications"
            title="Assigned Leads, Follow-ups & Site Visit Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="text-xs font-bold text-slate-900">
                  Notifications {unreadCount > 0 ? `(${unreadCount} new)` : ''}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No notifications yet. New leads, follow-ups, and site visits assigned to you will appear here.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                        !n.is_read ? 'bg-amber-50/60' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                        {!n.is_read && <span className="mt-1 h-2 w-2 rounded-full bg-amber-600 shrink-0" />}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{n.message}</p>
                      <span className="mt-1 block text-[10px] text-slate-400">
                        {new Date(n.created_at).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-right">
          <div className="hidden text-right md:block">
            <p className="text-sm font-semibold text-slate-900 leading-tight">
              {userName || 'User'}
            </p>
            {userEmail && (
              <p className="text-xs text-slate-500 line-clamp-1">{userEmail}</p>
            )}
          </div>
          {getRoleBadge(userRole)}
        </div>

        <div className="hidden sm:block h-6 w-px bg-slate-200" />

        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-red-700 hover:border-red-200 transition-colors disabled:opacity-50 cursor-pointer"
          title="Sign out of Diksha CRM"
          aria-label="Logout"
        >
          {isLoggingOut ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
          ) : (
            <LogOut className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
