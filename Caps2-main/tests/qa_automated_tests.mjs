import test from 'node:test';
import assert from 'node:assert/strict';

// ─────────────────────────────────────────────────────────────────────────────
// 1. RBAC MODULE TESTS
// ─────────────────────────────────────────────────────────────────────────────
const ROLE_PERMISSIONS = {
  admin: [
    'view:dashboard', 'view:election-setup', 'view:positions',
    'view:candidates', 'view:students', 'view:sub-admins',
    'view:ballot-setup', 'view:monitoring', 'view:results', 'view:activity-logs',
    'edit:election', 'edit:positions', 'edit:candidates', 'edit:students',
    'approve:candidates', 'manage:sub-admins', 'manage:passwords',
  ],
  principal: [
    'view:dashboard', 'view:election-setup', 'view:positions',
    'view:candidates', 'view:students', 'view:sub-admins',
    'view:monitoring', 'view:results',
    'edit:candidates', 'approve:candidates',
  ],
  teacher: [
    'view:teacher-dashboard', 'view:results',
  ],
  registrar: [                   
    'view:registrar-dashboard', 'view:info-requests', 'view:results',
    'edit:students', 'manage:passwords',
  ],
  studentaffair: [
    'view:studentaffair-dashboard', 'view:results',
  ],
  voter: [
    'vote', 'apply:candidacy', 'view:results',
  ],
};

const MODULE_PERMISSION = {
  'dashboard':               'view:dashboard',
  'election':                'view:election-setup',
  'positions':               'view:positions',
  'candidate-management':    'view:candidates',
  'student-management':      'view:students',
  'sub-admin-management':    'view:sub-admins',
  'password-management':     'manage:passwords',
  'approval':                'view:ballot-setup',
  'monitoring':              'view:monitoring',
  'post-election':           'view:results',
  'activity-logs':           'view:activity-logs',
  'teacher-dashboard':       'view:teacher-dashboard',
  'registrar-dashboard':     'view:registrar-dashboard',
  'info-requests':           'view:info-requests',
  'studentaffair-dashboard': 'view:studentaffair-dashboard',
  'home':                    'vote',
  'pre-election':            'apply:candidacy',
  'voting':                  'vote',
  'profile':                 'vote',
};

const rbacService = {
  can(role, permission) {
    if (!role) return false;
    return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
  },
  canAccessModule(role, module) {
    if (!role) return false;
    const required = MODULE_PERMISSION[module];
    if (!required) return false;
    return this.can(role, required);
  },
  getRoleLabel(role) {
    const labels = {
      admin: 'CeSA Admin',
      principal: 'Principal',
      teacher: 'Teacher',
      registrar: 'Registrar',
      studentaffair: 'Student Affairs',
      voter: 'Student Voter',
    };
    return labels[role] ?? 'Unknown Role';
  },
  getDefaultModule(role) {
    const defaults = {
      admin: 'dashboard',
      principal: 'dashboard',
      teacher: 'teacher-dashboard',
      registrar: 'registrar-dashboard',
      studentaffair: 'studentaffair-dashboard',
      voter: 'home',
    };
    return defaults[role] ?? 'home';
  }
};

test('RBAC: Happy Paths - Standard Role Permissions', () => {
  assert.equal(rbacService.can('admin', 'view:dashboard'), true);
  assert.equal(rbacService.can('admin', 'edit:election'), true);
  assert.equal(rbacService.can('principal', 'approve:candidates'), true);
  assert.equal(rbacService.can('principal', 'edit:election'), false); // Principal cannot edit election
  assert.equal(rbacService.can('teacher', 'view:teacher-dashboard'), true);
  assert.equal(rbacService.can('teacher', 'view:dashboard'), false);
  assert.equal(rbacService.can('registrar', 'view:registrar-dashboard'), true);
  assert.equal(rbacService.can('registrar', 'edit:students'), true);
  assert.equal(rbacService.can('studentaffair', 'view:studentaffair-dashboard'), true);
  assert.equal(rbacService.can('voter', 'vote'), true);
  assert.equal(rbacService.can('voter', 'apply:candidacy'), true);
});

