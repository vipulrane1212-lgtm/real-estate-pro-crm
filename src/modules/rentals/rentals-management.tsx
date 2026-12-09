'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  KeyRound,
  Plus,
  Search,
  RefreshCw,
  Calendar,
  AlertTriangle,
  CheckCircle,
  Clock,
  Phone,
  Mail,
  RotateCcw,
  IndianRupee,
  Check,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import { RentalRecord } from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { RentalModal } from './rental-modal';
import { useAuth } from '@/modules/auth/auth-context';

export function RentalsManagement() {
  const { isSuperAdmin } = useAuth();
  const [rentals, setRentals] = useState<RentalRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingRental, setEditingRental] = useState<RentalRecord | null>(null);

  // Renewal Modal
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [selectedRentalForRenewal, setSelectedRentalForRenewal] = useState<RentalRecord | null>(null);
  const [newRentAmount, setNewRentAmount] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [isRenewing, setIsRenewing] = useState(false);

  const [successBanner, setSuccessBanner] = useState('');

  const fetchRentals = async () => {
    try {
      setIsRefreshing(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/rentals?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setRentals(data.rentals || []);
      }
    } catch (err) {
      console.error('Failed to load rentals:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchRentals();
  }, [statusFilter, search]);

  const openRenewalModal = (rental: RentalRecord) => {
    setSelectedRentalForRenewal(rental);
    setNewRentAmount(String(rental.monthly_rent));
    // Calculate new end date (+11 months from current end date or today)
    const baseDate = new Date(rental.agreement_end_date || new Date().toISOString());
    baseDate.setMonth(baseDate.getMonth() + 11);
    setNewEndDate(baseDate.toISOString().split('T')[0]);
    setRenewalModalOpen(true);
  };

  const handleRenewalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRentalForRenewal) return;

    setIsRenewing(true);
    try {
      const res = await fetch(`/api/rentals/${selectedRentalForRenewal.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agreement_end_date: newEndDate,
          monthly_rent: Number(newRentAmount),
          status: 'active',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to renew agreement');

      setRenewalModalOpen(false);
      setSelectedRentalForRenewal(null);
      setSuccessBanner(`Rental agreement #${data.rental.rental_number} successfully renewed until ${newEndDate}!`);
      setTimeout(() => setSuccessBanner(''), 5000);
      fetchRentals();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error renewing agreement');
    } finally {
      setIsRenewing(false);
    }
  };

  // Helper to compute expiry info
  const getExpiryInfo = (endDateStr: string) => {
    if (!endDateStr) return { days: 0, isExpiringSoon: false, isExpired: false };
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const end = new Date(endDateStr);
    end.setHours(0, 0, 0, 0);
    const diffTime = end.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return {
      days: diffDays,
      isExpiringSoon: diffDays >= 0 && diffDays <= 30,
      isExpired: diffDays < 0,
    };
  };

  // Brokerage & Renewal Summary
  const totalActiveRentals = rentals.filter((r) => r.status === 'active').length;
  let totalRentalBrokerage = 0;
  let totalBrokerageCollected = 0;

  rentals.forEach((r) => {
    const expected = Number(r.brokerage_ledger?.commission_amount ?? r.brokerage_amount ?? 0);
    const received = Number(r.brokerage_ledger?.received_amount ?? 0);
    totalRentalBrokerage += expected;
    totalBrokerageCollected += received;
  });

  // Expiring agreements list for next-year brokerage renewal follow-up
  const expiringRentals = rentals.filter((r) => {
    if (r.status !== 'active') return false;
    const { isExpiringSoon, isExpired } = getExpiryInfo(r.agreement_end_date);
    return isExpiringSoon || isExpired;
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Rentals &amp; Agreement Brokerage
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track rented properties, brokerage commissions, agreement expirations, and next-year renewal brokerage follow-ups
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchRentals}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            New Rental Agreement
          </Button>
        </div>
      </div>

      {successBanner && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {successBanner}
        </div>
      )}

      {/* Expiry Alerts Banner if any expiring within 30 days */}
      {expiringRentals.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <span>Attention: {expiringRentals.length} Rental Agreement{expiringRentals.length > 1 ? 's' : ''} Expiring Soon / Expired</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {expiringRentals.map((r) => {
              const { days, isExpired } = getExpiryInfo(r.agreement_end_date);
              return (
                <div
                  key={r.id}
                  className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    isExpired
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  <span>
                    #{r.rental_number} ({r.tenant_name}) — {isExpired ? 'EXPIRED' : `${days} days left`}
                  </span>
                  <button
                    onClick={() => openRenewalModal(r)}
                    className="ml-1 underline font-bold hover:text-amber-950 cursor-pointer"
                  >
                    Renew
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Agreements
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{totalActiveRentals}</span>
            <span className="text-xs text-slate-500">properties leased</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Rental Brokerage
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <IndianRupee className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              ₹{totalRentalBrokerage.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-slate-500">commission booked</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Brokerage Collected
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">
              ₹{totalBrokerageCollected.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-slate-500">received</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Expiring / Next-Year Brokerage
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-600">{expiringRentals.length}</span>
            <span className="text-xs text-slate-500">agreements due</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {['all', 'active', 'pending_booking', 'notice_period', 'completed', 'terminated'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search tenant, property, agreement..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-xs focus:border-slate-900 focus:outline-hidden"
          />
        </div>
      </div>

      {/* Rentals Table or Empty State */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200 px-6 py-4 bg-slate-50/50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Rental Agreements Registry ({rentals.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center p-16">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            <span className="ml-2 text-sm text-slate-500">Loading rentals registry...</span>
          </div>
        ) : rentals.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No data yet"
              description="No rental agreements found. Click 'New Rental Agreement' to register your first lease."
              icon={KeyRound}
              actionText="New Rental Agreement"
              onAction={() => setIsCreateModalOpen(true)}
            />
          </div>
        ) : (
          <>
            {/* Mobile Tenancy Cards (< md) */}
            <div className="divide-y divide-slate-200 md:hidden">
              {rentals.map((rental) => {
                const expiry = getExpiryInfo(rental.agreement_end_date);
                const brokTotal = Number(rental.brokerage_ledger?.commission_amount ?? rental.brokerage_amount ?? 0);
                const brokReceived = Number(rental.brokerage_ledger?.received_amount ?? 0);
                const brokStatus = rental.brokerage_ledger?.payment_status || (brokReceived >= brokTotal && brokTotal > 0 ? 'paid' : brokReceived > 0 ? 'partial' : 'pending');

                return (
                  <div key={rental.id} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold text-slate-500">
                          #RNT-{rental.rental_number}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {rental.property?.title || 'Other Property'}
                        </h4>
                        <p className="text-xs text-slate-500 truncate">
                          {rental.property?.location || rental.property?.address || rental.notes || '—'}
                        </p>
                      </div>
                      <Badge
                        variant={
                          rental.status === 'active'
                            ? 'success'
                            : rental.status === 'notice_period'
                            ? 'warning'
                            : 'default'
                        }
                        className="capitalize text-[10px] shrink-0"
                      >
                        {rental.status.replace('_', ' ')}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Tenant</span>
                        <span className="font-semibold text-slate-900 block truncate">{rental.tenant_name}</span>
                        <a href={`tel:${rental.tenant_phone}`} className="text-[11px] text-amber-700 font-mono">
                          {rental.tenant_phone}
                        </a>
                        {(rental.off_crm_broker_name || rental.off_crm_broker_phone) && (
                          <div className="mt-1.5 border-t border-slate-200 pt-1 text-[10px] text-slate-500">
                            <span className="font-semibold text-slate-600">Off-CRM Broker:</span>{' '}
                            {rental.off_crm_broker_name || 'External Agent'}
                            {rental.off_crm_broker_phone ? ` (${rental.off_crm_broker_phone})` : ''}
                          </div>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Rent &amp; Brokerage</span>
                        <span className="font-bold text-slate-900 block">
                          ₹{rental.monthly_rent.toLocaleString('en-IN')}/mo
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          Dep: ₹{rental.deposit_amount.toLocaleString('en-IN')}
                        </span>
                        {brokTotal > 0 && (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Brok: ₹{brokTotal.toLocaleString('en-IN')} (
                            {rental.brokerage_type === 'months'
                              ? `${rental.brokerage_months ?? 1} Mo`
                              : `${rental.brokerage_percentage ?? 0}%`}
                            )
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {rental.agreement_start_date} → {rental.agreement_end_date}
                        </div>
                        {expiry.isExpired ? (
                          <span className="text-[11px] font-bold text-rose-700">
                            Expired ({Math.abs(expiry.days)} days ago) — Renewal Due
                          </span>
                        ) : expiry.isExpiringSoon ? (
                          <span className="text-[11px] font-bold text-amber-700">
                            Expires in {expiry.days} days
                          </span>
                        ) : null}
                      </div>

                      {brokStatus === 'paid' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          <Check className="h-3.5 w-3.5" /> Brokerage Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          {brokStatus === 'partial'
                            ? `₹${brokReceived.toLocaleString('en-IN')} / ₹${brokTotal.toLocaleString('en-IN')}`
                            : 'Brokerage Pending'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                      <Link
                        href="/brokerage"
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <IndianRupee className="h-3.5 w-3.5" /> Brokerage Ledger
                      </Link>
                      {isSuperAdmin && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingRental(rental);
                              setIsCreateModalOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openRenewalModal(rental)} className="flex-1">
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Renew
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Agreement & Property</th>
                  <th className="px-6 py-3">Tenant</th>
                  <th className="px-4 py-3">Rent &amp; Brokerage</th>
                  <th className="px-6 py-3">Agreement Period &amp; Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3">Brokerage Collection</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {rentals.map((rental) => {
                  const expiry = getExpiryInfo(rental.agreement_end_date);
                  const brokTotal = Number(rental.brokerage_ledger?.commission_amount ?? rental.brokerage_amount ?? 0);
                  const brokReceived = Number(rental.brokerage_ledger?.received_amount ?? 0);
                  const brokStatus =
                    rental.brokerage_ledger?.payment_status ||
                    (brokReceived >= brokTotal && brokTotal > 0 ? 'paid' : brokReceived > 0 ? 'partial' : 'pending');

                  return (
                    <tr key={rental.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Agreement & Property */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            #RNT-{rental.rental_number}
                          </span>
                        </div>
                        <div className="font-medium text-slate-800 mt-0.5">
                          {rental.property?.title || 'Other Property'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {rental.property?.location || rental.property?.address || rental.notes || '—'}
                        </div>
                      </td>

                      {/* Tenant */}
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{rental.tenant_name}</div>
                        <div className="mt-1 flex flex-col gap-0.5 text-xs text-slate-500">
                          <a
                            href={`tel:${rental.tenant_phone}`}
                            className="flex items-center gap-1 hover:text-amber-600"
                          >
                            <Phone className="h-3 w-3 text-slate-400" />
                            {rental.tenant_phone}
                          </a>
                          {rental.tenant_email && (
                            <span className="flex items-center gap-1">
                              <Mail className="h-3 w-3 text-slate-400" />
                              {rental.tenant_email}
                            </span>
                          )}
                          {(rental.off_crm_broker_name || rental.off_crm_broker_phone) && (
                            <span className="mt-1 inline-flex flex-wrap items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              <span className="font-semibold">Off-CRM Broker:</span>
                              <span>{rental.off_crm_broker_name || 'External Agent'}</span>
                              {rental.off_crm_broker_phone && (
                                <a
                                  href={`tel:${rental.off_crm_broker_phone}`}
                                  className="font-mono text-amber-700 hover:underline"
                                >
                                  {rental.off_crm_broker_phone}
                                </a>
                              )}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Rent & Brokerage */}
                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-900">
                          ₹{rental.monthly_rent.toLocaleString('en-IN')}/mo
                        </div>
                        <div className="text-xs text-slate-500">
                          Deposit: ₹{rental.deposit_amount.toLocaleString('en-IN')}
                        </div>
                        {brokTotal > 0 && (
                          <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                            Brokerage: ₹{brokTotal.toLocaleString('en-IN')}{' '}
                            <span className="text-slate-500 font-normal">
                              (
                              {rental.brokerage_type === 'months'
                                ? `${rental.brokerage_months ?? 1} mo rent`
                                : `${rental.brokerage_percentage ?? 0}%`}
                              )
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Lease Period */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-700">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>{rental.agreement_start_date} to {rental.agreement_end_date}</span>
                        </div>
                        <div className="mt-1">
                          {expiry.isExpired ? (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                              Expired ({Math.abs(expiry.days)} days ago) — Next-Yr Renewal Due
                            </span>
                          ) : expiry.isExpiringSoon ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                              <AlertTriangle className="h-3 w-3 text-amber-600" />
                              {expiry.days} days remaining
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {expiry.days} days remaining
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Agreement Status */}
                      <td className="px-4 py-4">
                        <Badge
                          variant={
                            rental.status === 'active'
                              ? 'success'
                              : rental.status === 'notice_period'
                              ? 'warning'
                              : 'default'
                          }
                          className="capitalize text-xs"
                        >
                          {rental.status.replace('_', ' ')}
                        </Badge>
                      </td>

                      {/* Brokerage Collection Status */}
                      <td className="px-6 py-4">
                        {brokStatus === 'paid' ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              <Check className="h-3.5 w-3.5" /> Paid
                            </span>
                            {rental.brokerage_ledger?.payment_date && (
                              <span className="text-[10px] text-slate-500">
                                {rental.brokerage_ledger.payment_date}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                              <Clock className="h-3.5 w-3.5" />
                              {brokStatus === 'partial' ? 'Partial' : 'Pending'}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              ₹{brokReceived.toLocaleString('en-IN')} / ₹{brokTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href="/brokerage"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            title="Open Sale Property Brokerage Ledger to record receipt"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Collect
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                          {isSuperAdmin && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingRental(rental);
                                  setIsCreateModalOpen(true);
                                }}
                                title="Edit Rental Agreement (Owner Only)"
                              >
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openRenewalModal(rental)}
                                title="Renew Agreement (Extend 11 Months)"
                              >
                                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                Renew
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>

      {/* New / Edit Rental Modal */}
      <RentalModal
        isOpen={isCreateModalOpen}
        rentalToEdit={editingRental}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingRental(null);
        }}
        onSuccess={() => {
          setSuccessBanner(editingRental ? 'Rental agreement updated successfully.' : 'New rental agreement successfully registered.');
          setEditingRental(null);
          setTimeout(() => setSuccessBanner(''), 5000);
          fetchRentals();
        }}
      />

      {/* Renewal Modal */}
      <Modal
        isOpen={renewalModalOpen}
        onClose={() => setRenewalModalOpen(false)}
        title={`Renew Agreement: #${selectedRentalForRenewal?.rental_number}`}
        description={`Extend tenancy for ${selectedRentalForRenewal?.tenant_name} by standard 11 months.`}
        maxWidth="md"
      >
        <form onSubmit={handleRenewalSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              New Monthly Rent (₹) *
            </label>
            <input
              type="number"
              required
              value={newRentAmount}
              onChange={(e) => setNewRentAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              New Agreement End Date (+11 Months) *
            </label>
            <input
              type="date"
              required
              value={newEndDate}
              onChange={(e) => setNewEndDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRenewalModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isRenewing}
            >
              Confirm 11-Month Renewal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
