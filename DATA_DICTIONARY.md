### 5.1.9 Data Dictionary of the Designed Database

The following data dictionary describes the structure, data types, constraints, and operational purposes of all tables designed and implemented in the database for the CeSA Student Council Election System.

| table_name | column_name | data_type | key type | description |
| :--- | :--- | :--- | :---: | :--- |
| **admin_accounts** | id | UUID | PK | Unique identifier for each administrator account |
| admin_accounts | email | TEXT | UK | Official login email address of the administrator |
| admin_accounts | password | TEXT | — | Encrypted/hashed password for administrative authentication |
| admin_accounts | full_name | TEXT | — | Display name of the administrator (default: 'CeSA Admin') |
| admin_accounts | created_at | TIMESTAMPTZ | — | Timestamp when the admin account was created |
| **sub_admins** | id | TEXT | PK | Unique identifier for each sub-administrator account |
| sub_admins | full_name | TEXT | — | Full legal name of the faculty or staff member |
| sub_admins | email | TEXT | UK | Institutional email address used for system login |
| sub_admins | password | TEXT | — | Encrypted/hashed password for sub-admin login |
| sub_admins | role | TEXT | — | Institutional role ('principal', 'teacher', 'registrar', 'studentaffair') |
| sub_admins | teacher_type | TEXT | — | Faculty designation ('adviser' or 'subject') |
| sub_admins | grade_level | TEXT | — | Assigned advisory grade level (e.g. 'Grade 10') |
| sub_admins | section | TEXT | — | Assigned advisory class section name |
| sub_admins | subject_field | TEXT | — | Department or subject taught by the faculty member |
| sub_admins | created_at | TIMESTAMPTZ | — | Timestamp when the sub-admin account was created |
| sub_admins | created_by | TEXT | FK | Email of the administrator who created the account |
| **students** | id | TEXT | PK | Internal unique identifier for the student record |
| students | student_id | TEXT | UK | Official institutional student ID number (e.g. 2026001) |
| students | full_name | TEXT | — | Full name of student (LastName, FirstName MiddleName) |
| students | email | TEXT | UK | Student email address for notifications and voter OTP |
| students | grade_level | TEXT | — | Current enrolled grade level ('Grade 7' to 'Grade 12') |
| students | section | TEXT | — | Enrolled class section name |
| students | current_section | TEXT | — | Section assignment for the active school year |
| students | previous_section | TEXT | — | Section assignment from the preceding school year |
| students | gwa | NUMERIC | — | General Weighted Average for candidacy academic screening |
| students | religion | TEXT | — | Affiliated religious denomination of the student |
| students | status | TEXT | — | Current enrollment standing ('active' or 'inactive') |
| students | is_transferee | BOOLEAN | — | Indicates whether the student transferred from another institution |
| students | has_voted | BOOLEAN | — | Status flag indicating whether the student has cast their ballot |
| students | is_candidate | BOOLEAN | — | Status flag indicating if student is an accredited candidate |
| students | created_at | TIMESTAMPTZ | — | Timestamp when student was registered in the database |
| students | updated_at | TIMESTAMPTZ | — | Timestamp when student record was last modified |
| students | age | INTEGER | — | Age of the student in years |
| students | gender | TEXT | — | Biological sex or gender identity of the student |
| students | lrn | TEXT | — | 12-digit DepEd Learner Reference Number |
| students | contact_number | TEXT | — | Contact telephone or mobile phone number |
| students | home_address | TEXT | — | Permanent residential street address |
| students | is_baptized | BOOLEAN | — | Baptism status of the student |
| students | password | TEXT | — | Encrypted student login password (defaults to Student ID) |
| students | behavior_grade | TEXT | — | Conduct evaluation grade ('A', 'B', 'C', or 'D') |
| students | profile_photo | TEXT | — | Base64 image string or cloud URL of the student photo |
| students | transfer_date | DATE | — | Date when transferee was officially enrolled in the academy |
| **election_config** | id | INTEGER | PK | Unique identifier for the election configuration record |
| election_config | election_name | TEXT | — | Official title of election event (e.g. Student Council Election 2026-2027) |
| election_config | description | TEXT | — | Detailed guidelines, policies, and overview of the election |
| election_config | pre_election_start | TIMESTAMPTZ | — | Opening date and time for candidate application filing |
| election_config | pre_election_end | TIMESTAMPTZ | — | Closing deadline date and time for candidate application filing |
| election_config | voting_start | TIMESTAMPTZ | — | Opening date and time for official voter polling |
| election_config | voting_end | TIMESTAMPTZ | — | Closing deadline date and time for official voter polling |
| election_config | post_election_start | TIMESTAMPTZ | — | Start date of post-election tally verification and results phase |
| election_config | post_election_end | TIMESTAMPTZ | — | Official end date of the election cycle |
| election_config | ballot_published | BOOLEAN | — | Indicates whether electronic ballots are unlocked for voting |
| election_config | created_at | TIMESTAMPTZ | — | Timestamp when the election configuration was established |
| election_config | updated_at | TIMESTAMPTZ | — | Timestamp when the election settings were last updated |
| election_config | results_published | BOOLEAN | — | Indicates whether election results and winners are made public |
| election_config | created_by_admin | TEXT | FK | Email of the administrator who scheduled the election |
| **positions** | id | TEXT | PK | Unique identifier for each student council position |
| positions | title | TEXT | UK | Official title of council position (e.g. President, Senator) |
| positions | display_order | SMALLINT | — | Order index for sorting positions on the voting ballot |
| positions | max_winners | SMALLINT | — | Maximum number of candidates elected for this position |
| positions | created_at | TIMESTAMPTZ | — | Timestamp when the position was created |
| positions | election_config_id | INTEGER | FK | Reference to parent election configuration |
| **parties** | id | TEXT | PK | Unique identifier for each political party slate |
| parties | party_name | TEXT | UK | Official name of the student political party slate |
| parties | creator_student_id | TEXT | FK | Student ID of the presidential candidate who founded the party |
| parties | description | TEXT | — | Party platform, advocacy statements, and campaign vision |
| parties | status | TEXT | — | Party approval standing ('pending', 'approved', 'rejected') |
| parties | reviewed_by | TEXT | — | Identifier of the administrator or faculty reviewing the party |
| parties | reviewed_at | TIMESTAMPTZ | — | Timestamp when party application was evaluated |
| parties | reviewer_note | TEXT | — | Administrative comments, feedback, or justification |
| parties | created_at | TIMESTAMPTZ | — | Timestamp when the party was registered |
| parties | updated_at | TIMESTAMPTZ | — | Timestamp when party details were last modified |
| **party_members** | id | INTEGER | PK | Unique identifier for each party membership record |
| party_members | party_id | TEXT | FK | Reference to political party the student joined |
| party_members | student_id | TEXT | FK | Student ID of the student belonging to the party |
| party_members | joined_at | TIMESTAMPTZ | — | Timestamp when student was enrolled in the party slate |
| **party_applications** | id | TEXT | PK | Unique identifier for the party membership application |
| party_applications | party_name | TEXT | — | Name of target party the student requested to join |
| party_applications | student_id | TEXT | — | Student ID of applicant seeking party endorsement |
| party_applications | student_name | TEXT | — | Full name of applicant seeking party endorsement |
| party_applications | student_email | TEXT | — | Email address of the applicant |
| party_applications | grade_level | TEXT | — | Grade level of the applicant |
| party_applications | position | TEXT | — | Council position sought under the party slate |
| party_applications | candidacy_application_id | TEXT | FK | Reference to candidate's formal candidacy application |
| party_applications | status | TEXT | — | Review status of request ('pending', 'approved', 'rejected') |
| party_applications | reviewed_date | TIMESTAMPTZ | — | Timestamp when party head reviewed the join request |
| party_applications | reviewer_note | TEXT | — | Comments or feedback from the party leadership |
| party_applications | created_at | TIMESTAMPTZ | — | Timestamp when join request was submitted |
| **candidacy_applications** | id | TEXT | PK | Unique identifier for each candidacy application filing |
| candidacy_applications | student_id | TEXT | FK | Student ID of candidate filing the application |
| candidacy_applications | full_name | TEXT | — | Full name of the candidate applicant |
| candidacy_applications | email | TEXT | — | Contact email address of the applicant |
| candidacy_applications | grade_level | TEXT | — | Enrolled grade level of the candidate |
| candidacy_applications | position_applying | TEXT | — | Council position applying for (references positions title) |
| candidacy_applications | platform_statement | TEXT | — | Campaign advocacy, plans, and platform statement |
| candidacy_applications | party_affiliation | TEXT | — | Affiliated party slate name or 'Independent' |
| candidacy_applications | photo_url | TEXT | — | Official campaign portrait photo URL |
| candidacy_applications | reason_for_joining | TEXT | — | Personal motivation and leadership statement |
| candidacy_applications | status | TEXT | — | Screening status ('draft', 'submitted', 'approved', 'rejected') |
| candidacy_applications | submitted_date | TIMESTAMPTZ | — | Date and time when the application was formally submitted |
| candidacy_applications | reviewed_by | TEXT | — | Name of the screening officer or committee member |
| candidacy_applications | reviewed_date | TIMESTAMPTZ | — | Timestamp when application screening was completed |
| candidacy_applications | reviewer_note | TEXT | — | Official evaluation remarks or rejection justification |
| candidacy_applications | is_draft | BOOLEAN | — | Flag indicating if application is still an editable draft |
| candidacy_applications | created_at | TIMESTAMPTZ | — | Timestamp when candidacy application draft was created |
| candidacy_applications | updated_at | TIMESTAMPTZ | — | Timestamp of last modification to application |
| **candidates** | id | TEXT | PK | Unique identifier for each accredited candidate |
| candidates | student_id | TEXT | FK | Student ID of accredited candidate appearing on the ballot |
| candidates | full_name | TEXT | — | Official display name of candidate on the ballot |
| candidates | email | TEXT | — | Email address of candidate |
| candidates | grade_level | TEXT | — | Grade level of candidate |
| candidates | position | TEXT | — | Council position contested by candidate |
| candidates | platform | TEXT | — | Platform summary visible to voters during balloting |
| candidates | photo_url | TEXT | — | Official portrait image URL displayed on voting ballot |
| candidates | party_affiliation | TEXT | — | Affiliated party slate or 'Independent' |
| candidates | status | TEXT | — | Candidacy electoral status ('pending', 'approved', 'rejected') |
| candidates | application_date | TIMESTAMPTZ | — | Timestamp when candidacy was formally accredited |
| candidates | vote_count | INTEGER | — | Cumulative number of votes garnered in the election |
| **votes** | id | INTEGER | PK | Unique transaction identifier for each submitted ballot |
| votes | voter_id | TEXT | UK, FK | Student ID of voter (enforces one vote per student) |
| votes | voted_at | TIMESTAMPTZ | — | Exact timestamp when ballot was submitted into the ballot box |
| **vote_choices** | id | INTEGER | PK | Unique identifier for each per-position candidate selection |
| vote_choices | vote_id | INTEGER | FK | Reference to parent ballot in votes table (ON DELETE CASCADE) |
| vote_choices | position | TEXT | — | Position title for which this specific vote was cast |
| vote_choices | candidate_id | TEXT | FK | Reference to chosen candidate in candidates table |
| **teacher_recommendations** | id | TEXT | PK | Unique identifier for each teacher endorsement record |
| teacher_recommendations | teacher_name | TEXT | — | Full name of endorsing faculty member |
| teacher_recommendations | teacher_email | TEXT | FK | Institutional email of endorsing faculty member |
| teacher_recommendations | student_id | TEXT | FK | Student ID of candidate being recommended |
| teacher_recommendations | student_name | TEXT | — | Full name of candidate being recommended |
| teacher_recommendations | remarks | TEXT | — | Detailed qualitative moral and leadership assessment |
| teacher_recommendations | date_submitted | TIMESTAMPTZ | — | Timestamp when recommendation was submitted |
| teacher_recommendations | status | TEXT | — | Endorsement status ('submitted' or 'counted') |
| **teacher_student_connections** | id | TEXT | PK | Unique identifier for each faculty-student connection |
| teacher_student_connections | teacher_email | TEXT | FK | Institutional email of the advisory or subject teacher |
| teacher_student_connections | student_id | TEXT | FK | Student ID of assigned student |
| teacher_student_connections | connection_type | TEXT | — | Connection classification ('current' or 'previous') |
| teacher_student_connections | created_at | TIMESTAMPTZ | — | Timestamp when connection was mapped |
| **notifications** | id | TEXT | PK | Unique identifier for each notification alert |
| notifications | recipient_type | TEXT | — | User category recipient ('teacher', 'student', 'admin') |
| notifications | recipient_id | TEXT | — | Target user identifier (student_id, email, or 'all') |
| notifications | title | TEXT | — | Short headline subject of notification |
| notifications | message | TEXT | — | Full body message of notification |
| notifications | is_read | BOOLEAN | — | Flag indicating whether recipient has opened notification |
| notifications | notification_type | TEXT | — | Alert category (e.g. candidacy_status, password_reset) |
| notifications | related_id | TEXT | — | Reference to related ticket or application ID |
| notifications | created_at | TIMESTAMPTZ | — | Timestamp when notification was dispatched |
| notifications | related_student_id | TEXT | FK | Student ID associated with notification event |
| **incident_records** | id | TEXT | PK | Unique identifier for each disciplinary record entry |
| incident_records | student_id | TEXT | FK | Student ID of student involved in infraction |
| incident_records | student_name | TEXT | — | Full name of student involved |
| incident_records | reason | TEXT | — | Detailed description of conduct or behavioral infraction |
| incident_records | record_type | TEXT | — | Infraction category ('incident' or 'behavior') |
| incident_records | created_by | TEXT | — | Staff or faculty member who logged the record |
| incident_records | created_at | TIMESTAMPTZ | — | Timestamp when incident was officially recorded |
| **election_archives** | id | TEXT | PK | Unique identifier for each finalized election archive |
| election_archives | title | TEXT | — | Official title of concluded election |
| election_archives | date | TEXT | — | Date election was conducted and concluded |
| election_archives | academic_year | TEXT | — | Academic year of concluded election (e.g. 2026-2027) |
| election_archives | total_votes | INTEGER | — | Total voter turnout count |
| election_archives | valid_votes | INTEGER | — | Count of successfully cast valid ballots |
| election_archives | invalid_votes | INTEGER | — | Count of spoiled or disqualified ballots |
| election_archives | turnout_rate | TEXT | — | Overall voter turnout percentage (e.g. 89.2%) |
| election_archives | results | JSONB | — | JSON snapshot containing all winners, rankings, and vote counts |
| election_archives | created_at | TIMESTAMPTZ | — | Timestamp when election archive was generated |
| election_archives | election_config_id | INTEGER | FK | Reference to parent election configuration |
| **activity_logs** | id | BIGINT | PK | Identity sequence primary key for audit trail entries |
| activity_logs | actor | TEXT | — | Name or identifier of person executing the action |
| activity_logs | actor_role | TEXT | — | Role of actor ('admin', 'registrar', 'teacher', etc.) |
| activity_logs | action | TEXT | — | Action verb code (e.g. LOGIN, APPROVE_CANDIDATE) |
| activity_logs | description | TEXT | — | Comprehensive explanation of operation performed |
| activity_logs | created_at | TIMESTAMPTZ | — | Timestamp when audit log entry occurred |
| activity_logs | admin_email | TEXT | FK | Email of administrator associated with action |
| **student_info_requests** | id | UUID | PK | Unique identifier for student record update request |
| student_info_requests | student_id | TEXT | FK | Student ID of student requesting record correction |
| student_info_requests | student_name | TEXT | — | Full name of requesting student |
| student_info_requests | grade_level | TEXT | — | Enrolled grade level of student |
| student_info_requests | section | TEXT | — | Enrolled class section of student |
| student_info_requests | status | TEXT | — | Ticket fulfillment status ('pending' or 'fulfilled') |
| student_info_requests | gwa | NUMERIC | — | Requested GWA grade correction |
| student_info_requests | behavior_grade | TEXT | — | Requested conduct evaluation grade correction |
| student_info_requests | religion | TEXT | — | Requested religion correction |
| student_info_requests | is_baptized | BOOLEAN | — | Requested baptism status correction |
| student_info_requests | is_transferee | BOOLEAN | — | Requested transferee status correction |
| student_info_requests | notes | TEXT | — | Student notes and justification for information request |
| student_info_requests | created_at | TIMESTAMPTZ | — | Timestamp when request ticket was filed |
| student_info_requests | fulfilled_at | TIMESTAMPTZ | — | Timestamp when Registrar processed and closed ticket |
