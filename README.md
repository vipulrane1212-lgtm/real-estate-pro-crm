# Real Estate Pro CRM — Diksha Real Estate

> **Enterprise Real Estate CRM, Automated Payroll & Incentive Engine, Attendance Deduction System, and Field Operations Platform** built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS 4**, **PostgreSQL 16 / Neon**, **Supabase Storage**, and a **Capacitor Android Companion App**.

[![Live Production](https://img.shields.io/badge/Live%20App-Vercel-black?logo=vercel)](https://real-estate-pro-crm.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql)](https://www.postgresql.org/)
[![Android](https://img.shields.io/badge/Android-Capacitor-3DDC84?logo=android)](./mobile-app)

![Owner Executive Dashboard](screenshots/01_dashboard.png)

---

## Table of Contents

- [Overview](#overview)
- [Role-Based Access Control ("Only One God" RBAC)](#role-based-access-control-only-one-god-rbac)
- [Core Modules & Features](#core-modules--features)
  - [1. Owner Executive Financial Dashboard](#1-owner-executive-financial-dashboard-dashboard)
  - [2. Automated Salary & Incentive Engine](#2-automated-salary--incentive-engine-salary-incentives)
  - [3. Attendance, Live GPS/Selfie & Auto Salary Deduction](#3-attendance-live-gpsselfie--auto-salary-deduction-attendance)
  - [4. Public Builder & Landlord Project Portal](#4-public-builder--landlord-project-portal-submit-project--projects)
  - [5. Lead Management, Auto-Matching & WhatsApp](#5-lead-management-auto-matching--whatsapp-leads--whatsapp)
  - [6. Property Inventory & 360° Virtual Tours](#6-property-inventory--360-virtual-tours-properties)
  - [7. Deals, Brokerage Accounting, Rentals & Expenses](#7-deals-brokerage-accounting-rentals--expenses-brokerage--rentals--accounts)
  - [8. Follow-ups, Site Visits, Calls, Neural Monitor & Reports](#8-follow-ups-site-visits-calls-neural-monitor--reports)
- [Tech Stack](#tech-stack)
- [Local Setup & Quick Start](#local-setup--quick-start)
- [Database Migrations](#database-migrations)

---

## Overview

**Real Estate Pro CRM** is a full-stack, role-isolated real estate operations platform tailored for brokerages, property consultants, and developer sales teams. It unifies:
- **Executive P&L & Cashflow Tracking** (Overall Business, 30th-to-30th Monthly Cycle, Total Expenses, Net Profit/Loss)
- **Automated Payroll & Multi-Structure Incentives** (Net Brokerage Received basis, 1st-of-month auto-reset, 6+ months immutable archive)
- **Strict Office-Timing Attendance** (`10:00 AM – 7:00 PM` IST, `15`-min grace, Early Leaving tracking, `5 Marks = 1 Full Day` automatic deduction)
- **Public Builder Project Submission Portal** (`/submit-project` with direct multi-image upload & WhatsApp sharing)
- **End-to-End Sales & Rental Pipeline** (Leads Kanban, 360° Property Tours, Follow-up Alarms, Site Visits, Deals & Brokerage, Rentals, Office Expenses, Live Fleet Radar, and Android Companion App).

---

## Role-Based Access Control ("Only One God" RBAC)

| Role | Access Scope | Financial & Payroll Visibility |
| :--- | :--- | :--- |
| **Owner (`super_admin`)** | Full system governance, team roster, special privileges, and global settings | Sees **4 Executive Financial Boxes**, full team payroll, and controls all salary/incentive/attendance rules (`/settings?tab=payroll`) |
| **Management (`admin`)** | Configurable module permissions granted by Owner | Sees only **own** salary & incentive record (plus Company Total Business if assigned `company` scope); **cannot** view P&L boxes or edit payroll rules |
| **Field Executive (`employee`)** | Strictly isolated to assigned leads, own deals, own attendance, and follow-ups | Sees **only** personal salary, target progress, and personal 6-month payslips (`403 Forbidden` on admin/payroll settings) |

---

## Core Modules & Features

### 1. Owner Executive Financial Dashboard (`/dashboard`)
Strictly visible to the **Company Owner (`super_admin`)** at the top of `/dashboard`:
- **Overall Business**: Cumulative company business from CRM launch to today.
- **Current Month Business (`30th → 30th`)**: Real-time revenue inside the active closing cycle (`prev 30th` to `next 30th`, auto-adjusted for Feb `28/29`).
- **Total Expenses**: Automatically sums current-cycle **Office & Rent Expenses** (`public.expenses`) **+** **Staff Fixed Salaries** **+** **Earned Incentives** **+** **Bonus/Adjustments**.
- **Net Profit / Loss**: Automatic `Current Month Business - Total Expenses` (displays green **Net Profit** when `>= 0` or rose **Net Loss** `-₹X` with loss badge when `< 0`).

---

### 2. Automated Salary & Incentive Engine (`/salary-incentives`, `/settings?tab=payroll`)
- **Default Revenue Basis (`paid_brokerage`)**: Credits business only after **Net Brokerage Received** is recorded in **Deals & Brokerage** (`paid_brokerage > 0` across sales & rentals), with a 1-click toggle to `closed_brokerage` for Owner.
- **3 Owner-Customizable Compensation Structures** (plus `Custom Rule`):
  1. **Management (`management`)**: `₹20,000` Fixed Salary, Overall Company Net Brokerage, first `₹2,00,000` @ `₹0`, **2%** continuous above `₹2,00,000`.
  2. **Field Executive — Option A (`field_option_a`)**: `₹10,000` Fixed Salary, Own Net Brokerage, first `₹50,000` @ `₹0`, **10%** above `₹50,000`.
  3. **Field Executive — Option B (`field_option_b`)**: `₹15,000` Fixed Salary, Own Net Brokerage, first `₹1,00,000` @ `₹0`, **10%** above `₹1,00,000`.
  4. **Only Incentive Basis (`only_incentive`)**: `₹0` Fixed Salary, `₹0` minimum target (no limit), **25%** fixed from `₹0` on Own Net Brokerage.
- **6+ Months Immutable Archive & Auto Reset**: Closes automatically on the 30th (Feb `28/29`), resets live counters to `₹0` on the 1st, supports Owner Bonus/Deduction adjustments, `Mark Paid` tracking, and CSV export.

![Salary & Incentives Ledger](screenshots/17_salary_incentives.png)

![Owner Payroll & Timing Controls](screenshots/18_payroll_settings.png)

---

### 3. Attendance, Live GPS/Selfie & Auto Salary Deduction (`/attendance`)
- **Mandatory Live Selfie & GPS Check-In/Out**: Blocks gallery uploads; captures real-time camera selfie and Google Maps coordinates.
- **Office Timing Policy (`10:00 AM – 7:00 PM` IST)**:
  - **15-Min Grace Period**: Check-in up to `10:15:59 AM` IST = On-Time; **`10:16 AM` or later** = **Late Mark (`is_late`)**.
  - **Early Leaving**: Check-out **before `7:00 PM` (`19:00` IST)** = **Early Leaving Mark (`is_early_leave`)**.
- **Automatic 5-Mark Salary Deduction**:
  - Every **5 Late Marks** = **1 Full Day Fixed Salary** deducted.
  - Every **5 Early Leaving Marks** = **1 Full Day Fixed Salary** deducted.
  - Deducted strictly from Fixed Salary (earned incentives are untouched; `Only Incentive` staff have `₹0` deduction). Fully configurable by Owner in **Settings → Salary & Incentive Controls**.

![Attendance Muster Roll](screenshots/08_attendance.png)

---

### 4. Public Builder & Landlord Project Portal (`/submit-project`, `/projects`)
- **Unauthenticated Public Intake (`/submit-project`)**: Clean executive white-themed portal where external builders, developers, and landowners submit projects without CRM credentials.
- **Direct Multi-Image Upload (`/api/project-submissions/upload`)**: In-browser photo compression, drag-and-drop preview grid (up to 8 photos/PDFs), and serverless-resilient storage.
- **CRM Review Queue (`/projects`)**: 1-click **Copy Form Link** & **Share WhatsApp** banner, photo thumbnail previews, and **`Approve & List`** (auto-creates an active listing in `/properties`) or **`Reject`**.

![Public Project Submission Portal](screenshots/19_submit_project.png)

![Client Projects Review Queue](screenshots/07_client_projects.png)

---

### 5. Lead Management, Auto-Matching & WhatsApp (`/leads`, `/whatsapp`)
- **Kanban Board & List View**: Drag-and-drop stages (*New, Contacted, Follow-up, Site Visit, Negotiation, Closed Won, Closed Lost*).
- **CSV Import/Export & Bulk Assignment**: Downloadable template, duplicate detection, and chronological activity timeline (`lead_history`).
- **Weighted Auto-Matching Engine (`/api/properties/matched`)**: Matches leads to properties by location, listing type, ±15% budget window, and BHK/requirement score.
- **1-Click WhatsApp Integration**: Pre-filled client messages with property/project links.

![Leads Kanban](screenshots/02_leads_kanban.png)

---

### 6. Property Inventory & 360° Virtual Tours (`/properties`)
- **Multi-Category Listings**: *New Project, Resale, Rental, Commercial, Plot/Land* with status tracking (*Available, Hold, Sold, Rented*).
- **Multi-Room Gallery & 360° Panorama Viewer**: Room-by-room photo explorer, video uploads, documents, and interactive equirectangular 360° viewer.

![Property Inventory](screenshots/06_properties.png)

---

### 7. Deals, Brokerage Accounting, Rentals & Expenses (`/brokerage`, `/rentals`, `/accounts`)
- **Deals & Brokerage Accounting**: Tracks gross brokerage, collected (`paid_brokerage`), pending collection, and supports **Owner Direct** closures.
- **Rentals**: Lease agreements with `%` or `Months of Rent` brokerage modes, rent payment tracking, and expiry alerts.
- **Office Expenses & Document Vault**: Categorized expense tracking (Rent, Utilities, Marketing, etc.) integrated directly into Owner Dashboard P&L, plus centralized document storage (`/documents`).

![Deals & Brokerage Accounting](screenshots/11_deals_brokerage.png)

![Rentals Management](screenshots/05_rentals.png)

---

### 8. Follow-ups, Site Visits, Calls, Neural Monitor & Reports
- **Follow-ups & Alarms (`/follow-ups`)**: Overdue alarm popup, snooze, and completion tracking.
- **Site Visits (`/site-visits`) & Calls (`/calls`)**: Client inspection logs (*Hot / Warm / Cold*) and telephony webhook logging (`/api/webhooks/telephony`).
- **Neural Monitor (`/neural-monitor`) & Reports (`/reports`)**: Live fleet radar, system health graph, and Excel/CSV analytics export.
- **Android Companion App (`mobile-app/`)**: Capacitor Android wrapper with background GPS & live camera support.

![Reports & Analytics](screenshots/14_reports_analytics.png)

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Turbopack) |
| **Language** | TypeScript (Strict Mode) |
| **UI & Styling** | Tailwind CSS 4, Lucide Icons |
| **Database** | PostgreSQL 16 / Neon (RLS, Triggers, Indexes) |
| **Auth & Storage** | Signed Session Cookie Auth + Supabase Storage / Local & Serverless Fallback |
| **Deployment** | Vercel ([real-estate-pro-crm.vercel.app](https://real-estate-pro-crm.vercel.app)) |
| **Mobile** | Capacitor Android (`mobile-app/`) |

---

## Local Setup & Quick Start

### Prerequisites
- **Node.js** v18.18+ or v20+
- **PostgreSQL 16** running locally on port `5432` with database `diksha_crm`

### Installation
```bash
git clone https://github.com/vipulrane1212-lgtm/real-estate-pro-crm.git
cd real-estate-pro-crm
npm install
```

### Environment Configuration
Copy `.env.example` to `.env.local` and configure your database and app URL:
```env
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=local-anon-key-placeholder
SUPABASE_SERVICE_ROLE_KEY=local-service-role-key-placeholder
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/diksha_crm
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Run Development Server
```bash
npm run dev
```

---

## Database Migrations

Apply all SQL migrations in `supabase/migrations/` sequentially (`001` through `019`):
- `20261120000001_initial_schema.sql` through `20261125000014_demo_mode_columns.sql` — Core CRM schema, RBAC, media, and demo isolation
- `20261128000015_salary_incentive_system.sql` — Automated Payroll, 6-month archive & RLS
- `20261130000016_owner_and_rental_brokerage_mode.sql` — Owner-direct deals & rental brokerage modes
- `20261130000017_rental_off_crm_broker.sql` — Off-CRM broker support on rentals
- `20261201000018_updated_salary_incentive_structures.sql` — 3 Salary/Incentive structures & `paid_brokerage` default
- `20261201000019_attendance_timing_deductions.sql` — `10:15 AM` grace, `< 7:00 PM` early leave & `5-mark` salary deduction