test('RBAC: Module Access & Default Landing Modules', () => {
  assert.equal(rbacService.canAccessModule('admin', 'dashboard'), true);
  assert.equal(rbacService.canAccessModule('admin', 'activity-logs'), true);
  assert.equal(rbacService.canAccessModule('voter', 'voting'), true);
  assert.equal(rbacService.canAccessModule('voter', 'dashboard'), false);
  assert.equal(rbacService.canAccessModule('voter', 'student-management'), false);
  assert.equal(rbacService.canAccessModule('teacher', 'teacher-dashboard'), true);
  assert.equal(rbacService.canAccessModule('teacher', 'registrar-dashboard'), false);
  assert.equal(rbacService.canAccessModule('registrar', 'registrar-dashboard'), true);
  assert.equal(rbacService.canAccessModule('registrar', 'studentaffair-dashboard'), false);

  assert.equal(rbacService.getDefaultModule('admin'), 'dashboard');
  assert.equal(rbacService.getDefaultModule('teacher'), 'teacher-dashboard');
  assert.equal(rbacService.getDefaultModule('registrar'), 'registrar-dashboard');
  assert.equal(rbacService.getDefaultModule('studentaffair'), 'studentaffair-dashboard');
  assert.equal(rbacService.getDefaultModule('voter'), 'home');
});

test('RBAC: Boundary & Negative Cases', () => {
  assert.equal(rbacService.can(null, 'view:dashboard'), false);
  assert.equal(rbacService.can(undefined, 'view:dashboard'), false);
  assert.equal(rbacService.can('', 'view:dashboard'), false);
  assert.equal(rbacService.can('ADMIN', 'view:dashboard'), false); // Case-sensitive check
  assert.equal(rbacService.can('superadmin', 'view:dashboard'), false);
  assert.equal(rbacService.can('hacker\'; DROP TABLE students;--', 'view:dashboard'), false);
  assert.equal(rbacService.canAccessModule(null, 'home'), false);
  assert.equal(rbacService.canAccessModule('admin', 'non-existent-module'), false);
  assert.equal(rbacService.canAccessModule('admin', ''), false);
  assert.equal(rbacService.getRoleLabel('unknown_role'), 'Unknown Role');
  assert.equal(rbacService.getRoleLabel(null), 'Unknown Role');
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. RATE LIMITING ENGINE TESTS
// ─────────────────────────────────────────────────────────────────────────────
class MockLocalStorage {
  constructor() { this.store = {}; }
  getItem(key) { return this.store[key] || null; }
  setItem(key, value) { this.store[key] = String(value); }
  removeItem(key) { delete this.store[key]; }
  clear() { this.store = {}; }
}

function createRateLimiter(storage) {
  const STORAGE_KEY = 'test_rate_limit';
  const CONFIG = { MAX_ATTEMPTS: 10, WINDOW_MS: 15 * 60 * 1000 };

  function loadState() {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return { attempts: [] };
      const parsed = JSON.parse(raw);
      return {
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
        lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : undefined,
      };
    } catch {
      return { attempts: [] };
    }
  }

  function saveState(state) {
    try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  function formatDuration(sec) {
    if (sec <= 0) return '0s';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m > 0 && s > 0) return `${m}m ${s}s`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  }

  return {
    check(now = Date.now()) {
      const state = loadState();
      if (state.lockedUntil && state.lockedUntil > now) {
        const retryAfterSeconds = Math.ceil((state.lockedUntil - now) / 1000);
        return { isBlocked: true, remainingAttempts: 0, retryAfterSeconds, formattedWaitTime: formatDuration(retryAfterSeconds) };
      }
      const recentAttempts = state.attempts.filter(ts => now - ts < CONFIG.WINDOW_MS);
      if (recentAttempts.length !== state.attempts.length || state.lockedUntil) {
        saveState({ attempts: recentAttempts, lockedUntil: undefined });
      }
      if (recentAttempts.length >= CONFIG.MAX_ATTEMPTS) {
        const oldest = Math.min(...recentAttempts);
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + CONFIG.WINDOW_MS - now) / 1000));
        return { isBlocked: true, remainingAttempts: 0, retryAfterSeconds, formattedWaitTime: formatDuration(retryAfterSeconds) };
      }
      return { isBlocked: false, remainingAttempts: CONFIG.MAX_ATTEMPTS - recentAttempts.length };
    },
    recordFailure(now = Date.now()) {
      const state = loadState();
      const recentAttempts = state.attempts.filter(ts => now - ts < CONFIG.WINDOW_MS);
      recentAttempts.push(now);
      let lockedUntil;
      if (recentAttempts.length >= CONFIG.MAX_ATTEMPTS) {
        lockedUntil = now + CONFIG.WINDOW_MS;
      }
      saveState({ attempts: recentAttempts, lockedUntil });
      return this.check(now);
    },
    recordSuccess() {
      storage.removeItem(STORAGE_KEY);
    },
    formatDuration
  };
}

