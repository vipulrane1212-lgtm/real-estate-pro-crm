'use client';

import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Property, Employee, RentalRecord, RentalStatus } from '@/lib/supabase/types';
import { useAuth } from '@/modules/auth/auth-context';

interface RentalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  rentalToEdit?: RentalRecord | null;
}

export function RentalModal({ isOpen, onClose, onSuccess, rentalToEdit }: RentalModalProps) {
  const isEdit = Boolean(rentalToEdit);
  const { isSuperAdmin, canModule } = useAuth();
  const canViewEmployees = isSuperAdmin || canModule('employees', 'view');

  const [properties, setProperties] = useState<Property[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState('');

  // Form Fields
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [offCrmBrokerName, setOffCrmBrokerName] = useState('');
  const [offCrmBrokerPhone, setOffCrmBrokerPhone] = useState('');
  const [agentId, setAgentId] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [rentDueDay, setRentDueDay] = useState('5');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [brokerageType, setBrokerageType] = useState<'months' | 'percentage'>('months');
  const [brokerageMonths, setBrokerageMonths] = useState('1');
  const [brokeragePct, setBrokeragePct] = useState('2.0');
  const [bookingAmount, setBookingAmount] = useState('');
  const [status, setStatus] = useState<RentalStatus>('active');
  const [notes, setNotes] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const resetForm = () => {
    setSelectedPropertyId('');
    setTenantName('');
    setTenantPhone('');
    setTenantEmail('');
    setTenantId('');
    setOwnerName('');
    setOwnerPhone('');
    setOffCrmBrokerName('');
    setOffCrmBrokerPhone('');
    setAgentId('');
    setMonthlyRent('');
    setDepositAmount('');
    setRentDueDay('5');
    setBrokerageType('months');
    setBrokerageMonths('1');
    setBrokeragePct('2.0');
    setBookingAmount('');
    setStatus('active');
    setNotes('');
    setErrorMessage('');
  };

  // Auto-calculate 11-month end date on start date change
  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (val) {
      const d = new Date(val);
      d.setMonth(d.getMonth() + 11);
      // Subtract 1 day for 11 months minus one day standard agreement
      d.setDate(d.getDate() - 1);
      setEndDate(d.toISOString().split('T')[0]);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (rentalToEdit) {
        setSelectedPropertyId(rentalToEdit.property_id || '__other__');
        setTenantName(rentalToEdit.tenant_name || '');
        setTenantPhone(rentalToEdit.tenant_phone || '');
        setTenantEmail(rentalToEdit.tenant_email || '');
        setTenantId(rentalToEdit.tenant_id || '');
        setOwnerName(rentalToEdit.owner_name || '');
        setOwnerPhone(rentalToEdit.owner_phone || '');
        setOffCrmBrokerName(rentalToEdit.off_crm_broker_name || '');
        setOffCrmBrokerPhone(rentalToEdit.off_crm_broker_phone || '');
        setAgentId(rentalToEdit.agent_id || '');
        setMonthlyRent(String(rentalToEdit.monthly_rent ?? ''));
        setDepositAmount(String(rentalToEdit.deposit_amount ?? ''));
        setRentDueDay(String(rentalToEdit.rent_due_day ?? '5'));
        setStartDate(rentalToEdit.agreement_start_date || '');
        setEndDate(rentalToEdit.agreement_end_date || '');
        setBrokerageType(rentalToEdit.brokerage_type || 'months');
        setBrokerageMonths(String(rentalToEdit.brokerage_months ?? '1'));
        setBrokeragePct(String(rentalToEdit.brokerage_percentage ?? '2.0'));
        setBookingAmount(String(rentalToEdit.booking_amount ?? ''));
        setStatus(rentalToEdit.status || 'active');
        setNotes(rentalToEdit.notes || '');
        setErrorMessage('');
      } else {
        resetForm();
        // Default dates
        const today = new Date().toISOString().split('T')[0];
        handleStartDateChange(today);
      }

      // Load properties
      fetch('/api/properties')
        .then((res) => res.json())
        .then((data) => {
          if (data.properties) {
            setProperties(data.properties);
          }
        })
        .catch(console.error);

      // Load employees (if permitted)
      if (canViewEmployees) {
        fetch('/api/employees')
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.employees) {
              setEmployees(data.employees);
            }
          })
          .catch(console.error);
      }
    }
  }, [isOpen, canViewEmployees, rentalToEdit]);

  // When property is selected, auto-fill owner & suggested rent
  const handlePropertyChange = (propId: string) => {
    setSelectedPropertyId(propId);
    const prop = properties.find((p) => p.id === propId);
    if (prop) {
      if (prop.owner_name) setOwnerName(prop.owner_name);
      if (prop.owner_phone) setOwnerPhone(prop.owner_phone);
      if (prop.price && (!monthlyRent || monthlyRent === '0')) {
        // If property is rental listing type, price is monthly rent
        setMonthlyRent(String(prop.price));
      }
      if (prop.assigned_agent_id) {
        setAgentId(prop.assigned_agent_id);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');

    try {
      const rentVal = Number(monthlyRent) || 0;
      const calculatedBrokerage =
        brokerageType === 'months'
          ? Math.round(rentVal * (Number(brokerageMonths) || 0))
          : Math.round((rentVal * (Number(brokeragePct) || 0)) / 100);
      void calculatedBrokerage;

      const isOtherProperty = selectedPropertyId === '__other__';
      if (isOtherProperty && !notes.trim()) {
        throw new Error('Please enter property details in Notes / Remarks for Other Property.');
      }

      const endpoint = isEdit ? `/api/rentals/${rentalToEdit!.id}` : '/api/rentals';
      const res = await fetch(endpoint, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property_id: isOtherProperty ? null : selectedPropertyId,
          tenant_name: tenantName,
          tenant_phone: tenantPhone,
          tenant_email: tenantEmail || null,
          tenant_id: tenantId || null,
          owner_name: ownerName || null,
          owner_phone: ownerPhone || null,
          off_crm_broker_name: offCrmBrokerName.trim() || null,
          off_crm_broker_phone: offCrmBrokerPhone.trim() || null,
          agent_id: agentId || null,
          monthly_rent: Number(monthlyRent),
          deposit_amount: Number(depositAmount) || 0,
          rent_due_day: Number(rentDueDay) || 5,
          agreement_start_date: startDate,
          agreement_end_date: endDate,
          brokerage_type: brokerageType,
          brokerage_months: brokerageType === 'months' ? Number(brokerageMonths) || 0 : null,
          brokerage_percentage: brokerageType === 'percentage' ? Number(brokeragePct) || 0 : null,
          booking_amount: Number(bookingAmount) || 0,
          status,
          notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${isEdit ? 'update' : 'create'} rental agreement`);
      }

      resetForm();
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error submitting rental');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEdit ? `Edit Rental Agreement #${rentalToEdit?.rental_number}` : 'New Rental Agreement'}
      description={isEdit ? 'Update tenancy details, brokerage commission, dates, or status (Owner Only).' : 'Create a formal tenancy contract, link inventory property, and record brokerage.'}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {errorMessage}
          </div>
        )}

        {/* Property Select */}
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Select Property *
          </label>
          <select
            required
            value={selectedPropertyId}
            onChange={(e) => handlePropertyChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden bg-white"
          >
            <option value="">-- Choose a Property --</option>
            <option value="__other__">Other Property</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.property_code || 'PROP'}) - {p.location || p.city} [₹{p.price?.toLocaleString('en-IN')}]
              </option>
            ))}
          </select>

          {selectedPropertyId === '__other__' && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
              <label className="block text-xs font-semibold text-slate-800">
                Other Property Notes / Remarks *
              </label>
              <textarea
                rows={2}
                required
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="Enter property address, society/building name, flat/shop details, or remarks..."
              />
            </div>
          )}
        </div>

        {/* Tenant Details */}
        <div className="border-t border-slate-100 pt-3">
          <h4 className="text-xs font-semibold text-slate-900 mb-2">Tenant Details</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tenant Full Name *
              </label>
              <input
                type="text"
                required
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="Vikas Saxena"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tenant Mobile Phone *
              </label>
              <input
                type="tel"
                required
                value={tenantPhone}
                onChange={(e) => setTenantPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="+91 98765 43210"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tenant Email
              </label>
              <input
                type="email"
                value={tenantEmail}
                onChange={(e) => setTenantEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="tenant@gmail.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Govt ID / Aadhaar / PAN
              </label>
              <input
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="ABCD1234E or Aadhaar"
              />
            </div>
          </div>
        </div>

        {/* Owner Details */}
        <div className="border-t border-slate-100 pt-3">
          <h4 className="text-xs font-semibold text-slate-900 mb-2">Owner / Landlord Details</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Owner Name
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="Ramesh Gupta"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Owner Phone
              </label>
              <input
                type="tel"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="+91 98765 00000"
              />
            </div>
          </div>
        </div>

        {/* Off-CRM Broker Details */}
        <div className="border-t border-slate-100 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">Off-CRM Broker Details</h4>
            <span className="text-[11px] text-slate-400">Optional</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Off-CRM Agent Name
              </label>
              <input
                type="text"
                value={offCrmBrokerName}
                onChange={(e) => setOffCrmBrokerName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="e.g. Suresh Verma"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Off-CRM Agent Phone
              </label>
              <input
                type="tel"
                value={offCrmBrokerPhone}
                onChange={(e) => setOffCrmBrokerPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="+91 98765 00000"
              />
            </div>
          </div>
        </div>

        {/* Financials & Dates */}
        <div className="border-t border-slate-100 pt-3">
          <h4 className="text-xs font-semibold text-slate-900 mb-2">Rent & Agreement Terms</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Monthly Rent (₹) *
              </label>
              <input
                type="number"
                required
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="e.g. 25000"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Security Deposit (₹)
              </label>
              <input
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="e.g. 50000"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Rent Due Day of Month
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={rentDueDay}
                onChange={(e) => setRentDueDay(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
                placeholder="5"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Agreement Start Date *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Agreement End Date (Default 11 Months) *
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Brokerage Type & Commission Calculator (% vs Months of Rent) */}
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Brokerage / Commission Calculation Mode
                </span>
                <span className="text-[11px] text-slate-500">
                  Choose whether broker commission is charged by Months of Rent (e.g. 1 mo / 1.5 mo) or by %.
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setBrokerageType('months')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    brokerageType === 'months'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Month(s) Rent
                </button>
                <button
                  type="button"
                  onClick={() => setBrokerageType('percentage')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    brokerageType === 'percentage'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By Percentage (%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
              {brokerageType === 'months' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Brokerage Months * <span className="text-[10px] font-normal text-slate-500">(e.g. 1 = 1 month rent, 1.5 = 1.5 months)</span>
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={brokerageMonths}
                      onChange={(e) => setBrokerageMonths(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:border-slate-900 focus:outline-hidden"
                      placeholder="1.5"
                    />
                    <div className="flex flex-wrap gap-1">
                      {['0.5', '1', '1.5', '2'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBrokerageMonths(preset)}
                          className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            brokerageMonths === preset
                              ? 'border-amber-500 bg-amber-100 text-amber-900'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {preset} Mo
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Brokerage Rate (%) <span className="text-[10px] font-normal text-slate-500">(% of Monthly Rent)</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={brokeragePct}
                    onChange={(e) => setBrokeragePct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:border-slate-900 focus:outline-hidden"
                    placeholder="2.0"
                  />
                </div>
              )}

              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Payable Brokerage Amount
                </div>
                <div className="text-base font-extrabold text-emerald-900">
                  ₹
                  {(brokerageType === 'months'
                    ? Math.round((Number(monthlyRent) || 0) * (Number(brokerageMonths) || 0))
                    : Math.round(((Number(monthlyRent) || 0) * (Number(brokeragePct) || 0)) / 100)
                  ).toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-emerald-700">
                  {brokerageType === 'months'
                    ? `${Number(brokerageMonths) || 0} month(s) × ₹${(Number(monthlyRent) || 0).toLocaleString('en-IN')}/mo`
                    : `${Number(brokeragePct) || 0}% of ₹${(Number(monthlyRent) || 0).toLocaleString('en-IN')}/mo`}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Assigned Agent {employees.length > 0 ? '(or Owner Direct)' : ''}
              </label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden bg-white"
              >
                <option value="">{employees.length > 0 ? '-- Owner (Company Direct) --' : '-- Auto Assign to Me --'}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.profile?.full_name || 'Agent'} ({emp.designation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RentalStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden bg-white"
              >
                <option value="active">Active</option>
                <option value="pending_booking">Pending Booking</option>
                <option value="notice_period">Notice Period</option>
                <option value="completed">Completed</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
          </div>
        </div>

        {selectedPropertyId !== '__other__' && (
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Agreement Notes / Special Clauses
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-hidden"
              placeholder="e.g. 10% annual escalation, 1 month notice period required..."
            />
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isLoading}
          >
            {isEdit ? 'Save Rental Changes' : 'Register Rental Agreement'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
