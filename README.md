# Mindanao Mission Academy - CeSA Election Management System (CeSA-EMS)

[![Live App](https://img.shields.io/badge/Production-mma--ems.online-003399?style=for-the-badge&logo=vercel&logoColor=white)](https://mma-ems.online)
[![Vue 3](https://img.shields.io/badge/Vue-3.5-42b883?style=for-the-badge&logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.3-646cff?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38bdf8?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Database%20%26%20Auth-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![AWS SES](https://img.shields.io/badge/AWS-SES%20Email%20Service-ff9900?style=for-the-badge&logo=amazonaws&logoColor=white)](https://aws.amazon.com/ses/)

---

## 📌 Overview

The **CeSA Election Management System (CeSA-EMS)** is a full-featured, secure, and automated web-based election management and voting platform engineered specifically for **Mindanao Mission Academy (MMA)** and its **Central Student Association (CeSA)**.

The system modernizes the student council election lifecycle—from initial election scheduling, student voter enrollment, and candidate application vetting, to secure digital balloting and instant, tamper-resistant result tallying.

- **Official Web Portal**: [https://mma-ems.online](https://mma-ems.online)
- **Institution**: Mindanao Mission Academy
- **Governing Body**: Central Student Association (CeSA) / Commission on Elections (COMELEC)

---

## 🚀 Key Features

### 1. 🛡️ Role-Based Access Control (RBAC)
CeSA-EMS provides dedicated, role-tailored dashboards and permission boundaries:

| Role | Responsibilities |
|---|---|
| **Main Administrator (CeSA Admin)** | Election calendar configuration, ballot setup, sub-admin management, candidacy approvals, system-wide announcements, activity logs, and election finalization. |
| **Registrar** | Master student database management, bulk CSV/Excel student roster import, section and grade level mapping, and credential reset handling. |
| **Student Affairs / Discipline** | Student disciplinary record tracking, incident logging, and candidate behavioral clearance checks. |
| **Guidance Counselor** | Academic standing reviews, moral character vetting, and candidate recommendation endorsements. |
| **Principal / COMELEC** | Institutional oversight, view-only candidate and party-list audit, and live voter turnout monitoring. |
| **Student / Voter** | Candidate application filing, platform viewing, party-list discovery, single-vote encrypted digital balloting, and real-time result viewing. |

---

### 2. 📅 Strict Election Lifecycle Enforcement
The election proceeds across automated, state-guarded phases:

```
[No Active Election] ➔ [Filing of Candidacy] ➔ [Campaign Period] ➔ [Voting Day] ➔ [Election Results]
```

- **Filing of Candidacy Guard**: Candidate applications and administrative approvals/rejections are **strictly locked** outside the candidacy phase. During Voting and Results, approval workflows are frozen to ensure ballot integrity.
- **Dynamic Phase Calculation**: Phase switches automatically based on configured start and end timestamps stored in Supabase with realtime synchronization.

---

### 3. 📝 Multi-Stage Candidacy Vetting Pipeline
Prospective student leaders apply through an integrated clearance pipeline requiring multi-tier institutional endorsements:
1. **Student Application**: Upload profile picture, certificate of candidacy, academic records, and statement of intent.
2. **Registrar Review**: Verifies grade level, section, and enrollment validity.
3. **Student Affairs Review**: Audits disciplinary records and incident history.
4. **Guidance Counselor Review**: Submits character evaluation and endorsement.
5. **Main Admin Final Action**: Approves or rejects candidate slate for official ballot inclusion.

---

### 4. 🗳️ Secure Digital Voting & Turnout Analytics
- **One-Student-One-Vote**: Enforced by atomic Supabase database constraints and voter status flags.
- **Live Turnout Dashboard**: Real-time graphs and turnout percentages categorized by Grade Level (Junior High & Senior High School) and Sections.
- **Tamper-Resistant Results**: Automatically tabulates results with instantaneous visual charts and exportable summary reports upon poll closing.

---

### 5. 📬 Automated Notifications & AWS SES Broadcasting
- **Full Roster Broadcasts**: When an election schedule is configured or updated, the system automatically dispatches official notification emails in throttled batches to the Main Admin, Sub-Admins, and enrolled Students.
- **Workflow Alerts**: Automated emails sent for application approvals, rejections, password reset requests, and voting day reminders.
- **Powered by Supabase Edge Functions**: Dispatched via AWS Simple Email Service (SES) with authenticated sender domain `mma-ems.online`.

---

## 🛠️ Technology Stack

- **Frontend**:
  - [Vue 3](https://vuejs.org/) (Composition API, `<script setup>`)
  - [TypeScript](https://www.typescriptlang.org/) for complete type safety
  - [Vite](https://vitejs.dev/) for fast builds and hot module replacement
  - [Tailwind CSS](https://tailwindcss.com/) with `@tailwindcss/vite`
  - [Lucide Vue Next](https://lucide.dev/) for clean, consistent UI iconography
  - [Radix Vue primitives](https://www.radix-vue.com/) & Sonner notifications
  - [SheetJS (xlsx)](https://sheetjs.com/) for student database import/export
- **Backend & Services**:
  - [Supabase](https://supabase.com/) (PostgreSQL, Row-Level Security policies, Auth, Realtime listeners)
  - [Supabase Edge Functions](https://supabase.com/docs/guides/functions) (Deno runtime) for server-side email dispatching
  - [AWS SES](https://aws.amazon.com/ses/) (Simple Email Service)
- **Deployment & Hosting**:
  - [Vercel](https://vercel.com/) with automated CI/CD and custom SSL domain (`https://mma-ems.online`)

---

## 📂 Project Architecture

```
CeSA/
├── caps2/
│   ├── README.md                      # Repository documentation
│   ├── package.json
│   └── Caps2-main/                    # Main Frontend Application
│       ├── index.html
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── vercel.json                # Vercel SPA routing configuration
│       ├── supabase/
│       │   └── functions/
│       │       └── send-election-email/  # Edge Function for AWS SES email dispatch
│       └── src/
│           ├── App.vue                # Root application & routing dispatcher
│           ├── main.ts                # Application entry point
│           ├── assets/                # Static assets, logos, and styles
│           ├── lib/                   # Supabase client and shared utilities
│           ├── services/              # Core business services:
│           │   ├── activityLogService.ts
│           │   ├── authService.ts
│           │   ├── candidateService.ts
│           │   ├── electionService.ts
│           │   ├── emailService.ts
│           │   ├── incidentService.ts
│           │   ├── notificationService.ts
│           │   ├── partyService.ts
│           │   ├── studentService.ts
│           │   └── voteService.ts
│           └── components/            # Vue components:
│               ├── AdminLayout.vue               # Main administrative shell
│               ├── ApprovalModule.vue            # Multi-tier candidate approval
│               ├── CandidateManagement.vue       # Candidate application management
│               ├── ElectionSetup.vue             # Election calendar & config
│               ├── PositionManagement.vue        # Council positions setup
│               ├── VotersManagement.vue          # Student list & voter tracking
│               ├── RegistrarDashboard.vue        # Registrar student management
│               ├── StudentAffairDashboard.vue    # Disciplinary & incident tracking
│               ├── MonitoringDashboard.vue       # Live election day turnout
│               ├── PostElectionModule.vue        # Election results & reports
│               ├── VotingModule.vue              # Student digital ballot
│               └── common/                       # Reusable UI components
```

---

## 💻 Getting Started

### Prerequisites
- **Node.js** (v18.x or higher)
- **npm** or **pnpm**

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/<your-username>/caps2.git
   cd caps2/Caps2-main
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env.local` file inside the `Caps2-main` directory:
   ```env
   VITE_SUPABASE_URL=https://your-supabase-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

4. **Run the local development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

5. **Typecheck & Production Build**:
   ```bash
   # Run TypeScript type check
   npx vue-tsc --noEmit

   # Build for production
   npm run build
   ```

---

## 🔒 Security & Data Integrity

- **Row Level Security (RLS)**: PostgreSQL tables are protected with strict Supabase RLS policies ensuring students cannot manipulate ballots, candidate records, or administrative logs.
- **Tamper-Evident Activity Logging**: Every administrative action (candidate approvals, student updates, schedule modifications) is committed to an immutable audit trail (`activity_logs`).
- **Encrypted Password Storage**: User passwords are securely hashed using bcrypt prior to database storage.
- **Atomic Vote Recording**: Ballots are processed within isolated transactions to eliminate double-voting risks.

---

## 📜 License & Credits

Developed for **Mindanao Mission Academy (MMA)** and the **Central Student Association (CeSA)**.  
All rights reserved © 2026.
