'use client';

import React, { useState, useEffect } from 'react';
import {
  Handshake,
  IndianRupee,
  Building2,
  Calendar,
  Percent,
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  Clock,
  DollarSign,
  TrendingUp,
  CreditCard,
  Trash2,
  FileText,
} from 'lucide-react';
import { Deal, BrokerageRecord } from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { DealModal } from './deal-modal';
import { DocumentUploadModal } from '@/modules/documents/document-upload-modal';
import { useAuth } from '@/modules/auth/auth-context';

function formatCurrencyINR(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} Lakh`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function DealsManagement() {
  const { isSuperAdmin, canSpecial, canModule } = useAuth();
  const isAdmin = isSuperAdmin || Boolean(canSpecial('edit_deals_brokerage'));

  const [deals, setDeals] = useState<Deal[]>([]);
  const [brokerage, setBrokerage] = useState<BrokerageRecord[]>([]);
  const [totals, setTotals] = useState({ allTime: 0, thisMonth: 0, paid: 0, pending: 0 });
  const [leads, setLeads] = useState<Array<{ id: string; full_name: string; phone: string }>>([]);
  const [properties, setProperties] = useState<Array<{ id: string; title: string; price?: number }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; designation: string; profile?: { full_name: string } }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Tabs: 'deals' | 'brokerage'
  const [activeTab, setActiveTab] = useState<'deals' | 'brokerage'>('deals');
  const [search, setSearch] = useState('');

  // Modals
  const [isDealModalOpen, setIsDealModalOpen] = useState(false);
  const [payingRecord, setPayingRecord] = useState<BrokerageRecord | null>(null);
  const [paidInput, setPaidInput] = useState('');
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [documentUploadDeal, setDocumentUploadDeal] = useState<Deal | null>(null);

  const fetchData = async () => {
    try {
      const canViewEmployees = isSuperAdmin || canModule('employees', 'view');
      const [dealsRes, brokRes, leadsRes, propsRes, empsRes] = await Promise.all([
        fetch('/api/deals'),
        fetch('/api/brokerage'),
        fetch('/api/leads'),
        fetch('/api/properties'),
        canViewEmployees ? fetch('/api/employees') : Promise.resolve(null),
      ]);

      if (dealsRes.ok) {
        const dd = await dealsRes.json();
        setDeals(dd.deals || []);
      }
      if (brokRes.ok) {
        const bd = await brokRes.json();
        setBrokerage(bd.brokerage || []);
        if (bd.totals) setTotals(bd.totals);
      }
      if (leadsRes.ok) {
        const ld = await leadsRes.json();
        setLeads(ld.leads || []);
      }
      if (propsRes.ok) {
        const pd = await propsRes.json();
        setProperties(pd.properties || []);
      }
      if (empsRes && empsRes.ok) {
        const ed = await empsRes.json();
        setEmployees(ed.employees || []);
      }
    } catch (e) {
      console.error('Failed to load deals and brokerage data', e);
    }
  };

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      await fetchData();
      setIsLoading(false);
    };
    init();
    const handleToggle = () => fetchData();
    window.addEventListener('diksha_demo_toggle', handleToggle);
    return () => window.removeEventListener('diksha_demo_toggle', handleToggle);
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchData();
    setIsRefreshing(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;
    setIsSavingPayment(true);
    try {
      const res = await fetch('/api/brokerage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: payingRecord.id,
          paid_brokerage: Number(paidInput),
          payment_date: new Date().toISOString().split('T')[0],
        }),
      });

      if (res.ok) {
        setPayingRecord(null);
        await fetchData();
      }
    } catch (err) {
      console.error('Payment record error', err);
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleDeleteDeal = async (id: string) => {
    if (!confirm('Are you sure you want to delete this deal and its brokerage record?')) return;
    try {
      const res = await fetch(`/api/deals/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchData();
      }
    } catch (e) {
      console.error('Delete deal error', e);
    }
  };

  const filteredDeals = deals.filter((d) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      d.lead?.full_name?.toLowerCase().includes(q) ||
      d.property?.title?.toLowerCase().includes(q) ||
      d.employee?.profile?.full_name?.toLowerCase().includes(q)
    );
  });

  const filteredBrokerage = brokerage.filter((b) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      b.agent?.profile?.full_name?.toLowerCase().includes(q) ||
      b.deal?.lead?.full_name?.toLowerCase().includes(q) ||
      b.deal?.property?.title?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Sale Property Brokerage Accounting
            </h1>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0">
              {deals.length} Closed Deals
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Closed sales transactions, client brokerage receivables, and collection tracking
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            isLoading={isRefreshing}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>

          <Button
            size="sm"
            onClick={() => setIsDealModalOpen(true)}
            className="bg-emerald-600 text-white hover:bg-emerald-700 gap-1.5 shadow-xs font-semibold"
          >
            <Plus className="h-4 w-4" /> Close Deal
          </Button>
        </div>
      </div>

      {/* 4 Financial KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
            <span>All-Time Brokerage</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatCurrencyINR(totals.allTime)}
          </p>
          <span className="text-[11px] text-slate-400">Total commission earned</span>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-amber-900 uppercase">
            <span>This Month</span>
            <Calendar className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-900">
            {formatCurrencyINR(totals.thisMonth)}
          </p>
          <span className="text-[11px] text-amber-700">Commission booked this month</span>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-900 uppercase">
            <span>Collected / Received</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-900">
            {formatCurrencyINR(totals.paid)}
          </p>
          <span className="text-[11px] text-emerald-700">Brokerage received from clients</span>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-blue-900 uppercase">
            <span>Pending Collection</span>
            <Clock className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-blue-900">
            {formatCurrencyINR(totals.pending)}
          </p>
          <span className="text-[11px] text-blue-700">Awaiting client payment</span>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('deals')}
            className={`shrink-0 whitespace-nowrap rounded-md px-3.5 sm:px-4 py-1.5 transition cursor-pointer ${
              activeTab === 'deals' ? 'bg-white font-bold text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Closed Deals ({deals.length})
          </button>
          <button
            onClick={() => setActiveTab('brokerage')}
            className={`shrink-0 whitespace-nowrap rounded-md px-3.5 sm:px-4 py-1.5 transition cursor-pointer ${
              activeTab === 'brokerage' ? 'bg-white font-bold text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Brokerage Ledger ({brokerage.length})
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search deals, clients, properties..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-xs focus:border-amber-500 focus:outline-hidden"
          />
        </div>
      </div>

      {/* TAB 1: DEALS LIST */}
      {activeTab === 'deals' && (
        <div>
          {isLoading ? (
            <div className="py-20 text-center text-sm text-slate-500">Loading closed deals...</div>
          ) : filteredDeals.length === 0 ? (
            <EmptyState
              title="No data yet"
              description="No closed deals have been recorded yet. When transactions finalize, record them here."
              icon={Handshake}
              actionText="Close First Deal"
              onAction={() => setIsDealModalOpen(true)}
            />
          ) : (
            <>
              {/* Mobile Closed Deals Cards (< md) */}
              <div className="space-y-3 md:hidden">
                {filteredDeals.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">
                          Deal #{d.deal_number || d.id.slice(0, 6)}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {d.property?.title || 'Property'}
                        </h4>
                        <p className="text-xs text-slate-600 truncate">
                          Client: {d.lead?.full_name || 'Client'}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800 shrink-0">
                        {d.brokerage_percentage}% Fee
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Deal Value</span>
                        <span className="font-bold text-slate-900">{formatCurrencyINR(d.deal_value)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Commission</span>
                        <span className="font-extrabold text-amber-700">{formatCurrencyINR(d.commission_amount)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                      <div className="text-[11px] text-slate-500">
                        <span>{d.employee?.profile?.full_name || 'Agent'}</span>
                        {' • '}
                        <span>
                          {new Date(d.closed_date || d.deal_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDocumentUploadDeal(d)}
                          className="text-slate-600"
                        >
                          <FileText className="h-3.5 w-3.5 mr-1" /> Docs
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteDeal(d.id)}
                            className="text-red-600 hover:bg-red-50"
                            aria-label="Delete deal"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 pl-4 pr-2">Deal #</th>
                      <th className="px-3 py-3">Client</th>
                      <th className="px-3 py-3">Property</th>
                      <th className="px-3 py-3">Deal Value</th>
                      <th className="px-3 py-3">Brokerage %</th>
                      <th className="px-3 py-3">Commission Amount</th>
                      <th className="px-3 py-3">Closing Agent</th>
                      <th className="px-3 py-3">Closed Date</th>
                      <th className="py-3 pl-2 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDeals.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 pl-4 pr-2 font-mono font-semibold text-slate-700">
                          #{d.deal_number || d.id.slice(0, 6)}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {d.lead?.full_name || 'Client'}
                        </td>
                        <td className="px-3 py-3 text-slate-800 font-medium">
                          {d.property?.title || 'Property'}
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900">
                          {formatCurrencyINR(d.deal_value)}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-600">
                          {d.brokerage_percentage}%
                        </td>
                        <td className="px-3 py-3 font-extrabold text-amber-700">
                          {formatCurrencyINR(d.commission_amount)}
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          {d.employee?.profile?.full_name || 'Owner (Direct)'}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {new Date(d.closed_date || d.deal_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDocumentUploadDeal(d)}
                              className="h-7 px-2 text-slate-500 hover:text-amber-800 hover:bg-amber-50"
                              title="Upload Agreement or Documents"
                            >
                              <FileText className="h-3.5 w-3.5 mr-1" />
                              Docs
                            </Button>
                            {isAdmin && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteDeal(d.id)}
                                className="h-7 px-2 text-slate-400 hover:text-red-600"
                                title="Delete Deal"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: BROKERAGE ACCOUNTING */}
      {activeTab === 'brokerage' && (
        <div>
          {isLoading ? (
            <div className="py-20 text-center text-sm text-slate-500">Loading brokerage ledger...</div>
          ) : filteredBrokerage.length === 0 ? (
            <EmptyState
              title="No data yet"
              description="Brokerage commission records will appear automatically when deals are closed."
              icon={DollarSign}
            />
          ) : (
            <>
              {/* Mobile Brokerage Ledger Cards (< md) */}
              <div className="space-y-3 md:hidden">
                {filteredBrokerage.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {b.deal?.property?.title ||
                            b.rental?.property?.title ||
                            (b.rental_id ? `Rental #${b.rental_id.slice(0, 8)}` : `Deal #${b.deal_id?.slice(0, 8) || b.id.slice(0, 6)}`)}
                        </h4>
                        <p className="text-xs text-slate-500 truncate">
                          {b.agent?.profile?.full_name || 'Owner (Direct)'}
                          {b.deal?.lead?.full_name
                            ? ` • Client: ${b.deal.lead.full_name}`
                            : b.rental?.tenant_name
                            ? ` • Tenant: ${b.rental.tenant_name}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                          b.payment_status === 'fully_paid'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : b.payment_status === 'partially_paid'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {b.payment_status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Total</span>
                        <span className="font-bold text-slate-900">{formatCurrencyINR(b.total_brokerage)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Received</span>
                        <span className="font-bold text-emerald-700">{formatCurrencyINR(b.paid_brokerage)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-semibold block">Pending</span>
                        <span className="font-bold text-amber-800">{formatCurrencyINR(b.pending_brokerage)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                      <span className="text-[11px] text-slate-500">
                        Last Received: {b.payment_date ? new Date(b.payment_date).toLocaleDateString('en-IN') : '—'}
                      </span>
                      {isAdmin && b.payment_status !== 'fully_paid' && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayingRecord(b);
                            setPaidInput(String(b.total_brokerage));
                          }}
                          className="text-xs bg-slate-900 text-white hover:bg-slate-800"
                        >
                          <CreditCard className="h-3.5 w-3.5 mr-1" /> Record Receipt
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 pl-4 pr-2">Transaction Reference</th>
                      <th className="px-3 py-3">Closing Agent</th>
                      <th className="px-3 py-3">Total Brokerage</th>
                      <th className="px-3 py-3">Received</th>
                      <th className="px-3 py-3">Pending</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Last Received</th>
                      <th className="py-3 pl-2 pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBrokerage.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 pl-4 pr-2 font-mono text-slate-700">
                          {b.deal?.property?.title ? (
                            <div>
                              <span className="font-semibold text-slate-900 block truncate max-w-xs">
                                {b.deal.property.title}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Deal Client: {b.deal.lead?.full_name || 'Client'}
                              </span>
                            </div>
                          ) : b.rental?.property?.title ? (
                            <div>
                              <span className="font-semibold text-slate-900 block truncate max-w-xs">
                                {b.rental.property.title}
                              </span>
                              <span className="text-[10px] text-emerald-700 font-sans font-semibold">
                                Rental #RNT-{b.rental.rental_number} • Tenant: {b.rental.tenant_name} (
                                {b.brokerage_type === 'months'
                                  ? `${b.brokerage_months ?? 1} Mo Rent`
                                  : `${b.brokerage_percentage ?? 0}%`}
                                )
                              </span>
                            </div>
                          ) : b.rental_id ? (
                            `Rental #${b.rental_id.slice(0, 8)}`
                          ) : (
                            `Deal #${b.deal_id?.slice(0, 8) || b.id.slice(0, 6)}`
                          )}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {b.agent?.profile?.full_name || 'Owner (Direct)'}
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900">
                          {formatCurrencyINR(b.total_brokerage)}
                        </td>
                        <td className="px-3 py-3 font-mono text-emerald-700 font-semibold">
                          {formatCurrencyINR(b.paid_brokerage)}
                        </td>
                        <td className="px-3 py-3 font-mono text-amber-800 font-semibold">
                          {formatCurrencyINR(b.pending_brokerage)}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              b.payment_status === 'fully_paid'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : b.payment_status === 'partially_paid'
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {b.payment_status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {b.payment_date
                            ? new Date(b.payment_date).toLocaleDateString('en-IN')
                            : '—'}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right">
                          {isAdmin && b.payment_status !== 'fully_paid' && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setPayingRecord(b);
                                setPaidInput(String(b.total_brokerage));
                              }}
                              className="h-7 text-xs bg-slate-900 text-white hover:bg-slate-800"
                            >
                              <CreditCard className="h-3 w-3 mr-1" /> Record Receipt
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>
          )}
        </div>
      )}

      {/* Deal Registration Modal */}
      <DealModal
        isOpen={isDealModalOpen}
        onClose={() => setIsDealModalOpen(false)}
        onSuccess={() => {
          fetchData();
        }}
        leads={leads}
        properties={properties}
        employees={employees}
      />

      {/* Payment Update Modal */}
      {payingRecord && (
        <Modal
          isOpen={Boolean(payingRecord)}
          onClose={() => setPayingRecord(null)}
          title="Record Client Brokerage Receipt"
          description={`Record brokerage amount received from client (Closing Agent: ${payingRecord.agent?.profile?.full_name || 'Owner (Direct)'}).`}
          maxWidth="sm"
        >
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Total Brokerage</label>
              <p className="font-bold text-slate-900 text-sm">
                {formatCurrencyINR(payingRecord.total_brokerage)}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount Received To Date (INR)
              </label>
              <div className="relative">
                <IndianRupee className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="number"
                  required
                  min="0"
                  max={payingRecord.total_brokerage}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-amber-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setPayingRecord(null)} disabled={isSavingPayment}>
                Cancel
              </Button>
              <Button type="submit" size="sm" isLoading={isSavingPayment} className="bg-emerald-600 text-white hover:bg-emerald-700">
                Save Receipt
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Deal Document Upload Modal */}
      {documentUploadDeal && (
        <DocumentUploadModal
          isOpen={!!documentUploadDeal}
          onClose={() => setDocumentUploadDeal(null)}
          onSuccess={() => {
            fetchData();
          }}
          initialDealId={documentUploadDeal.id}
          deals={deals.map((d) => ({ id: d.id, deal_number: d.deal_number }))}
        />
      )}
    </div>
  );
}
