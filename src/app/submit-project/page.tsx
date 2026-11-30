'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  IndianRupee,
  Phone,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  MessageSquare,
  Clock,
  Check,
  Upload,
  Image as ImageIcon,
  X,
  Loader2,
  FileText,
  AlertCircle,
} from 'lucide-react';

const PROJECT_TYPES = [
  'Residential Gated Community',
  'Township Plots',
  'Luxury Apartments',
  'Commercial Complex',
  'Villa Enclave',
  'Mixed-Use Development',
  'Industrial / Warehousing',
];

interface UploadedMedia {
  id: string;
  url: string;
  name: string;
  size: number;
  isUploading?: boolean;
  error?: string;
}

function formatCurrencyINR(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} Lakh`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Client-side lightweight image optimizer for fast mobile uploads
async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size < 350 * 1024) return file; // Already lightweight

  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (e) => {
        const img = new Image();
        img.src = e.target?.result as string;
        img.onload = () => {
          const maxWidth = 1280;
          const maxHeight = 1280;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(file);
                return;
              }
              const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, '.jpg'), {
                type: 'image/jpeg',
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            },
            'image/jpeg',
            0.8
          );
        };
        img.onerror = () => resolve(file);
      };
      reader.onerror = () => resolve(file);
    } catch {
      resolve(file);
    }
  });
}

export default function SubmitProjectPage() {
  const [developerName, setDeveloperName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [projectName, setProjectName] = useState('');
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [location, setLocation] = useState('');
  const [reraNo, setReraNo] = useState('');
  const [totalUnits, setTotalUnits] = useState('');

  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');

  const [mediaList, setMediaList] = useState<UploadedMedia[]>([]);
  const [brochureUrl, setBrochureUrl] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedProject, setSubmittedProject] = useState<{
    id: string;
    name: string;
    location: string;
    phone: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Direct image file upload handler
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const availableSlots = 8 - mediaList.length;
    if (availableSlots <= 0) {
      setErrorMessage('Maximum 8 photos/documents allowed per project.');
      return;
    }

    const selectedFiles = Array.from(files).slice(0, availableSlots);

    for (const file of selectedFiles) {
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        setErrorMessage(`"${file.name}" is not a supported file. Please upload images (PNG, JPG, WebP) or PDF.`);
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage(`"${file.name}" exceeds 10MB limit.`);
        continue;
      }

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const localPreviewUrl = URL.createObjectURL(file);

      const newMedia: UploadedMedia = {
        id: tempId,
        url: localPreviewUrl,
        name: file.name,
        size: file.size,
        isUploading: true,
      };

      setMediaList((prev) => [...prev, newMedia]);

      // Compress image if needed for fast reliable transmission
      const fileToUpload = await compressImageFile(file);

      // Upload to server endpoint
      const formData = new FormData();
      formData.append('file', fileToUpload);

      try {
        const res = await fetch('/api/project-submissions/upload', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Upload failed');
        }

        setMediaList((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? { ...item, url: data.url, isUploading: false }
              : item
          )
        );
      } catch (err: unknown) {
        setMediaList((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  ...item,
                  isUploading: false,
                  error: err instanceof Error ? err.message : 'Upload failed',
                }
              : item
          )
        );
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveMedia = (id: string) => {
    setMediaList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!projectName.trim()) {
      setErrorMessage('Please enter the project name.');
      return;
    }
    if (!location.trim()) {
      setErrorMessage('Please enter project location / landmark in Lucknow.');
      return;
    }
    if (!developerName.trim()) {
      setErrorMessage('Please enter developer or firm name.');
      return;
    }
    if (!phone.trim()) {
      setErrorMessage('Please enter a valid mobile phone number.');
      return;
    }

    // Check if any media is still actively uploading
    const stillUploading = mediaList.some((m) => m.isUploading);
    if (stillUploading) {
      setErrorMessage('Please wait until all selected photos have finished uploading.');
      return;
    }

    setIsSubmitting(true);

    try {
      const minNum = priceMin ? Number(priceMin) : null;
      const maxNum = priceMax ? Number(priceMax) : null;

      const priceRangeStr =
        minNum && maxNum
          ? `${formatCurrencyINR(minNum)} - ${formatCurrencyINR(maxNum)}`
          : minNum
          ? `Starting from ${formatCurrencyINR(minNum)}`
          : maxNum
          ? `Up to ${formatCurrencyINR(maxNum)}`
          : '';

      // Collect successfully uploaded URLs
      const uploadedUrls = mediaList
        .filter((m) => !m.error && m.url && !m.url.startsWith('blob:'))
        .map((m) => m.url);

      // If user also entered a drive/brochure URL, add it to photos/documents
      const allPhotos = [...uploadedUrls];
      if (brochureUrl.trim() && !allPhotos.includes(brochureUrl.trim())) {
        allPhotos.push(brochureUrl.trim());
      }

      const descriptionFull = [
        description.trim(),
        reraNo.trim() ? `RERA / LDA No: ${reraNo.trim()}` : '',
        totalUnits.trim() ? `Scale / Units: ${totalUnits.trim()}` : '',
        brochureUrl.trim() ? `External Brochure / Drive: ${brochureUrl.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await fetch('/api/project-submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_name: projectName.trim(),
          project_type: projectType,
          location: location.trim(),
          price_range: priceRangeStr,
          price_min: minNum,
          price_max: maxNum,
          description: descriptionFull,
          photos: allPhotos,
          client_name: `${developerName.trim()}${contactPerson.trim() ? ` (${contactPerson.trim()})` : ''}`,
          client_phone: phone.trim(),
          client_email: email.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit project. Please try again.');
      }

      setSubmittedProject({
        id: data.submission?.id || 'PROJ-' + Math.floor(1000 + Math.random() * 9000),
        name: projectName.trim(),
        location: location.trim(),
        phone: phone.trim(),
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error submitting project proposal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setDeveloperName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setProjectName('');
    setProjectType(PROJECT_TYPES[0]);
    setLocation('');
    setReraNo('');
    setTotalUnits('');
    setPriceMin('');
    setPriceMax('');
    setMediaList([]);
    setBrochureUrl('');
    setDescription('');
    setSubmittedProject(null);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col justify-between selection:bg-amber-100 selection:text-amber-900">
      {/* Top Header matching CRM styling */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 shadow-2xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-900 block leading-tight">
                DIKSHA REAL ESTATE
              </span>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-amber-700 block">
                Partner & Builder Project Submission Desk
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="tel:+919839066100"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition"
            >
              <Phone className="h-3.5 w-3.5 text-amber-600" />
              <span>Desk: +91 98390 66100</span>
            </a>
            <Link
              href="/login"
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
            >
              Agent Login
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {submittedProject ? (
          /* Celebratory Confirmation Screen (White Corporate Executive Theme) */
          <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm text-center space-y-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600">
              <CheckCircle2 className="h-10 w-10" />
            </div>

            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                Proposal Received Successfully
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Thank You for Partnering with Diksha Real Estate!
              </h2>
              <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                Your project proposal for <span className="font-semibold text-slate-900">{submittedProject.name}</span> in{' '}
                <span className="font-semibold text-slate-900">{submittedProject.location}</span> has been logged directly into our
                management review desk.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 max-w-md mx-auto text-left text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span>Submission Reference:</span>
                <span className="font-mono font-bold text-slate-900">{submittedProject.id.slice(0, 12)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-500">
                <span>Evaluation Status:</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <Check className="h-3 w-3" /> Pending Review & Site Visit
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500">
                <span>Primary Contact Phone:</span>
                <span className="text-slate-900 font-semibold">{submittedProject.phone}</span>
              </div>
            </div>

            <div className="pt-2 text-xs text-slate-500 max-w-md mx-auto">
              Our Senior Commercial Desk will review the LDA / RERA details and get in touch within{' '}
              <strong className="text-slate-900 font-semibold">24 to 48 hours</strong> to schedule on-ground site verification.
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
              <a
                href={`https://wa.me/919839066100?text=${encodeURIComponent(
                  `Namaste Diksha Real Estate, I have submitted our project "${submittedProject.name}" for marketing collaboration.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-2.5 text-xs font-bold text-white shadow-xs transition"
              >
                <MessageSquare className="h-4 w-4" />
                Connect on WhatsApp
              </a>
              <button
                type="button"
                onClick={resetForm}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 px-5 py-2.5 text-xs font-semibold text-slate-700 transition cursor-pointer"
              >
                Submit Another Project
              </button>
            </div>
          </div>
        ) : (
          /* Submission Form (White Corporate Clean Theme) */
          <div className="space-y-6">
            {/* Header Hero */}
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                <span>Direct Developer & Landlord Mandates</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Submit Your Project to Diksha Real Estate
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto">
                Partner with Lucknow’s premier real estate consultancy. Fill in your project specifications and upload photos below for direct management review.
              </p>
            </div>

            {/* Value Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3 shadow-2xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">Direct Mandates</span>
                  <span className="text-slate-500">Zero middleman friction</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3 shadow-2xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Clock className="h-4.5 w-4.5" />
                </div>
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">48-Hour Review</span>
                  <span className="text-slate-500">Fast site verification</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3 shadow-2xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
                  <Building2 className="h-4.5 w-4.5" />
                </div>
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">Verified Buyers</span>
                  <span className="text-slate-500">Targeted Lucknow network</span>
                </div>
              </div>
            </div>

            {/* Main Form Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
              <form onSubmit={handleSubmit} className="space-y-7">
                {errorMessage && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Section 1: Developer Information */}
                <div className="space-y-3.5">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">1</span>
                      Developer / Landlord Contact Details
                    </h3>
                    <span className="text-[11px] text-slate-400 font-normal">* Required fields</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Developer / Firm / Owner Name <span className="text-amber-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={developerName}
                        onChange={(e) => setDeveloperName(e.target.value)}
                        placeholder="e.g. Shalimar Corp / Avadh Infratech"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Contact Person Name
                      </label>
                      <input
                        type="text"
                        value={contactPerson}
                        onChange={(e) => setContactPerson(e.target.value)}
                        placeholder="e.g. Ramesh Verma (Director)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile Phone Number <span className="text-amber-600">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="e.g. +91 98390 12345"
                          className="w-full rounded-lg border border-slate-300 bg-white pl-8.5 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Corporate / Email Address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="e.g. contact@developer.com"
                          className="w-full rounded-lg border border-slate-300 bg-white pl-8.5 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Project Specifications */}
                <div className="space-y-3.5">
                  <div className="border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">2</span>
                      Project Overview & Location
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Project / Township Name <span className="text-amber-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={projectName}
                        onChange={(e) => setProjectName(e.target.value)}
                        placeholder="e.g. Shalimar OneWorld Phase 2"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Project Classification <span className="text-amber-600">*</span>
                      </label>
                      <select
                        value={projectType}
                        onChange={(e) => setProjectType(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      >
                        {PROJECT_TYPES.map((pt) => (
                          <option key={pt} value={pt}>
                            {pt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Location / Landmark (Lucknow) <span className="text-amber-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g. Sultanpur Road / Amar Shaheed Path / Gomti Nagar Ext"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        RERA / LDA Approval No. (Optional)
                      </label>
                      <input
                        type="text"
                        value={reraNo}
                        onChange={(e) => setReraNo(e.target.value)}
                        placeholder="e.g. UPRERAPRJ123456"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Scale / Total Units / Land Area
                      </label>
                      <input
                        type="text"
                        value={totalUnits}
                        onChange={(e) => setTotalUnits(e.target.value)}
                        placeholder="e.g. 25 Acres, 140 Residential Plots, 3 Towers of 2 & 3 BHK"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Pricing */}
                <div className="space-y-3.5">
                  <div className="border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">3</span>
                      Price Range (INR)
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Minimum Unit Price (INR)
                      </label>
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="number"
                          min="0"
                          value={priceMin}
                          onChange={(e) => setPriceMin(e.target.value)}
                          placeholder="e.g. 3500000"
                          className="w-full rounded-lg border border-slate-300 bg-white pl-8.5 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                        />
                      </div>
                      {priceMin && (
                        <span className="text-[11px] text-amber-700 font-semibold mt-1 block">
                          Preview: {formatCurrencyINR(Number(priceMin))}
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Maximum Unit Price (INR)
                      </label>
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="number"
                          min="0"
                          value={priceMax}
                          onChange={(e) => setPriceMax(e.target.value)}
                          placeholder="e.g. 12000000"
                          className="w-full rounded-lg border border-slate-300 bg-white pl-8.5 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                        />
                      </div>
                      {priceMax && (
                        <span className="text-[11px] text-amber-700 font-semibold mt-1 block">
                          Preview: {formatCurrencyINR(Number(priceMax))}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 4: Direct Image Upload & Documentation */}
                <div className="space-y-3.5">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">4</span>
                      Project Photos & Layout Maps
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      {mediaList.length} / 8 files added
                    </span>
                  </div>

                  {/* Dropzone File Input */}
                  <div>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileSelect}
                      accept="image/*,application/pdf"
                      multiple
                      className="hidden"
                    />

                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-500 bg-slate-50/70 hover:bg-amber-50/20 p-5 text-center cursor-pointer transition group"
                    >
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200 shadow-2xs group-hover:scale-105 transition">
                        <Upload className="h-5 w-5 text-slate-600 group-hover:text-amber-600" />
                      </div>
                      <p className="mt-2 text-xs font-semibold text-slate-800">
                        Click here to upload photos or drag and drop
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Upload site photos, master layout maps, elevation renders, or brochures (PNG, JPG, WebP, PDF up to 10MB)
                      </p>
                    </div>
                  </div>

                  {/* Previews Grid */}
                  {mediaList.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      {mediaList.map((item) => (
                        <div
                          key={item.id}
                          className="relative rounded-lg border border-slate-200 bg-white p-2 shadow-2xs flex flex-col justify-between group overflow-hidden"
                        >
                          <div className="relative h-24 w-full rounded bg-slate-100 overflow-hidden flex items-center justify-center">
                            {item.url.endsWith('.pdf') ? (
                              <FileText className="h-8 w-8 text-slate-400" />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.url}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            )}

                            {item.isUploading && (
                              <div className="absolute inset-0 bg-white/80 backdrop-blur-2xs flex flex-col items-center justify-center">
                                <Loader2 className="h-5 w-5 text-amber-600 animate-spin" />
                                <span className="text-[9px] font-semibold text-slate-600 mt-1">Uploading...</span>
                              </div>
                            )}

                            {item.error && (
                              <div className="absolute inset-0 bg-rose-50/90 flex flex-col items-center justify-center p-1 text-center">
                                <AlertCircle className="h-4 w-4 text-rose-600" />
                                <span className="text-[9px] font-medium text-rose-700 leading-tight mt-0.5">{item.error}</span>
                              </div>
                            )}
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[11px]">
                            <span className="truncate max-w-[90px] font-medium text-slate-700" title={item.name}>
                              {item.name}
                            </span>
                            <span className="text-slate-400 text-[10px]">
                              {formatFileSize(item.size)}
                            </span>
                          </div>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveMedia(item.id)}
                            className="absolute top-1 right-1 h-5 w-5 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition cursor-pointer shadow-xs"
                            title="Remove file"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Secondary Drive/Brochure Link */}
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      External Google Drive / Dropbox / Website Link (Optional)
                    </label>
                    <div className="relative">
                      <ExternalLink className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="url"
                        value={brochureUrl}
                        onChange={(e) => setBrochureUrl(e.target.value)}
                        placeholder="https://drive.google.com/... or project link"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-8.5 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      If you already have a shared cloud folder or brochure PDF online, paste the link here.
                    </span>
                  </div>
                </div>

                {/* Section 5: Highlights & Commercial Notes */}
                <div className="space-y-3.5">
                  <div className="border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">5</span>
                      Key Amenities & Commercial Details
                    </h3>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Project Highlights, Amenities & Commercial Notes
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="e.g. 40-ft wide roads, underground electricity, gated clubhouse with pool, 100% boundary wall completed, LDA approved..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 focus:outline-hidden transition"
                    />
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white py-3 text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                        <span>Submitting Proposal...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Submit Project Proposal for Evaluation</span>
                      </>
                    )}
                  </button>
                  <p className="text-center text-[11px] text-slate-500 mt-2 flex items-center justify-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                    <span>All submissions are reviewed under strict confidentiality by Diksha Real Estate management.</span>
                  </p>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Corporate Light Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="max-w-5xl mx-auto px-4 space-y-1">
          <p className="font-medium text-slate-700">© {new Date().getFullYear()} Diksha Real Estate. All rights reserved.</p>
          <p className="text-[11px]">
            Lucknow Central Office • Vibhuti Khand, Gomti Nagar • Helpline: +91 98390 66100
          </p>
        </div>
      </footer>
    </div>
  );
}