test('RateLimit: Happy Path - 10 Allowed Attempts Before Lockout', () => {
  const storage = new MockLocalStorage();
  const limiter = createRateLimiter(storage);
  const now = 1000000;

  for (let i = 1; i <= 9; i++) {
    const status = limiter.recordFailure(now);
    assert.equal(status.isBlocked, false, `Attempt ${i} should not be blocked`);
    assert.equal(status.remainingAttempts, 10 - i);
  }

  // 10th failure -> locks out
  const lockedStatus = limiter.recordFailure(now);
  assert.equal(lockedStatus.isBlocked, true);
  assert.equal(lockedStatus.remainingAttempts, 0);
  assert.equal(lockedStatus.retryAfterSeconds, 900); // 15 mins = 900s
  assert.equal(lockedStatus.formattedWaitTime, '15m');
});

test('RateLimit: Lockout Window Expiration & Sliding Window', () => {
  const storage = new MockLocalStorage();
  const limiter = createRateLimiter(storage);
  const now = 1000000;

  for (let i = 0; i < 10; i++) limiter.recordFailure(now);
  assert.equal(limiter.check(now).isBlocked, true);

  // After 15 minutes + 1 second, lockout expires
  const afterLockout = now + 15 * 60 * 1000 + 1000;
  const statusAfter = limiter.check(afterLockout);
  assert.equal(statusAfter.isBlocked, false);
  assert.equal(statusAfter.remainingAttempts, 10);
});

test('RateLimit: Corrupted Storage Recovery', () => {
  const storage = new MockLocalStorage();
  const limiter = createRateLimiter(storage);
  storage.setItem('test_rate_limit', 'INVALID_JSON_CORRUPTED{{{');
  const status = limiter.check();
  assert.equal(status.isBlocked, false);
  assert.equal(status.remainingAttempts, 10);
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. CANDIDACY ELIGIBILITY RULES ENGINE
// ─────────────────────────────────────────────────────────────────────────────
function evaluateEligibility(student, positionTitle, incidentStudentIds, recommendations) {
  if (!student) return { eligible: false, reasons: ['Missing student'] };
  const reasons = [];

  // GWA Check: >= 80
  const hasGWA = student.gwa !== undefined && student.gwa !== null && student.gwa !== '';
  const gwaNum = Number(student.gwa);
  if (!hasGWA || isNaN(gwaNum) || gwaNum < 80) {
    reasons.push('GWA must be at least 80.0');
  }

  // Incident Records Check
  if (incidentStudentIds.includes(student.studentId)) {
    reasons.push('Disciplinary record found in Student Affairs');
  }

  // Behavior Grade Check: Must be 'A' or 'B'
  const behaviorGrade = student.behaviorGrade ? String(student.behaviorGrade).toUpperCase() : '';
  if (behaviorGrade !== 'A' && behaviorGrade !== 'B') {
    reasons.push('Behavior grade must be A or B');
  }

  // Minimum Teacher Recommendations: >= 2
  if ((recommendations?.length || 0) < 2) {
    reasons.push('Requires at least 2 teacher recommendations');
  }

  // Transferee Rule: If transferee, must have studied for >= 1 full year
  if (student.isTransferee) {
    if (!student.transferDate) {
      reasons.push('Transferee missing transfer date');
    } else {
      const transferDate = new Date(student.transferDate);
      if (isNaN(transferDate.getTime())) {
        reasons.push('Invalid transfer date');
      } else {
        const oneYearLater = new Date(transferDate);
        oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);
        if (new Date() < oneYearLater) {
          reasons.push('Transferees must have completed at least 1 academic year at MMA');
        }
      }
    }
  }

  // Position Specific Restrictions:
  // President & VP for Religious Affairs: SDA Baptized & Senior High (Grade 11/12)
  const requiresSDA = positionTitle === 'President' || positionTitle === 'Vice President for Religious Affairs';
  const requiresSeniorHigh = requiresSDA || (typeof positionTitle === 'string' && positionTitle.includes('Vice President'));

  if (requiresSDA) {
    const rel = (student.religion || '').toLowerCase();
    const isSDA = rel.includes('adventist') || rel === 'sda';
    const isBaptized = student.isBaptized === true || String(student.isBaptized).toLowerCase() === 'true';
    if (!isSDA || !isBaptized) {
      reasons.push('Must be a baptized Seventh-day Adventist');
    }
  }

  if (requiresSeniorHigh) {
    const isSHS = student.gradeLevel === 'Grade 11' || student.gradeLevel === 'Grade 12';
    if (!isSHS) {
      reasons.push('Requires Senior High School standing (Grade 11 or 12)');
    }
  }

  return { eligible: reasons.length === 0, reasons };
}

test('Eligibility: Fully Qualified Candidate (President)', () => {
  const student = {
    studentId: '2024-001',
    fullName: 'Reyes, Juan',
    gradeLevel: 'Grade 11',
    gwa: 88.5,
    behaviorGrade: 'A',
    religion: 'Seventh-day Adventist',
    isBaptized: true,
    isTransferee: false
  };
  const result = evaluateEligibility(student, 'President', [], [{}, {}]);
  assert.equal(result.eligible, true);
  assert.equal(result.reasons.length, 0);
});

test('Eligibility: Boundary GWA (79.9 vs 80.0)', () => {
  const student = {
    studentId: '2024-002',
    gradeLevel: 'Grade 11',
    gwa: 79.9,
    behaviorGrade: 'A',
    religion: 'Seventh-day Adventist',
    isBaptized: true,
  };
  const resFail = evaluateEligibility(student, 'Representative', [], [{}, {}]);
  assert.equal(resFail.eligible, false);
  assert.match(resFail.reasons[0], /GWA must be at least 80/);

  student.gwa = 80.0;
  const resPass = evaluateEligibility(student, 'Representative', [], [{}, {}]);
  assert.equal(resPass.eligible, true);
});

test('Eligibility: Disciplinary Incidents Block Candidate', () => {
  const student = {
    studentId: '2024-003',
    gradeLevel: 'Grade 11',
    gwa: 85,
    behaviorGrade: 'A',
  };
  const result = evaluateEligibility(student, 'Secretary', ['2024-003'], [{}, {}]);
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.some(r => r.includes('Disciplinary record')));
});

