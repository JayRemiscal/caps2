-- ============================================================
-- CeSA Student Council Election System — Exact Supabase Schema
-- Exported directly from Supabase PostgreSQL Database
-- Total Tables: 19
-- ============================================================

CREATE TABLE public.admin_accounts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password text NOT NULL,
  full_name text NOT NULL DEFAULT 'CeSA Admin'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT admin_accounts_pkey PRIMARY KEY (id)
);

CREATE TABLE public.sub_admins (
  id text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  password text NOT NULL,
  role text NOT NULL CHECK (role = ANY (ARRAY['principal'::text, 'teacher'::text, 'registrar'::text, 'studentaffair'::text])),
  teacher_type text CHECK (teacher_type = ANY (ARRAY['adviser'::text, 'subject'::text])),
  grade_level text,
  section text,
  subject_field text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  CONSTRAINT sub_admins_pkey PRIMARY KEY (id),
  CONSTRAINT fk_sub_admins_created_by_admin FOREIGN KEY (created_by) REFERENCES public.admin_accounts(email)
);

CREATE TABLE public.students (
  id text NOT NULL,
  student_id text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text UNIQUE,
  grade_level text NOT NULL,
  section text NOT NULL,
  current_section text,
  previous_section text,
  gwa numeric,
  religion text,
  status text NOT NULL DEFAULT 'active'::text CHECK (status = ANY (ARRAY['active'::text, 'inactive'::text])),
  is_transferee boolean NOT NULL DEFAULT false,
  has_voted boolean NOT NULL DEFAULT false,
  is_candidate boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  age integer,
  gender text,
  lrn text,
  contact_number text,
  home_address text,
  is_baptized boolean,
  password text,
  behavior_grade text,
  profile_photo text,
  transfer_date date,
  CONSTRAINT students_pkey PRIMARY KEY (id)
);

CREATE TABLE public.election_config (
  id integer NOT NULL DEFAULT nextval('election_config_id_seq'::regclass),
  election_name text NOT NULL,
  description text,
  pre_election_start timestamp with time zone NOT NULL,
  pre_election_end timestamp with time zone NOT NULL,
  voting_start timestamp with time zone NOT NULL,
  voting_end timestamp with time zone NOT NULL,
  post_election_start timestamp with time zone NOT NULL,
  post_election_end timestamp with time zone,
  ballot_published boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  results_published boolean NOT NULL DEFAULT false,
  created_by_admin text,
  CONSTRAINT election_config_pkey PRIMARY KEY (id),
  CONSTRAINT fk_election_config_admin FOREIGN KEY (created_by_admin) REFERENCES public.admin_accounts(email)
);

CREATE TABLE public.positions (
  id text NOT NULL,
  title text NOT NULL UNIQUE,
  display_order smallint NOT NULL DEFAULT 0,
  max_winners smallint NOT NULL DEFAULT 1,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  election_config_id integer,
  CONSTRAINT positions_pkey PRIMARY KEY (id),
  CONSTRAINT fk_positions_election_config FOREIGN KEY (election_config_id) REFERENCES public.election_config(id)
);

