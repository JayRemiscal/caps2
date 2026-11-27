# CeSA Student Council Election System — Data Dictionary

**Institution:** Mindanao Mission Academy (MMA)  
**Database Platform:** Supabase (PostgreSQL)  
**Total Tables:** 19 Tables  

This document serves as the formal **Data Dictionary** for the CeSA Student Council Election System database, detailing the structure, field definitions, constraints, and relationships for every table.

---

## Table of Contents
1. [admin_accounts](#1-admin_accounts)
2. [sub_admins](#2-sub_admins)
3. [students](#3-students)
4. [election_config](#4-election_config)
5. [positions](#5-positions)
6. [parties](#6-parties)
7. [party_members](#7-party_members)
8. [party_applications](#8-party_applications)
9. [candidacy_applications](#9-candidacy_applications)
10. [candidates](#10-candidates)
11. [votes](#11-votes)
12. [vote_choices](#12-vote_choices)
13. [teacher_recommendations](#13-teacher_recommendations)
14. [teacher_student_connections](#14-teacher_student_connections)
15. [notifications](#15-notifications)
16. [incident_records](#16-incident_records)
17. [election_archives](#17-election_archives)
18. [activity_logs](#18-activity_logs)
19. [student_info_requests](#19-student_info_requests)

---

### 1. `admin_accounts`
Stores system super-administrator accounts responsible for global system maintenance and election management.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | No | **PK** | `gen_random_uuid()` | Unique primary key for the administrator account. |
| `email` | `TEXT` | No | **UNIQUE** | — | Login email address for the administrator (e.g. `admin@mma.edu`). |
| `password` | `TEXT` | No | — | — | Securely hashed password string (Bcrypt). |
| `full_name` | `TEXT` | No | — | `'CeSA Admin'` | Display name of the administrator. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp when the admin account was created. |

---

### 2. `sub_admins`
Stores institutional faculty and staff accounts with Role-Based Access Control (RBAC).

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique identifier string for the sub-admin. |
| `full_name` | `TEXT` | No | — | — | Full name of the faculty/staff member. |
| `email` | `TEXT` | No | **UNIQUE** | — | Institutional email address used for login. |
| `password` | `TEXT` | No | — | — | Securely hashed password string. |
| `role` | `TEXT` | No | **CHECK** | — | Staff role: `'principal'`, `'teacher'`, `'registrar'`, `'studentaffair'`. |
| `teacher_type` | `TEXT` | Yes | **CHECK** | — | Teacher classification: `'adviser'` or `'subject'` (teachers only). |
| `grade_level` | `TEXT` | Yes | — | — | Grade level assigned to an advisory teacher (e.g. `'Grade 10'`). |
| `section` | `TEXT` | Yes | — | — | Section assigned to an advisory teacher (e.g. `'Diamond'`). |
| `subject_field` | `TEXT` | Yes | — | — | Subject department taught (for subject teachers). |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp when the sub-admin was provisioned. |
| `created_by` | `TEXT` | No | **FK** | — | References `admin_accounts(email)`. |

---

### 3. `students`
Stores comprehensive academic, personal, and voting records for all registered students.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Internal UUID/string primary key. |
| `student_id` | `TEXT` | No | **UNIQUE** | — | Official institutional student ID number (e.g. `2026001`). |
| `full_name` | `TEXT` | No | — | — | Full name stored as `LastName, FirstName MiddleName`. |
| `email` | `TEXT` | Yes | **UNIQUE** | — | Student's institutional or personal email address. |
| `password` | `TEXT` | Yes | — | — | Student login password (defaults to their `student_id`). |
| `grade_level` | `TEXT` | No | — | — | Current enrolled grade (`Grade 7` to `Grade 12`). |
| `section` | `TEXT` | No | — | — | Enrolled class section name. |
| `current_section` | `TEXT` | Yes | — | — | Current academic year section assignment. |
| `previous_section` | `TEXT` | Yes | — | — | Previous school year section assignment. |
| `gwa` | `NUMERIC(4,2)`| Yes | — | — | General Weighted Average (GPA) for candidacy screening. |
| `religion` | `TEXT` | Yes | — | — | Affiliated religious denomination. |
| `status` | `TEXT` | No | **CHECK** | `'active'` | Enrollment status: `'active'` or `'inactive'`. |
| `is_transferee` | `BOOLEAN` | No | — | `false` | Flag indicating whether the student is a transferee. |
| `has_voted` | `BOOLEAN` | No | — | `false` | Voting status flag; set to `true` once ballot is submitted. |
| `is_candidate` | `BOOLEAN` | No | — | `false` | Flag indicating if student is an accredited candidate. |
| `age` | `INTEGER` | Yes | — | — | Student's age in years. |
| `gender` | `TEXT` | Yes | — | — | Biological sex / gender of the student. |
| `lrn` | `TEXT` | Yes | — | — | 12-digit DepEd Learner Reference Number. |
| `contact_number`| `TEXT` | Yes | — | — | Mobile or landline contact number. |
| `home_address` | `TEXT` | Yes | — | — | Residential home address. |
| `is_baptized` | `BOOLEAN` | Yes | — | — | Baptism status of the student. |
| `behavior_grade`| `TEXT` | Yes | — | — | Conduct evaluation grade: `'A'`, `'B'`, `'C'`, or `'D'`. |
| `profile_photo` | `TEXT` | Yes | — | — | Base64 data string or cloud URL of profile photo. |
| `transfer_date` | `DATE` | Yes | — | — | Date of transfer into the academy (if transferee). |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp when student record was created. |
| `updated_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp of last student record modification. |

---

### 4. `election_config`
Controls the master operational parameters and active schedule of the election.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | No | **PK** | auto-increment | Configuration record ID. |
| `election_name` | `TEXT` | No | — | — | Official title (e.g. `Student Council Election 2026-2027`). |
| `description` | `TEXT` | Yes | — | — | Detailed overview or instructions for the election. |
| `pre_election_start` | `TIMESTAMPTZ`| No | — | — | Candidacy filing window opening date/time. |
| `pre_election_end` | `TIMESTAMPTZ`| No | — | — | Candidacy filing deadline date/time. |
| `voting_start` | `TIMESTAMPTZ`| No | — | — | Official voting polls opening date/time. |
| `voting_end` | `TIMESTAMPTZ`| No | — | — | Official voting polls closing date/time. |
| `post_election_start`| `TIMESTAMPTZ`| No | — | — | Post-election & results compilation phase start. |
| `post_election_end` | `TIMESTAMPTZ`| Yes | — | — | Optional formal election conclusion date. |
| `ballot_published` | `BOOLEAN` | No | — | `false` | Whether official ballots are unlocked for voters. |
| `results_published`| `BOOLEAN` | No | — | `false` | Whether final election results are publicly visible. |
| `created_by_admin` | `TEXT` | Yes | **FK** | — | References `admin_accounts(email)`. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Record creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | No | — | `now()` | Last settings update timestamp. |

---

### 5. `positions`
Defines the Student Council officer positions open for election.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique identifier string (e.g. `pos-pres-01`). |
| `title` | `TEXT` | No | **UNIQUE** | — | Official position title (e.g. `President`, `Vice President`). |
| `display_order` | `SMALLINT` | No | — | `0` | Sort index for ordering positions on ballots and dashboards. |
| `max_winners` | `SMALLINT` | No | — | `1` | Maximum number of seats won (e.g. 1 for President, 6 for Senator). |
| `election_config_id`| `INTEGER` | Yes | **FK** | — | References `election_config(id)`. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp when position was defined. |

---

### 6. `parties`
Stores registered political party slates established by student candidates.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique party identifier string. |
| `party_name` | `TEXT` | No | **UNIQUE** | — | Official name of the student party slate. |
| `creator_student_id`| `TEXT` | No | **FK** | — | References `students(student_id)` (Party Founder / Presidential Candidate). |
| `description` | `TEXT` | Yes | — | — | Party mission statement, platform, or advocacy. |
| `status` | `TEXT` | No | **CHECK** | `'pending'` | Review status: `'pending'`, `'approved'`, `'rejected'`. |
| `reviewed_by` | `TEXT` | Yes | — | — | Staff/Admin reviewer name or identifier. |
| `reviewed_at` | `TIMESTAMPTZ` | Yes | — | — | Timestamp when party was reviewed. |
| `reviewer_note` | `TEXT` | Yes | — | — | Administrative comments or rejection reasons. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Party registration timestamp. |
| `updated_at` | `TIMESTAMPTZ` | No | — | `now()` | Last modification timestamp. |

---

### 7. `party_members`
Junction table tracking membership of students within political parties.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | No | **PK** | auto-increment | Auto-incrementing primary key. |
| `party_id` | `TEXT` | No | **FK** | — | References `parties(id)`. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `joined_at` | `TIMESTAMPTZ` | No | — | `now()` | Timestamp when student joined the party. |

---

### 8. `party_applications`
Tracks formal requests submitted by students to join an existing registered party slate.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Application identifier. |
| `party_name` | `TEXT` | No | — | — | Target party slate name. |
| `student_id` | `TEXT` | No | — | — | Applying student's ID number. |
| `student_name` | `TEXT` | Yes | — | — | Name of applicant. |
| `student_email` | `TEXT` | Yes | — | — | Email of applicant. |
| `grade_level` | `TEXT` | Yes | — | — | Grade level of applicant. |
| `position` | `TEXT` | Yes | — | — | Council position sought under the party. |
| `candidacy_application_id` | `TEXT` | Yes | **FK** | — | References `candidacy_applications(id)`. |
| `status` | `TEXT` | No | — | `'pending'` | Review status (`pending`, `approved`, `rejected`). |
| `reviewed_date` | `TIMESTAMPTZ` | Yes | — | — | Timestamp when party head reviewed request. |
| `reviewer_note` | `TEXT` | Yes | — | — | Feedback or notes from party leadership. |
| `created_at` | `TIMESTAMPTZ` | Yes | — | `now()` | Submission timestamp. |

---

### 9. `candidacy_applications`
Stores formal certificate of candidacy filings submitted by students during the pre-election period.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique application filing ID. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `full_name` | `TEXT` | No | — | — | Full name of applicant. |
| `email` | `TEXT` | Yes | — | — | Contact email address. |
| `grade_level` | `TEXT` | No | — | — | Grade level at time of filing. |
| `position_applying`| `TEXT` | No | — | — | Position sought (references `positions(title)`). |
| `platform_statement`| `TEXT`| Yes | — | — | Detailed election platform / platform advocacy. |
| `party_affiliation`| `TEXT` | Yes | — | — | Affiliated party name or `'Independent'`. |
| `photo_url` | `TEXT` | Yes | — | — | Candidate official portrait photo. |
| `reason_for_joining`| `TEXT`| Yes | — | — | Statement of intent or motivation. |
| `status` | `TEXT` | No | **CHECK** | `'draft'` | Status: `'draft'`, `'submitted'`, `'approved'`, `'rejected'`. |
| `submitted_date` | `TIMESTAMPTZ`| Yes | — | — | Date/time application was formally submitted. |
| `reviewed_by` | `TEXT` | Yes | — | — | Name of faculty/admin reviewer. |
| `reviewed_date` | `TIMESTAMPTZ`| Yes | — | — | Date/time administrative decision was made. |
| `reviewer_note` | `TEXT` | Yes | — | — | Review remarks or justification for rejection. |
| `is_draft` | `BOOLEAN` | No | — | `true` | Indicates if application is still an editable draft. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Record creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | No | — | `now()` | Last application update timestamp. |

---

### 10. `candidates`
Stores accredited candidates who have successfully passed academic and disciplinary screening and appear on ballots.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Official candidate ID. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `full_name` | `TEXT` | No | — | — | Candidate display name. |
| `email` | `TEXT` | Yes | — | — | Contact email address. |
| `grade_level` | `TEXT` | No | — | — | Candidate's grade level. |
| `position` | `TEXT` | No | — | — | Contested position title. |
| `platform` | `TEXT` | Yes | — | — | Campaign platform summary displayed on ballot. |
| `photo_url` | `TEXT` | Yes | — | — | Official candidate portrait image URL. |
| `party_affiliation`| `TEXT` | Yes | — | — | Party slate name or `'Independent'`. |
| `status` | `TEXT` | No | **CHECK** | `'pending'` | Candidacy standing: `'pending'`, `'approved'`, `'rejected'`. |
| `application_date`| `TIMESTAMPTZ`| No | — | `now()` | Accreditation timestamp. |
| `vote_count` | `INTEGER` | No | — | `0` | Cumulative vote tally accumulated during election. |

---

### 11. `votes`
Stores voting transactions, recording that a student has exercised their franchise while protecting secrecy.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | No | **PK** | auto-increment | Unique ballot transaction ID. |
| `voter_id` | `TEXT` | No | **UNIQUE, FK** | — | References `students(student_id)` (prevents double voting). |
| `voted_at` | `TIMESTAMPTZ` | No | — | `now()` | Exact timestamp when ballot was submitted. |

---

### 12. `vote_choices`
Stores individual candidate selections for each position contained within a cast ballot.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` | No | **PK** | auto-increment | Selection record ID. |
| `vote_id` | `INTEGER` | No | **FK** | — | References `votes(id)` (ON DELETE CASCADE). |
| `position` | `TEXT` | No | — | — | Position voted for. |
| `candidate_id` | `TEXT` | No | **FK** | — | References `candidates(id)`. |

---

### 13. `teacher_recommendations`
Stores character endorsement letters submitted by faculty members evaluating student candidates.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique recommendation record ID. |
| `teacher_name` | `TEXT` | No | — | — | Name of endorsing faculty member. |
| `teacher_email` | `TEXT` | No | **FK** | — | References `sub_admins(email)`. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `student_name` | `TEXT` | No | — | — | Name of endorsed student applicant. |
| `remarks` | `TEXT` | No | — | — | Detailed qualitative moral and leadership evaluation. |
| `date_submitted`| `TIMESTAMPTZ` | No | — | `now()` | Submission timestamp. |
| `status` | `TEXT` | No | **CHECK** | `'submitted'` | Status: `'submitted'` or `'counted'`. |

---

### 14. `teacher_student_connections`
Maintains advisory and subject-teacher class rosters.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique connection ID. |
| `teacher_email` | `TEXT` | No | **FK** | — | References `sub_admins(email)`. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `connection_type`| `TEXT` | No | **CHECK** | `'current'` | Classification: `'current'` or `'previous'`. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Association creation timestamp. |

---

### 15. `notifications`
Stores targeted internal announcements and automated system event alerts.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique notification record ID. |
| `recipient_type`| `TEXT` | No | **CHECK** | — | Recipient category: `'teacher'`, `'student'`, `'admin'`. |
| `recipient_id` | `TEXT` | No | — | — | Target identifier (`student_id`, `email`, or `'all'`). |
| `title` | `TEXT` | No | — | — | Headline subject of the notification. |
| `message` | `TEXT` | No | — | — | Full textual content of the message. |
| `is_read` | `BOOLEAN` | No | — | `false` | Read status flag. |
| `notification_type`| `TEXT` | Yes | — | — | Notification category (e.g. `candidacy_status`, `password_reset`). |
| `related_id` | `TEXT` | Yes | — | — | Associated entity ID (e.g. application ID). |
| `related_student_id`| `TEXT` | Yes | **FK** | — | References `students(student_id)`. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Dispatch timestamp. |

---

### 16. `incident_records`
Stores disciplinary and behavioral infractions recorded by the Student Affairs Office.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique incident log ID. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `student_name` | `TEXT` | No | — | — | Name of involved student. |
| `reason` | `TEXT` | No | — | — | Detailed explanation of infraction or conduct issue. |
| `record_type` | `TEXT` | No | **CHECK** | `'incident'` | Record category: `'incident'` or `'behavior'`. |
| `created_by` | `TEXT` | No | — | — | Officer or faculty logging the incident. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Log creation timestamp. |

---

### 17. `election_archives`
Permanent repository preserving historical election records, turnout statistics, and tallies across school years.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `TEXT` | No | **PK** | — | Unique archive identifier. |
| `title` | `TEXT` | No | — | — | Concluded election title. |
| `date` | `TEXT` | No | — | — | Date election was held/archived. |
| `academic_year` | `TEXT` | Yes | — | `'2024-2025'` | Academic year of the election cycle (e.g. `2026-2027`). |
| `total_votes` | `INTEGER` | Yes | — | `0` | Total voter turnout count. |
| `valid_votes` | `INTEGER` | Yes | — | `0` | Count of successfully cast valid ballots. |
| `invalid_votes`| `INTEGER` | Yes | — | `0` | Count of spoiled or invalid ballots. |
| `turnout_rate` | `TEXT` | Yes | — | `'0.0%'` | Percentage voter turnout (e.g. `87.5%`). |
| `results` | `JSONB` | Yes | — | `'[]'` | Structured JSON snapshot containing all candidate tallies and winners. |
| `election_config_id`| `INTEGER`| Yes | **FK** | — | References `election_config(id)`. |
| `created_at` | `TIMESTAMPTZ` | Yes | — | `now()` | Archive generation timestamp. |

---

### 18. `activity_logs`
Immutable system audit trail tracking critical administrative operations.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `BIGINT` | No | **PK** | `ALWAYS AS IDENTITY`| Auto-incrementing log sequence number. |
| `actor` | `TEXT` | No | — | — | Name or identifier of person performing the action. |
| `actor_role` | `TEXT` | No | — | — | Role of actor (`admin`, `registrar`, `teacher`, etc.). |
| `action` | `TEXT` | No | — | — | Action verb code (e.g. `LOGIN`, `DELETE_STUDENT`, `APPROVE_CANDIDATE`). |
| `description` | `TEXT` | No | — | — | Comprehensive explanation of the operation. |
| `admin_email` | `TEXT` | Yes | **FK** | — | References `admin_accounts(email)`. |
| `created_at` | `TIMESTAMPTZ` | No | — | `now()` | Event occurrence timestamp. |

---

### 19. `student_info_requests`
Tracks requests initiated by students to update demographic, personal, or academic information handled by the Registrar.

| Column Name | Data Type | Nullable | Key / Constraint | Default | Description |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | No | **PK** | `gen_random_uuid()` | Unique ticket ID for the information request. |
| `student_id` | `TEXT` | No | **FK** | — | References `students(student_id)`. |
| `student_name` | `TEXT` | No | — | — | Name of requesting student. |
| `grade_level` | `TEXT` | Yes | — | — | Current grade level. |
| `section` | `TEXT` | Yes | — | — | Current section. |
| `status` | `TEXT` | Yes | — | `'pending'` | Ticket status: `'pending'` or `'fulfilled'`. |
| `gwa` | `NUMERIC` | Yes | — | — | Requested or updated GWA value. |
| `behavior_grade`| `TEXT` | Yes | — | — | Conduct evaluation grade. |
| `religion` | `TEXT` | Yes | — | — | Religious affiliation update. |
| `is_baptized` | `BOOLEAN` | Yes | — | — | Baptism status update. |
| `is_transferee` | `BOOLEAN` | Yes | — | — | Transferee status indicator. |
| `notes` | `TEXT` | Yes | — | — | Additional explanation or reason for request. |
| `created_at` | `TIMESTAMPTZ` | Yes | — | `now()` | Ticket submission timestamp. |
| `fulfilled_at` | `TIMESTAMPTZ` | Yes | — | — | Timestamp when Registrar processed the request. |