test('Eligibility: Behavior Grade Rules (A, B vs C, D, invalid)', () => {
  const base = { studentId: '2024-004', gradeLevel: 'Grade 11', gwa: 85 };
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: 'A' }, 'Auditor', [], [{}, {}]).eligible, true);
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: 'B' }, 'Auditor', [], [{}, {}]).eligible, true);
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: 'C' }, 'Auditor', [], [{}, {}]).eligible, false);
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: 'D' }, 'Auditor', [], [{}, {}]).eligible, false);
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: '' }, 'Auditor', [], [{}, {}]).eligible, false);
  assert.equal(evaluateEligibility({ ...base, behaviorGrade: null }, 'Auditor', [], [{}, {}]).eligible, false);
});

test('Eligibility: Transferee 1-Year Residency Rule', () => {
  const now = new Date();
  const pastSixMonths = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()).toISOString();
  const pastTwoYears = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate()).toISOString();

  const base = { studentId: '2024-005', gradeLevel: 'Grade 11', gwa: 85, behaviorGrade: 'A', isTransferee: true };

  // 6 months ago -> fail
  const resFail = evaluateEligibility({ ...base, transferDate: pastSixMonths }, 'Secretary', [], [{}, {}]);
  assert.equal(resFail.eligible, false);
  assert.ok(resFail.reasons.some(r => r.includes('1 academic year')));

  // 2 years ago -> pass
  const resPass = evaluateEligibility({ ...base, transferDate: pastTwoYears }, 'Secretary', [], [{}, {}]);
  assert.equal(resPass.eligible, true);

  // Missing transferDate -> fail
  const resMissing = evaluateEligibility({ ...base, transferDate: '' }, 'Secretary', [], [{}, {}]);
  assert.equal(resMissing.eligible, false);
});