CREATE TABLE public.parties (
  id text NOT NULL,
  party_name text NOT NULL UNIQUE,
  creator_student_id text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  reviewed_by text,
  reviewed_at timestamp with time zone,
  reviewer_note text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT parties_pkey PRIMARY KEY (id),
  CONSTRAINT fk_parties_creator_student FOREIGN KEY (creator_student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.party_members (
  id integer NOT NULL DEFAULT nextval('party_members_id_seq'::regclass),
  party_id text NOT NULL,
  student_id text NOT NULL,
  joined_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT party_members_pkey PRIMARY KEY (id),
  CONSTRAINT party_members_party_id_fkey FOREIGN KEY (party_id) REFERENCES public.parties(id),
  CONSTRAINT fk_party_members_party FOREIGN KEY (party_id) REFERENCES public.parties(id),
  CONSTRAINT fk_party_members_student FOREIGN KEY (student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.candidacy_applications (
  id text NOT NULL,
  student_id text NOT NULL,
  full_name text NOT NULL,
  email text,
  grade_level text NOT NULL,
  position_applying text NOT NULL,
  platform_statement text,
  party_affiliation text,
  photo_url text,
  reason_for_joining text,
  status text NOT NULL DEFAULT 'draft'::text CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'rejected'::text])),
  submitted_date timestamp with time zone,
  reviewed_by text,
  reviewed_date timestamp with time zone,
  reviewer_note text,
  is_draft boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT candidacy_applications_pkey PRIMARY KEY (id),
  CONSTRAINT fk_candidacy_app_student FOREIGN KEY (student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.candidates (
  id text NOT NULL,
  student_id text NOT NULL,
  full_name text NOT NULL,
  email text,
  grade_level text NOT NULL,
  position text NOT NULL,
  platform text,
  photo_url text,
  party_affiliation text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  application_date timestamp with time zone NOT NULL DEFAULT now(),
  vote_count integer NOT NULL DEFAULT 0,
  CONSTRAINT candidates_pkey PRIMARY KEY (id),
  CONSTRAINT fk_candidates_student FOREIGN KEY (student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.votes (
  id integer NOT NULL DEFAULT nextval('votes_id_seq'::regclass),
  voter_id text NOT NULL UNIQUE,
  voted_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT votes_pkey PRIMARY KEY (id),
  CONSTRAINT fk_votes_voter FOREIGN KEY (voter_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.vote_choices (
  id integer NOT NULL DEFAULT nextval('vote_choices_id_seq'::regclass),
  vote_id integer NOT NULL,
  position text NOT NULL,
  candidate_id text NOT NULL,
  CONSTRAINT vote_choices_pkey PRIMARY KEY (id),
  CONSTRAINT vote_choices_vote_id_fkey FOREIGN KEY (vote_id) REFERENCES public.votes(id),
  CONSTRAINT fk_vote_choices_vote FOREIGN KEY (vote_id) REFERENCES public.votes(id),
  CONSTRAINT fk_vote_choices_candidate FOREIGN KEY (candidate_id) REFERENCES public.candidates(id)
);

CREATE TABLE public.teacher_recommendations (
  id text NOT NULL,
  teacher_name text NOT NULL,
  teacher_email text NOT NULL,
  student_id text NOT NULL,
  student_name text NOT NULL,
  remarks text NOT NULL,
  date_submitted timestamp with time zone NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'submitted'::text CHECK (status = ANY (ARRAY['submitted'::text, 'counted'::text])),
  CONSTRAINT teacher_recommendations_pkey PRIMARY KEY (id),
  CONSTRAINT fk_teacher_rec_student FOREIGN KEY (student_id) REFERENCES public.students(student_id),
  CONSTRAINT fk_teacher_rec_subadmin FOREIGN KEY (teacher_email) REFERENCES public.sub_admins(email)
);

CREATE TABLE public.teacher_student_connections (
  id text NOT NULL,
  teacher_email text NOT NULL,
  student_id text NOT NULL,
  connection_type text NOT NULL DEFAULT 'current'::text CHECK (connection_type = ANY (ARRAY['previous'::text, 'current'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT teacher_student_connections_pkey PRIMARY KEY (id),
  CONSTRAINT fk_teacher_conn_student FOREIGN KEY (student_id) REFERENCES public.students(student_id),
  CONSTRAINT fk_teacher_conn_subadmin FOREIGN KEY (teacher_email) REFERENCES public.sub_admins(email)
);

CREATE TABLE public.notifications (
  id text NOT NULL,
  recipient_type text NOT NULL CHECK (recipient_type = ANY (ARRAY['teacher'::text, 'student'::text, 'admin'::text])),
  recipient_id text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  notification_type text,
  related_id text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  related_student_id text,
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT fk_notifications_student FOREIGN KEY (related_student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.incident_records (
  id text NOT NULL,
  student_id text NOT NULL,
  student_name text NOT NULL,
  reason text NOT NULL,
  record_type text NOT NULL DEFAULT 'incident'::text CHECK (record_type = ANY (ARRAY['incident'::text, 'behavior'::text])),
  created_by text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT incident_records_pkey PRIMARY KEY (id),
  CONSTRAINT fk_incident_records_student FOREIGN KEY (student_id) REFERENCES public.students(student_id)
);

CREATE TABLE public.party_applications (
  id text NOT NULL,
  party_name text NOT NULL,
  student_id text NOT NULL,
  student_name text,
  student_email text,
  grade_level text,
  position text,
  candidacy_application_id text,
  status text NOT NULL DEFAULT 'pending'::text,
  reviewed_date timestamp with time zone,
  reviewer_note text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT party_applications_pkey PRIMARY KEY (id),
  CONSTRAINT fk_party_app_candidacy FOREIGN KEY (candidacy_application_id) REFERENCES public.candidacy_applications(id)
);

CREATE TABLE public.election_archives (
  id text NOT NULL,
  title text NOT NULL,
  date text NOT NULL,
  academic_year text DEFAULT '2024-2025'::text,
  total_votes integer DEFAULT 0,
  valid_votes integer DEFAULT 0,
  invalid_votes integer DEFAULT 0,
  turnout_rate text DEFAULT '0.0%'::text,
  results jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  election_config_id integer,
  CONSTRAINT election_archives_pkey PRIMARY KEY (id),
  CONSTRAINT fk_archives_election_config FOREIGN KEY (election_config_id) REFERENCES public.election_config(id)
);

CREATE TABLE public.activity_logs (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  actor text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  description text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  admin_email text,
  CONSTRAINT activity_logs_pkey PRIMARY KEY (id),
  CONSTRAINT fk_activity_logs_admin FOREIGN KEY (admin_email) REFERENCES public.admin_accounts(email)
);

CREATE TABLE public.student_info_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  student_name text NOT NULL,
  grade_level text,
  section text,
  status text DEFAULT 'pending'::text,
  gwa numeric,
  behavior_grade text,
  religion text,
  is_baptized boolean,
  is_transferee boolean,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  fulfilled_at timestamp with time zone,
  CONSTRAINT student_info_requests_pkey PRIMARY KEY (id),
  CONSTRAINT fk_info_requests_student FOREIGN KEY (student_id) REFERENCES public.students(student_id)
);
