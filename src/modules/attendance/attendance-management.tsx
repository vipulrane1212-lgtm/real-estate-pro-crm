'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  UserCheck,
  Camera,
  MapPin,
  RefreshCw,
  CheckCircle2,
  Info,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Navigation,
  Smartphone,
  Calendar,
} from 'lucide-react';
import { AttendanceRecord, Employee } from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { CameraPunchModal } from './camera-punch-modal';
import { LiveFleetRadar } from './live-fleet-radar';
import { ANDROID_APK_DOWNLOAD_URL } from '@/lib/mobile-app';
import { useAuth } from '@/modules/auth/auth-context';

interface AttendanceSummary {
  total: number;
  present: number;
  late: number;
  earlyLeave?: number;
  absent: number;
}

function getISTDateStr(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().split('T')[0];
}

export function AttendanceManagement() {
  const {
    profile,
    employee,
    isSuperAdmin,
    canSpecial,
    canModule,
    isLoading: authLoading,
  } = useAuth();

  const canSeeTeam =
    isSuperAdmin || canSpecial('view_team_analytics') || canModule('attendance', 'edit');
  const canViewRadar = isSuperAdmin || canSpecial('view_live_location');
  const canExportExcel = isSuperAdmin || canSpecial('export_reports_excel');

  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [myTodayRecord, setMyTodayRecord] = useState<AttendanceRecord | null>(null);
  const [staffOptions, setStaffOptions] = useState<Employee[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary>({ total: 0, present: 0, late: 0, absent: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const todayStr = getISTDateStr(0);
  const min30DaysStr = getISTDateStr(-30);

  // Date Lookup Mode: 'single' (custom date) vs 'range' (up to 30+ days)
  const [dateFilterMode, setDateFilterMode] = useState<'single' | 'range'>('single');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [fromDate, setFromDate] = useState<string>(getISTDateStr(-30));
  const [toDate, setToDate] = useState<string>(todayStr);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');

  // Selected month for monthly reports (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState<string>(todayStr.slice(0, 7));

  // Punch Modal state
  const [punchModalOpen, setPunchModalOpen] = useState(false);
  const [punchMode, setPunchMode] = useState<'check-in' | 'check-out'>('check-in');

  // Preview Photo Modal state
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // Active Tab for Owner/Team Viewer: 'daily' | 'monthly' | 'radar'
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly' | 'radar'>('daily');
  const [monthlyData, setMonthlyData] = useState<{
    summary: Array<{
      employeeName: string;
      designation: string;
      daysPresent: number;
      daysLate: number;
      daysAbsent: number;
      totalLogged: number;
    }>;
  }>({ summary: [] });
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const searchParams = useSearchParams();

  useEffect(() => {
    const tab = searchParams?.get('tab');
    if (tab === 'radar' && canViewRadar) {
      setActiveTab('radar');
    } else if (tab === 'monthly' && canSeeTeam) {
      setActiveTab('monthly');
    }
  }, [searchParams, canViewRadar, canSeeTeam]);

  useEffect(() => {
    if (authLoading || !canSeeTeam) return;
    fetch('/api/employees')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.employees) setStaffOptions(data.employees);
      })
      .catch(() => {});
  }, [authLoading, canSeeTeam]);

  const fetchAttendance = useCallback(
    async (refresh = false) => {
      if (authLoading) return;
      if (refresh) setIsRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (canSeeTeam) {
          if (dateFilterMode === 'range') {
            params.set('from', fromDate);
            params.set('to', toDate);
          } else {
            params.set('date', selectedDate);
          }
          if (selectedEmployeeId !== 'all') {
            params.set('employee_id', selectedEmployeeId);
          }
        } else {
          // Non-privileged employee sees ONLY their own last 30 days history
          params.set('from', fromDate);
          params.set('to', toDate);
        }

        const res = await fetch(`/api/attendance?${params.toString()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const list: AttendanceRecord[] = data.attendance || [];
          setAttendanceList(list);
          if (data.summary) setSummary(data.summary);

          if (employee?.id) {
            const todayMatch = list.find((a) => a.date === todayStr && a.employee_id === employee.id);
            if (todayMatch) {
              setMyTodayRecord(todayMatch);
            } else if (canSeeTeam) {
              // Admin/manager viewing a past date or filtered staff still needs their own today punch status
              const myRes = await fetch(
                `/api/attendance?date=${todayStr}&employee_id=${employee.id}`,
                { cache: 'no-store' }
              );
              if (myRes.ok) {
                const myData = await myRes.json();
                setMyTodayRecord((myData.attendance && myData.attendance[0]) || null);
              }
            } else {
              setMyTodayRecord(null);
            }
          }
        }

        if (canSeeTeam) {
          const repParams = new URLSearchParams({ month: selectedMonth });
          if (selectedEmployeeId !== 'all') repParams.set('employee_id', selectedEmployeeId);
          const repRes = await fetch(`/api/attendance/report?${repParams.toString()}`, { cache: 'no-store' });
          if (repRes.ok) {
            const repData = await repRes.json();
            setMonthlyData({ summary: repData.summary || [] });
          }
        }
      } catch (err) {
        console.error('Failed to load attendance:', err);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [
      authLoading,
      canSeeTeam,
      employee?.id,
      dateFilterMode,
      selectedDate,
      fromDate,
      toDate,
      selectedEmployeeId,
      selectedMonth,
      todayStr,
    ]
  );

  useEffect(() => {
    fetchAttendance();
    const handleToggle = () => fetchAttendance();
    window.addEventListener('diksha_demo_toggle', handleToggle);
    return () => window.removeEventListener('diksha_demo_toggle', handleToggle);
  }, [fetchAttendance]);

  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      const res = await fetch(`/api/attendance/report?month=${selectedMonth}&format=xlsx`);
      if (!res.ok) throw new Error('Failed to generate attendance report');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Diksha_Attendance_Report_${selectedMonth}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error:', err);
      alert('Failed to download Excel report');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Check today's record for staff punch card
  const todayRecord = myTodayRecord || attendanceList.find((a) => a.date === todayStr);
  const hasCheckedInToday = !!todayRecord?.check_in;
  const hasCheckedOutToday = !!todayRecord?.check_out;

  const openPunchModal = (mode: 'check-in' | 'check-out') => {
    setPunchMode(mode);
    setPunchModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Attendance &amp; Geolocation Verification
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {canSeeTeam
              ? 'Owner Attendance Monitor: View Employee & Admin check-ins for today, any custom date, or the last 30 days.'
              : 'Your personal daily check-in / check-out terminal & attendance history.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchAttendance(true)}
            disabled={isRefreshing}
            className="border-slate-200"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          {canExportExcel && (
            <Button
              size="sm"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-medium shadow-xs"
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" />
              {isExportingExcel ? 'Exporting...' : 'Export to Excel (.xlsx)'}
            </Button>
          )}
        </div>
      </div>

      {/* Staff Quick Punch Card (Shown to employees/admins with an employee punch profile) */}
      {(!isSuperAdmin || Boolean(employee)) && (
        <div className="rounded-xl border border-amber-300/80 bg-linear-to-r from-amber-500/10 via-amber-500/5 to-transparent p-5 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Live Phone Attendance Terminal
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                Today&apos;s Status: {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  Check-in:{' '}
                  <strong className={todayRecord?.is_late ? 'text-amber-700 font-bold' : 'text-slate-900'}>
                    {todayRecord?.check_in
                      ? new Date(todayRecord.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : 'Not Recorded'}
                  </strong>
                  {todayRecord?.is_late && (
                    <span className="ml-1 rounded bg-amber-100 text-amber-800 px-1 text-[10px] font-bold">LATE</span>
                  )}
                </span>
                <span>•</span>
                <span>
                  Check-out:{' '}
                  <strong className="text-slate-900">
                    {todayRecord?.check_out
                      ? new Date(todayRecord.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : 'Not Recorded'}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!hasCheckedInToday ? (
                <Button
                  onClick={() => openPunchModal('check-in')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs px-5 py-2.5 text-sm gap-2"
                >
                  <Camera className="h-4 w-4" />
                  Check-In (Live Selfie)
                </Button>
              ) : !hasCheckedOutToday ? (
                <Button
                  onClick={() => openPunchModal('check-out')}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-xs px-5 py-2.5 text-sm gap-2"
                >
                  <Camera className="h-4 w-4" />
                  Check-Out (Live Selfie)
                </Button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-800 border border-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Shift Completed Today
                </div>
              )}
              <a
                href={ANDROID_APK_DOWNLOAD_URL}
                download="Diksha-CRM-Mobile.apk"
                className="inline-flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
              >
                <Smartphone className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span>Android App (.apk)</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Honest Limitations Transparency Notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-amber-50 p-2 text-amber-600 shrink-0">
            <Info className="h-5 w-5" />
          </div>
          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-800">Attendance System Architectural Disclosures &amp; Safeguards:</p>
            <p>
              1. <strong>Spot Geolocation Only:</strong> GPS coordinates and address are acquired solely at the moment of check-in and check-out. Background continuous tracking is disabled.
            </p>
            <p>
              2. <strong>Photo Verification Proof:</strong> The live camera snapshot functions as non-repudiable visual evidence. Biometric face-matching against historical templates is not performed.
            </p>
            <p>
              3. <strong>Anti-Spoofing &amp; Gallery Block:</strong> Device gallery/file-pickers are intentionally disabled. If location permission is denied by the employee, check-in fails immediately.
            </p>
          </div>
        </div>
      </div>

      {/* Non-privileged Employee: Personal Last 30 Days Attendance History Only */}
      {!canSeeTeam && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">My Attendance History (Last 30 Days)</h3>
              <p className="text-xs text-slate-500">Strictly your own personal punch records ({fromDate} to {toDate})</p>
            </div>
            <span className="text-xs font-bold text-slate-700">{attendanceList.length} days logged</span>
          </div>
          {attendanceList.length === 0 ? (
            <EmptyState
              title="No attendance records yet"
              description="Check in using the Live Selfie button above to record your daily attendance."
              icon={UserCheck}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Check-In</th>
                    <th className="py-2.5 px-4">Check-Out</th>
                    <th className="py-2.5 px-4">Selfie Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendanceList.map((rec) => {
                    const isLate = rec.is_late || rec.status === 'late';
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{rec.date}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isLate
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : rec.status === 'present'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-rose-50 text-rose-800 border-rose-300'
                            }`}
                          >
                            {isLate ? 'Late' : rec.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          {rec.check_in
                            ? new Date(rec.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          {rec.check_out
                            ? new Date(rec.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                            : 'Pending'}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            {rec.check_in_selfie_url && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoUrl(rec.check_in_selfie_url!)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Camera className="h-3 w-3 text-emerald-600" /> In
                              </button>
                            )}
                            {rec.check_out_selfie_url && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoUrl(rec.check_out_selfie_url!)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Camera className="h-3 w-3 text-rose-600" /> Out
                              </button>
                            )}
                            {!rec.check_in_selfie_url && !rec.check_out_selfie_url && (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Owner / Permitted Team Viewer Controls & Tabs */}
      {canSeeTeam && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                onClick={() => setActiveTab('daily')}
                className={`shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  activeTab === 'daily'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Staff &amp; Admin Muster Roll
              </button>
              <button
                onClick={() => setActiveTab('monthly')}
                className={`shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  activeTab === 'monthly'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Monthly Executive Report
              </button>
              {canViewRadar && (
                <button
                  onClick={() => setActiveTab('radar')}
                  className={`shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'radar'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <Navigation className="h-3.5 w-3.5" />
                  24/7 Live Fleet Radar
                </button>
              )}
            </div>

            {activeTab === 'monthly' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Select Month:</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-amber-500 focus:outline-hidden"
                />
              </div>
            )}
          </div>

          {/* Daily Muster Roll View (Supports Any Custom Date up to Last 30+ Days + Date Range) */}
          {activeTab === 'daily' && (
            <div className="space-y-4">
              {/* Custom Date & Last 30 Days Filter Toolbar */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 mr-1">
                      <Calendar className="h-4 w-4 text-amber-600" />
                      Lookup Mode:
                    </span>
                    <button
                      type="button"
                      onClick={() => setDateFilterMode('single')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        dateFilterMode === 'single'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Custom Date
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDateFilterMode('range');
                        setFromDate(getISTDateStr(-30));
                        setToDate(todayStr);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        dateFilterMode === 'range'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Last 30 Days Range
                    </button>
                  </div>

                  {/* Staff / Admin Filter */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Staff / Admin:</span>
                    <select
                      value={selectedEmployeeId}
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      <option value="all">All Employees &amp; Admins</option>
                      {staffOptions.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.profile?.full_name || 'Staff'} ({emp.profile?.role === 'admin' ? 'Admin' : 'Employee'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {dateFilterMode === 'single' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Today', offset: 0 },
                        { label: 'Yesterday', offset: -1 },
                        { label: '3 Days Ago', offset: -3 },
                        { label: '7 Days Ago', offset: -7 },
                        { label: '15 Days Ago', offset: -15 },
                        { label: '30 Days Ago', offset: -30 },
                      ].map((preset) => {
                        const dVal = getISTDateStr(preset.offset);
                        const active = selectedDate === dVal;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setSelectedDate(dVal)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              active
                                ? 'border-amber-500 bg-amber-100 text-amber-900'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
                        className="rounded-lg border border-slate-300 bg-white p-1.5 hover:bg-slate-50 cursor-pointer"
                        title="Previous day"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="date"
                        min={min30DaysStr}
                        max={todayStr}
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold focus:border-amber-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={selectedDate >= todayStr}
                        onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
                        className="rounded-lg border border-slate-300 bg-white p-1.5 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        title="Next day"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-600">From:</span>
                      <input
                        type="date"
                        min={min30DaysStr}
                        max={toDate}
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-600">To:</span>
                      <input
                        type="date"
                        min={fromDate}
                        max={todayStr}
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Showing records for last 30 days window ({fromDate} → {toDate})
                    </span>
                  </div>
                )}
              </div>

              {/* Daily KPI Metric Cards */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Records</span>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{summary.total}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Present (On Time)</span>
                  <p className="mt-1 text-2xl font-bold text-emerald-600">{summary.present}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Late (After 10:00 AM)</span>
                  <p className="mt-1 text-2xl font-bold text-amber-600">{summary.late}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600">Absent / Leave</span>
                  <p className="mt-1 text-2xl font-bold text-rose-600">{summary.absent}</p>
                </div>
              </div>

              {/* Attendance Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                {isLoading ? (
                  <div className="flex h-64 items-center justify-center">
                    <RefreshCw className="h-6 w-6 animate-spin text-amber-500" />
                  </div>
                ) : attendanceList.length === 0 ? (
                  <EmptyState
                    title="No data yet"
                    description={
                      dateFilterMode === 'range'
                        ? `No attendance punches recorded between ${fromDate} and ${toDate}.`
                        : `No attendance punches recorded for ${selectedDate}. Try checking another date or 'Last 30 Days Range'.`
                    }
                    icon={UserCheck}
                  />
                ) : (
                  <>
                    {/* Mobile Muster Roll Cards (< md) */}
                    <div className="divide-y divide-slate-100 md:hidden">
                      {attendanceList.map((rec) => {
                        const isLate = rec.is_late || rec.status === 'late';
                        return (
                          <div key={rec.id} className="p-3.5 space-y-2.5 bg-white">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm text-slate-900">
                                    {rec.employee?.profile?.full_name || 'Staff Member'}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                                    {rec.employee?.profile?.role === 'admin' ? 'Admin' : 'Staff'}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-400">
                                  {rec.date} • {rec.employee?.designation || 'Sales Agent'}
                                </span>
                              </div>
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  isLate
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : rec.status === 'present'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-rose-50 text-rose-800 border-rose-300'
                                }`}
                              >
                                {isLate ? 'Late' : rec.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                              <div className="rounded-lg bg-slate-50 p-2 border border-slate-100">
                                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">
                                  Check-In
                                </span>
                                <div className="flex items-center gap-2">
                                  {rec.check_in_selfie_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={rec.check_in_selfie_url}
                                      alt="In"
                                      onClick={() => setPreviewPhotoUrl(rec.check_in_selfie_url || null)}
                                      className="h-9 w-9 rounded object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="h-9 w-9 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                      <Camera className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-900 block">
                                      {rec.check_in
                                        ? new Date(rec.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                        : '—'}
                                    </span>
                                    {rec.check_in_latitude && rec.check_in_longitude && (
                                      <a
                                        href={`https://www.google.com/maps?q=${rec.check_in_latitude},${rec.check_in_longitude}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-amber-700 font-semibold underline"
                                      >
                                        Map Pin
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="rounded-lg bg-slate-50 p-2 border border-slate-100">
                                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">
                                  Check-Out
                                </span>
                                <div className="flex items-center gap-2">
                                  {rec.check_out_selfie_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={rec.check_out_selfie_url}
                                      alt="Out"
                                      onClick={() => setPreviewPhotoUrl(rec.check_out_selfie_url || null)}
                                      className="h-9 w-9 rounded object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="h-9 w-9 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                      <Camera className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-900 block">
                                      {rec.check_out
                                        ? new Date(rec.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                        : 'Pending'}
                                    </span>
                                    {rec.check_out_latitude && rec.check_out_longitude && (
                                      <a
                                        href={`https://www.google.com/maps?q=${rec.check_out_latitude},${rec.check_out_longitude}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-rose-700 font-semibold underline"
                                      >
                                        Map Pin
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Staff / Admin</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Check-In Selfie & Time</th>
                          <th className="py-3 px-4">Check-In Location</th>
                          <th className="py-3 px-4">Check-Out Selfie & Time</th>
                          <th className="py-3 px-4">Check-Out Location</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {attendanceList.map((rec) => {
                          const isLate = rec.is_late || rec.status === 'late';

                          return (
                            <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                                {rec.date}
                              </td>
                              {/* Employee Details */}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {rec.employee?.profile?.full_name || 'Staff Member'}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                      rec.employee?.profile?.role === 'admin'
                                        ? 'bg-slate-900 text-amber-300'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {rec.employee?.profile?.role === 'admin' ? 'Admin' : 'Staff'}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400">
                                  {rec.employee?.designation || 'Sales Agent'}
                                </span>
                              </td>

                              {/* Status */}
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    isLate
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : rec.status === 'present'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                      : 'bg-rose-50 text-rose-800 border-rose-300'
                                  }`}
                                >
                                  {isLate ? 'Late' : rec.status}
                                </span>
                              </td>

                              {/* Check-in info & Selfie */}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  {rec.check_in_selfie_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={rec.check_in_selfie_url}
                                      alt="Check-in Selfie"
                                      onClick={() => setPreviewPhotoUrl(rec.check_in_selfie_url || null)}
                                      className="h-9 w-9 rounded-md object-cover border border-slate-200 cursor-pointer hover:ring-2 hover:ring-amber-500"
                                      title="Click to view full photo"
                                    />
                                  ) : (
                                    <div className="h-9 w-9 rounded-md bg-slate-100 flex items-center justify-center text-slate-400">
                                      <Camera className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div>
                                    <span className="font-semibold text-slate-900 block">
                                      {rec.check_in
                                        ? new Date(rec.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                        : '—'}
                                    </span>
                                    {isLate && (
                                      <span className="text-[10px] text-amber-700 font-medium">After 10:15 AM</span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Check-in Location & Maps */}
                              <td className="py-3 px-4">
                                {rec.check_in_latitude && rec.check_in_longitude ? (
                                  <div>
                                    <a
                                      href={`https://www.google.com/maps?q=${rec.check_in_latitude},${rec.check_in_longitude}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-amber-700 hover:underline font-medium"
                                    >
                                      <MapPin className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                      <span>Google Maps</span>
                                    </a>
                                    <p className="text-[10px] text-slate-400 truncate max-w-[140px]">
                                      {rec.check_in_address || `${rec.check_in_latitude.toFixed(4)}, ${rec.check_in_longitude.toFixed(4)}`}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              {/* Check-out info & Selfie */}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  {rec.check_out_selfie_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={rec.check_out_selfie_url}
                                      alt="Check-out Selfie"
                                      onClick={() => setPreviewPhotoUrl(rec.check_out_selfie_url || null)}
                                      className="h-9 w-9 rounded-md object-cover border border-slate-200 cursor-pointer hover:ring-2 hover:ring-rose-500"
                                      title="Click to view full photo"
                                    />
                                  ) : (
                                    <div className="h-9 w-9 rounded-md bg-slate-100 flex items-center justify-center text-slate-400">
                                      <Camera className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div>
                                    <span className="font-semibold text-slate-900 block">
                                      {rec.check_out
                                        ? new Date(rec.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                        : 'Pending'}
                                    </span>
                                    {rec.is_early_leave && (
                                      <span className="text-[10px] text-rose-700 font-medium block">
                                        Early Leave (&lt; 7:00 PM)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Check-out Location & Maps */}
                              <td className="py-3 px-4">
                                {rec.check_out_latitude && rec.check_out_longitude ? (
                                  <div>
                                    <a
                                      href={`https://www.google.com/maps?q=${rec.check_out_latitude},${rec.check_out_longitude}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-rose-700 hover:underline font-medium"
                                    >
                                      <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                      <span>Google Maps</span>
                                    </a>
                                    <p className="text-[10px] text-slate-400 truncate max-w-[140px]">
                                      {rec.check_out_address || `${rec.check_out_latitude.toFixed(4)}, ${rec.check_out_longitude.toFixed(4)}`}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Monthly Executive View */}
          {activeTab === 'monthly' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Monthly Attendance Telemetry</h3>
                  <p className="text-xs text-slate-500">Aggregated muster totals for {selectedMonth}</p>
                </div>
                {canExportExcel && (
                  <Button
                    size="sm"
                    onClick={handleExportExcel}
                    disabled={isExportingExcel}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-xs w-full sm:w-auto"
                  >
                    <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                    Download Monthly .xlsx
                  </Button>
                )}
              </div>

              {monthlyData.summary.length === 0 ? (
                <EmptyState
                  title="No data yet"
                  description={`No monthly attendance summary recorded for ${selectedMonth}.`}
                  icon={UserCheck}
                />
              ) : (
                <>
                  {/* Mobile Monthly Cards (< md) */}
                  <div className="space-y-2.5 md:hidden">
                    {monthlyData.summary.map((row) => (
                      <div key={row.employeeName} className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-sm text-slate-900">{row.employeeName}</div>
                            <div className="text-[11px] text-slate-500">{row.designation}</div>
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {row.totalLogged} punches
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-white border border-slate-200 p-2 text-center text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Present</span>
                            <strong className="text-emerald-600">{row.daysPresent}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Late</span>
                            <strong className="text-amber-600">{row.daysLate}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Absent</span>
                            <strong className="text-rose-600">{row.daysAbsent}</strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">Designation</th>
                          <th className="py-3 px-4 text-center">Days Present</th>
                          <th className="py-3 px-4 text-center">Days Late</th>
                          <th className="py-3 px-4 text-center">Days Absent</th>
                          <th className="py-3 px-4 text-right">Total Punches</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {monthlyData.summary.map((row) => (
                          <tr key={row.employeeName} className="hover:bg-slate-50/80">
                            <td className="py-3 px-4 font-bold text-slate-900">{row.employeeName}</td>
                            <td className="py-3 px-4 text-slate-500">{row.designation}</td>
                            <td className="py-3 px-4 text-center font-bold text-emerald-600">{row.daysPresent}</td>
                            <td className="py-3 px-4 text-center font-bold text-amber-600">{row.daysLate}</td>
                            <td className="py-3 px-4 text-center font-bold text-rose-600">{row.daysAbsent}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold">{row.totalLogged}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 24/7 Live Fleet Radar View */}
          {activeTab === 'radar' && <LiveFleetRadar />}
        </div>
      )}

      {/* Camera Punch Modal */}
      <CameraPunchModal
        isOpen={punchModalOpen}
        onClose={() => setPunchModalOpen(false)}
        onSuccess={() => {
          setPunchModalOpen(false);
          fetchAttendance(true);
        }}
        mode={punchMode}
        employeeName={profile?.full_name}
      />

      {/* Selfie Photo Preview Modal */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div className="relative max-w-lg rounded-xl overflow-hidden bg-slate-900 border border-slate-700">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewPhotoUrl}
              alt="Live Attendance Proof"
              className="max-h-[80vh] w-auto object-contain"
            />
            <button
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black"
            >
              Close ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