test('Eligibility: SDA Baptism Requirement for President & VP Religious Affairs', () => {
  const base = { studentId: '2024-006', gradeLevel: 'Grade 11', gwa: 85, behaviorGrade: 'A' };

  // Catholic student applying for President -> fail
  const resNonSDA = evaluateEligibility({ ...base, religion: 'Roman Catholic', isBaptized: true }, 'President', [], [{}, {}]);
  assert.equal(resNonSDA.eligible, false);

  // SDA student but unbaptized -> fail
  const resUnbaptized = evaluateEligibility({ ...base, religion: 'Seventh-day Adventist', isBaptized: false }, 'President', [], [{}, {}]);
  assert.equal(resUnbaptized.eligible, false);

  // Non-SDA applying for general position (e.g. Secretary) -> pass
  const resSec = evaluateEligibility({ ...base, religion: 'Roman Catholic', isBaptized: true }, 'Secretary', [], [{}, {}]);
  assert.equal(resSec.eligible, true);
});

test('Eligibility: Senior High Standing Requirement for VP and President', () => {
  const base = {
    studentId: '2024-007',
    gwa: 85,
    behaviorGrade: 'A',
    religion: 'SDA',
    isBaptized: true
  };

  // Grade 10 student applying for President -> fail
  const resG10Pres = evaluateEligibility({ ...base, gradeLevel: 'Grade 10' }, 'President', [], [{}, {}]);
  assert.equal(resG10Pres.eligible, false);

  // Grade 10 student applying for VP -> fail
  const resG10VP = evaluateEligibility({ ...base, gradeLevel: 'Grade 10' }, 'Vice President for Internal Affairs', [], [{}, {}]);
  assert.equal(resG10VP.eligible, false);

  // Grade 10 student applying for Grade 10 Representative -> pass
  const resG10Rep = evaluateEligibility({ ...base, gradeLevel: 'Grade 10' }, 'Grade 10 Representative', [], [{}, {}]);
  assert.equal(resG10Rep.eligible, true);
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. STUDENT NAME PARSER & BUILDER
// ─────────────────────────────────────────────────────────────────────────────
function parseName(fullName) {
  if (!fullName) return { lastName: '', firstName: '', middleName: '' };
  if (fullName.includes(', ')) {
    const commaIdx = fullName.indexOf(', ');
    const last = fullName.slice(0, commaIdx).trim();
    const rest = fullName.slice(commaIdx + 2).trim();
    const spaceIdx = rest.lastIndexOf(' ');
    if (spaceIdx === -1) {
      return { lastName: last, firstName: rest, middleName: '' };
    }
    const first = rest.slice(0, spaceIdx).trim();
    const middle = rest.slice(spaceIdx + 1).trim();
    return { lastName: last, firstName: first, middleName: middle };
  }
  return { lastName: '', firstName: fullName.trim(), middleName: '' };
}

function buildFullName(lastName, firstName, middleName) {
  const last = lastName?.trim() || '';
  const first = firstName?.trim() || '';
  const mid = middleName?.trim() || '';
  if (last) return mid ? `${last}, ${first} ${mid}` : `${last}, ${first}`;
  return mid ? `${first} ${mid}` : first;
}

test('Name Parsing & Building: Standard & Complex Names', () => {
  assert.deepEqual(parseName('Dela Cruz, Juan Carlos Santos'), {
    lastName: 'Dela Cruz',
    firstName: 'Juan Carlos',
    middleName: 'Santos'
  });
  assert.deepEqual(parseName('Reyes, Mark'), {
    lastName: 'Reyes',
    firstName: 'Mark',
    middleName: ''
  });
  assert.deepEqual(parseName('Cher'), {
    lastName: '',
    firstName: 'Cher',
    middleName: ''
  });
  assert.deepEqual(parseName(''), {
    lastName: '',
    firstName: '',
    middleName: ''
  });
  assert.deepEqual(parseName(null), {
    lastName: '',
    firstName: '',
    middleName: ''
  });

  assert.equal(buildFullName('Dela Cruz', 'Juan Carlos', 'Santos'), 'Dela Cruz, Juan Carlos Santos');
  assert.equal(buildFullName('Reyes', 'Mark', ''), 'Reyes, Mark');
  assert.equal(buildFullName('', 'Cher', ''), 'Cher');
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. VOTE TALLYING & PERCENTAGE CALCULATION ENGINE
// ─────────────────────────────────────────────────────────────────────────────
function calculateTallyResults(candidates, totalVoters) {
  if (!candidates || candidates.length === 0) return [];
  const totalVotesForPos = candidates.reduce((sum, c) => sum + (c.votes || 0), 0);
  
  const sorted = [...candidates].sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const maxVotes = sorted[0]?.votes || 0;

  return sorted.map((c, idx) => {
    const votes = c.votes || 0;
    const percentage = totalVotesForPos > 0 ? Math.round((votes / totalVotesForPos) * 100) : 0;
    const turnoutPct = totalVoters > 0 ? ((votes / totalVoters) * 100).toFixed(1) : '0.0';
    const isWinner = maxVotes > 0 && votes === maxVotes;
    return {
      ...c,
      votes,
      percentage,
      turnoutPct,
      isWinner,
      isUnopposed: candidates.length === 1
    };
  });
}

test('Vote Tallying: Single Candidate Unopposed', () => {
  const candidates = [{ id: 'c1', name: 'Alice', votes: 45 }];
  const results = calculateTallyResults(candidates, 100);
  assert.equal(results[0].isWinner, true);
  assert.equal(results[0].isUnopposed, true);
  assert.equal(results[0].percentage, 100);
  assert.equal(results[0].turnoutPct, '45.0');
});

test('Vote Tallying: Multi-Candidate Race & Tie Handling', () => {
  const candidates = [
    { id: 'c1', name: 'Alice', votes: 50 },
    { id: 'c2', name: 'Bob', votes: 50 },
    { id: 'c3', name: 'Charlie', votes: 20 },
  ];
  const results = calculateTallyResults(candidates, 150);
  // Both Alice and Bob share top votes
  assert.equal(results[0].votes, 50);
  assert.equal(results[1].votes, 50);
  assert.equal(results[0].isWinner, true);
  assert.equal(results[1].isWinner, true);
  assert.equal(results[2].isWinner, false);
});

test('Vote Tallying: Zero Votes Edge Case (No division by zero)', () => {
  const candidates = [
    { id: 'c1', name: 'Alice', votes: 0 },
    { id: 'c2', name: 'Bob', votes: 0 },
  ];
  const results = calculateTallyResults(candidates, 0);
  assert.equal(results[0].percentage, 0);
  assert.equal(results[0].turnoutPct, '0.0');
  assert.equal(results[0].isWinner, false); // No winner if 0 votes
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. ELECTION TIMELINE & PHASE TRANSITION STATE MACHINE
// ─────────────────────────────────────────────────────────────────────────────
function computeElectionPhase(config, now = new Date()) {
  if (!config || !config.preElectionStart || !config.preElectionEnd) {
    return 'No Active Election';
  }
  const preStart = new Date(config.preElectionStart).getTime();
  const preEnd = new Date(config.preElectionEnd).getTime();
  const voteStart = new Date(config.votingStart).getTime();
  const voteEnd = new Date(config.votingEnd).getTime();
  const postStart = new Date(config.postElectionStart).getTime();
  const current = now.getTime();

  if (current < preStart) return 'Upcoming';
  if (current >= preStart && current <= preEnd) return 'Pre-Election';
  if (current > preEnd && current < voteStart) return 'Ballot Preparation';
  if (current >= voteStart && current <= voteEnd) return 'Voting Active';
  if (current > voteEnd) return 'Post-Election';
  return 'Ended';
}

test('Election Phase: Correct State Transitions', () => {
  const config = {
    preElectionStart: '2026-10-01T08:00:00Z',
    preElectionEnd: '2026-10-05T17:00:00Z',
    votingStart: '2026-10-10T08:00:00Z',
    votingEnd: '2026-10-12T17:00:00Z',
    postElectionStart: '2026-10-13T08:00:00Z',
  };

  assert.equal(computeElectionPhase(config, new Date('2026-09-30T00:00:00Z')), 'Upcoming');
  assert.equal(computeElectionPhase(config, new Date('2026-10-02T12:00:00Z')), 'Pre-Election');
  assert.equal(computeElectionPhase(config, new Date('2026-10-07T12:00:00Z')), 'Ballot Preparation');
  assert.equal(computeElectionPhase(config, new Date('2026-10-11T10:00:00Z')), 'Voting Active');
  assert.equal(computeElectionPhase(config, new Date('2026-10-14T10:00:00Z')), 'Post-Election');
  assert.equal(computeElectionPhase(null), 'No Active Election');
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. HTML ESCAPING & REPORT GENERATOR SAFETY (XSS PREVENTION)
// ─────────────────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

test('XSS Sanitization in Names and Statements', () => {
  const maliciousInput = '<script>alert("XSS")</script>';
  const escaped = escapeHtml(maliciousInput);
  assert.equal(escaped, '&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;');
  assert.doesNotMatch(escaped, /<script>/);
});
