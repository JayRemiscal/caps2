<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import mmaLogo from '../assets/logo.png';
import { getAcademicYear, getCopyrightText } from '../utils/academicYear';

const emit = defineEmits<{
  (e: 'sign-in'): void;
}>();

const currentAcademicYear = ref(getAcademicYear());
const copyrightNotice = computed(() => getCopyrightText(new Date(), currentAcademicYear.value));

const isScrolled = ref(false);
const revealReady = ref(false);
const activeOpt = ref(1);
const currentNavIndex = ref(-1);
const indLeft = ref(0);
const indWidth = ref(1);
const indInstant = ref(false);

const rootRef = ref<HTMLElement | null>(null);
const navRef = ref<HTMLElement | null>(null);
const featuresRef = ref<HTMLElement | null>(null);
const howRef = ref<HTMLElement | null>(null);
const rolesRef = ref<HTMLElement | null>(null);
const aboutRef = ref<HTMLElement | null>(null);

const navItems = [
  { id: 'features', label: 'Features' },
  { id: 'how', label: 'How it works' },
  { id: 'roles', label: 'Who it\u2019s for' },
  { id: 'about', label: 'About us' },
];

let navLocked = false;
let lockTimer: ReturnType<typeof setTimeout> | undefined;
let rafPending = false;
let ballotInterval: ReturnType<typeof setInterval> | undefined;
let io: IntersectionObserver | undefined;
let navResizeObserver: ResizeObserver | undefined;

const getSectionEls = (): (HTMLElement | null)[] => [
  featuresRef.value,
  howRef.value,
  rolesRef.value,
  aboutRef.value,
];

const placeIndicator = (index: number, instant = false) => {
  if (!navRef.value || index < 0) return;
  const links = navRef.value.querySelectorAll<HTMLAnchorElement>('a');
  const link = links[index];
  if (!link) return;
  const navRect = navRef.value.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  indInstant.value = instant;
  indLeft.value = linkRect.left - navRect.left + 14;
  indWidth.value = Math.max(1, linkRect.width - 28);
  if (instant) {
    void navRef.value.offsetWidth;
    requestAnimationFrame(() => {
      indInstant.value = false;
    });
  }
};

const refreshIndicator = () => {
  if (currentNavIndex.value >= 0) {
    placeIndicator(currentNavIndex.value, true);
  }
};

const setActiveNav = (index: number) => {
  if (index === currentNavIndex.value) return;
  const first = currentNavIndex.value < 0;
  currentNavIndex.value = index;
  if (index >= 0) {
    placeIndicator(index, first);
  }
};

const runScrollSpy = () => {
  const y = window.innerHeight * 0.5;
  let idx = -1;
  getSectionEls().forEach((sec, k) => {
    if (sec && sec.getBoundingClientRect().top <= y) idx = k;
  });
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    idx = navItems.length - 1;
  }
  setActiveNav(idx);
};

const handleScroll = () => {
  isScrolled.value = window.scrollY > 8;
  if (navLocked) {
    if (lockTimer) clearTimeout(lockTimer);
    lockTimer = setTimeout(() => {
      navLocked = false;
      runScrollSpy();
    }, 160);
    return;
  }
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      runScrollSpy();
    });
  }
};

const handleResize = () => {
  refreshIndicator();
};

const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const scrollToSection = (index: number, id: string) => {
  const target = document.getElementById(id);
  if (!target) return;
  navLocked = true;
  setActiveNav(index);
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (lockTimer) clearTimeout(lockTimer);
  lockTimer = setTimeout(() => {
    navLocked = false;
    runScrollSpy();
  }, 900);
};

onMounted(() => {
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('resize', handleResize);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion && 'IntersectionObserver' in window && rootRef.value) {
    revealReady.value = true;
    const els = rootRef.value.querySelectorAll<HTMLElement>('.kick, section.s h2, .intro, .card, .band');
    els.forEach((el) => {
      el.setAttribute('data-r', '');
      const parent = el.parentElement;
      if (parent?.classList.contains('grid')) {
        const idx = Array.prototype.indexOf.call(parent.children, el);
        el.style.setProperty('--d', `${idx * 90}ms`);
      }
    });

    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.classList.add('in');
            io?.unobserve(target);
            setTimeout(() => {
              target.removeAttribute('data-r');
              target.classList.remove('in');
              target.style.removeProperty('--d');
            }, 1100);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
    );
    els.forEach((el) => io?.observe(el));

    ballotInterval = setInterval(() => {
      activeOpt.value = (activeOpt.value + 1) % 3;
    }, 2400);
  }

  nextTick(() => {
    runScrollSpy();
  });

  if (typeof ResizeObserver !== 'undefined' && navRef.value) {
    navResizeObserver = new ResizeObserver(() => {
      refreshIndicator();
    });
    navResizeObserver.observe(navRef.value);
    navRef.value.querySelectorAll('a').forEach((link) => {
      navResizeObserver?.observe(link);
    });
  }

  if (document.fonts) {
    document.fonts.ready.then(refreshIndicator);
    document.fonts.addEventListener?.('loadingdone', refreshIndicator);
  }
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  window.removeEventListener('resize', handleResize);
  document.fonts?.removeEventListener?.('loadingdone', refreshIndicator);
  if (lockTimer) clearTimeout(lockTimer);
  if (ballotInterval) clearInterval(ballotInterval);
  io?.disconnect();
  navResizeObserver?.disconnect();
});
</script>

<template>
  <div ref="rootRef" :class="['landing-root', { 'reveal-ready': revealReady }]">
    <div class="bg-watermark" aria-hidden="true">
      <img :src="mmaLogo" alt="" />
    </div>
    <header :class="{ scrolled: isScrolled }">
      <div class="wrap bar">
        <a class="brand" href="#top" aria-label="CeSA Election System, home" @click.prevent="scrollToTop">
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>CeSA Election System</b>
            <span>Mindanao Mission Academy</span>
          </div>
        </a>

        <nav ref="navRef" class="links" aria-label="Page sections">
          <a
            v-for="(item, idx) in navItems"
            :key="item.id"
            :href="`#${item.id}`"
            :aria-current="currentNavIndex === idx ? 'location' : undefined"
            @click.prevent="scrollToSection(idx, item.id)"
          >
            {{ item.label }}
          </a>
          <span
            class="ind"
            :class="{ on: currentNavIndex >= 0, nt: indInstant }"
            :style="{ width: `${indWidth}px`, transform: `translateX(${indLeft}px)` }"
            aria-hidden="true"
          ></span>
        </nav>

        <button type="button" class="btn sm" @click="emit('sign-in')">Sign in</button>
      </div>
    </header>

    <main id="top">
      <section class="hero">
        <div class="wrap">
          <div>
            <span class="eyebrow"><i></i>Academic Year {{ currentAcademicYear }}</span>
            <h1>Your school. Your voice. <em>Your vote.</em></h1>
            <p class="lead">
              The official online election system of the Central Student Assembly at Mindanao Mission Academy.
              Vote from any device. Your ballot is anonymous and securely recorded.
            </p>
            <div class="cta">
              <button type="button" class="btn" @click="emit('sign-in')">Sign in to vote</button>
              <a class="btn ghost" href="#how" @click.prevent="scrollToSection(1, 'how')">See how it works</a>
            </div>
            <p class="note">Students sign in with their email or Student ID.</p>
          </div>

          <div>
            <div class="ballot" aria-hidden="true">
              <div class="top">
                <span class="chip">Official ballot</span>
                <span class="chip">1 of 8</span>
              </div>
              <h3>President</h3>
              <div
                v-for="idx in [0, 1, 2]"
                :key="idx"
                :class="['opt', { on: activeOpt === idx }]"
              >
                <span class="dot">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
                <span class="ln"><span></span><span></span></span>
              </div>
              <div class="sub">
                <span>Your vote is anonymous</span>
                <span class="chip">Next position</span>
              </div>
            </div>
            <p class="cap">Illustration of the voting screen</p>
          </div>
        </div>
      </section>

      <section ref="featuresRef" class="s" id="features">
        <div class="wrap">
          <p class="kick">Why CeSA Election</p>
          <h2>Voting you can trust</h2>
          <p class="intro">Built for student council elections, so every student gets a fair say and every result can be relied on.</p>
          <div class="grid g3">
            <div class="card">
              <span class="ico">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
              </span>
              <h3>Secure voting</h3>
              <p>Your vote is anonymous and securely recorded.</p>
            </div>
            <div class="card">
              <span class="ico">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6zM9 12l2 2 4-4" />
                </svg>
              </span>
              <h3>Fair &amp; transparent</h3>
              <p>Every vote counts equally in our democratic process.</p>
            </div>
            <div class="card">
              <span class="ico">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6" />
                </svg>
              </span>
              <h3>Role-based access</h3>
              <p>Each user sees only what their role permits.</p>
            </div>
          </div>
        </div>
      </section>

      <section ref="howRef" class="s alt" id="how">
        <div class="wrap">
          <p class="kick">How it works</p>
          <h2>Vote in three simple steps</h2>
          <p class="intro">It takes only a few minutes, and you can do it on your phone, tablet or computer.</p>
          <div class="grid g3" style="margin-top: 28px">
            <div class="card step">
              <span class="num">1</span>
              <h3>Sign in</h3>
              <p>Use your email or Student ID and your password.</p>
            </div>
            <div class="card step">
              <span class="num">2</span>
              <h3>Choose your candidates</h3>
              <p>Go through each council position and pick your candidate.</p>
            </div>
            <div class="card step">
              <span class="num">3</span>
              <h3>Submit your ballot</h3>
              <p>Review your choices, then submit. Your vote is recorded anonymously.</p>
            </div>
          </div>
        </div>
      </section>

      <section ref="rolesRef" class="s" id="roles">
        <div class="wrap">
          <p class="kick">Who it&rsquo;s for</p>
          <h2>One system, the right access for everyone</h2>
          <p class="intro">Each person sees only the tools they need.</p>
          <div class="grid g3">
            <div class="card role">
              <div class="top">
                <span class="ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6" />
                  </svg>
                </span>
                <h3>Students</h3>
              </div>
              <p>Sign in, review the candidates and cast your ballot.</p>
            </div>
            <div class="card role">
              <div class="top">
                <span class="ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6zM9 12l2 2 4-4" />
                  </svg>
                </span>
                <h3>Sub-admins</h3>
              </div>
              <p>Support the admin in running the election.</p>
            </div>
            <div class="card role">
              <div class="top">
                <span class="ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                  </svg>
                </span>
                <h3>Admins</h3>
              </div>
              <p>Set up the election, manage positions, candidates and students, and follow live turnout and results.</p>
            </div>
          </div>
        </div>
      </section>

      <section ref="aboutRef" class="s alt" id="about">
        <div class="wrap">
          <p class="kick">About us</p>
          <h2>Built for Mindanao Mission Academy</h2>
          <p class="intro">
            Designed to modernize student council elections with speed, accuracy, and transparency across every phase.
          </p>
          <div class="grid g2">
            <div class="card about-card">
              <div class="about-head">
                <span class="ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
                </span>
                <div>
                  <span class="about-tag">About the Website</span>
                  <h3>CeSA Election System</h3>
                </div>
              </div>
              <p>
                The official web-based election platform for the Central Student Assembly (CeSA) at Mindanao Mission Academy.
                It replaces manual paper ballots and hand counting with online candidacy filing, eligibility checks,
                email OTP voter verification, automated vote tallying, and official election reports.
              </p>
              <div class="meta-pills">
                <span>Candidacy &amp; Screening</span>
                <span>Email OTP Verification</span>
                <span>Automated Tally &amp; Reports</span>
              </div>
            </div>

            <div class="card about-card">
              <div class="about-head">
                <span class="ico ico-blue">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </span>
                <div>
                  <span class="about-tag">The Developers</span>
                  <h3>Capstone Development Team</h3>
                </div>
              </div>
              <p>
                Developed as an ITE192 Capstone Project by Bachelor of Science in Information Technology (BSIT 4-A)
                students from Mindanao State University at Naawan.
              </p>
              <ul class="dev-list">
                <li>
                  <span class="dev-avatar">IG</span>
                  <div>
                    <b>Ivan Carl M. Graciano</b>
                    <span>BSIT 4-A · MSU at Naawan</span>
                  </div>
                </li>
                <li>
                  <span class="dev-avatar">JR</span>
                  <div>
                    <b>Jay A. Remiscal</b>
                    <span>BSIT 4-A · MSU at Naawan</span>
                  </div>
                </li>
                <li>
                  <span class="dev-avatar">PS</span>
                  <div>
                    <b>Pya Sue M. Sacay</b>
                    <span>BSIT 4-A · MSU at Naawan</span>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div class="wrap">
        <div class="band">
          <h2>Ready to make your vote count?</h2>
          <p>Sign in with your credentials to take part in the Central Student Assembly election.</p>
          <button type="button" class="btn white" @click="emit('sign-in')">Sign in to vote</button>
        </div>
      </div>
    </main>

    <footer>
      <div class="wrap">
        <a class="brand" href="#top" @click.prevent="scrollToTop">
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>Mindanao Mission Academy</b>
            <span>Central Student Assembly</span>
          </div>
        </a>
        <span>{{ copyrightNotice }}</span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.landing-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --sky: #2a6fe0;
  --gold: #f5b700;
  --ring: #1d4ed8;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  box-sizing: border-box;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  color-scheme: light;
  margin: 0;
  font-family: var(--body);
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--fg);
  background: var(--bg);
  min-height: 100dvh;
  overflow-x: clip;
  position: relative;
}

.bg-watermark {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.bg-watermark img {
  width: min(68vw, 540px);
  height: min(68vw, 540px);
  max-width: none;
  object-fit: contain;
  opacity: 0.20;
}

main {
  position: relative;
  z-index: 1;
}

.landing-root *,
.landing-root *::before,
.landing-root *::after {
  box-sizing: border-box;
}

.landing-root svg {
  width: 22px;
  height: 22px;
  flex: none;
}

.landing-root :focus-visible {
  outline: 3px solid var(--ring);
  outline-offset: 3px;
  border-radius: 6px;
}

.wrap {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0 16px;
}

main .wrap {
  max-width: 1160px;
  margin: 0 auto;
}

h1,
h2,
h3 {
  font-family: var(--head);
  margin: 0;
  line-height: 1.12;
  letter-spacing: -0.015em;
}

/* Header */
header {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 20;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 3px solid var(--gold);
  transition: box-shadow 0.25s;
}

header.scrolled {
  box-shadow: 0 6px 24px rgba(15, 27, 61, 0.1);
}

.bar {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 72px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  text-decoration: none;
  color: var(--fg);
  flex: 1;
  min-width: 0;
}

.brand img {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
}

.brand b {
  display: block;
  font-family: var(--head);
  font-size: 1.1rem;
  line-height: 1.15;
}

.brand span {
  display: none;
  font-size: 0.8rem;
  color: var(--muted);
}

nav.links {
  display: none;
  gap: 4px;
  position: relative;
}

nav.links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 999px;
  color: var(--fg);
  text-decoration: none;
  font-weight: 500;
  white-space: nowrap;
  transition: color 0.2s, background 0.2s;
}

nav.links a:hover {
  background: var(--soft);
}

nav.links a[aria-current] {
  color: var(--brand);
}

.ind {
  position: absolute;
  left: 0;
  bottom: 6px;
  width: 0;
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--brand), var(--sky));
  opacity: 0;
  pointer-events: none;
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1), width 0.35s cubic-bezier(0.2, 0.7, 0.2, 1), opacity 0.25s;
}

.ind.on {
  opacity: 1;
}

.ind.nt {
  transition: opacity 0.25s;
}

/* Buttons */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex: none;
  white-space: nowrap;
  min-height: 48px;
  padding: 0 24px;
  border-radius: 999px;
  border: 2px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font: 600 1rem var(--head);
  text-decoration: none;
  cursor: pointer;
  transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
  box-shadow: 0 8px 20px rgba(29, 78, 216, 0.28);
}

.btn:hover {
  background: var(--brand-h);
  border-color: var(--brand-h);
}

.btn:active {
  transform: translateY(1px);
}

.btn.ghost {
  background: transparent;
  color: var(--brand);
  box-shadow: none;
}

.btn.ghost:hover {
  background: var(--soft);
}

.btn.sm {
  min-height: 44px;
  padding: 0 20px;
  box-shadow: none;
}

.btn.white {
  background: #fff;
  border-color: #fff;
  color: var(--brand);
  box-shadow: 0 8px 20px rgba(2, 10, 60, 0.25);
}

.btn.white:hover {
  background: var(--soft);
  border-color: var(--soft);
}

/* Hero */
.hero {
  background: radial-gradient(900px 480px at 85% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%),
    linear-gradient(180deg, rgba(238, 244, 255, 0.75), rgba(255, 255, 255, 0.55));
  padding: 28px 0 40px;
}

.hero .wrap {
  display: grid;
  gap: 32px;
  align-items: center;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-weight: 600;
  font-size: 0.9rem;
}

.eyebrow i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--gold);
  display: inline-block;
}

h1 {
  font-size: clamp(2rem, 5.2vw, 3.5rem);
  font-weight: 700;
  margin: 14px 0 14px;
  color: #0b2a8a;
}

h1 em {
  font-style: normal;
  color: var(--sky);
}

.lead {
  font-size: 1.15rem;
  color: var(--muted);
  max-width: 34em;
  margin: 0 0 26px;
}

.cta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.cta .btn:first-child {
  position: relative;
}

.note {
  margin: 16px 0 0;
  font-size: 0.95rem;
  color: var(--muted);
}

/* Ballot Mock */
.ballot {
  background: #fff;
  border: 1.5px solid #c7d9f8;
  border-radius: 24px;
  padding: 22px;
  box-shadow: 0 24px 60px rgba(29, 78, 216, 0.16);
  max-width: 440px;
  width: 100%;
  justify-self: center;
  margin: 0 auto;
}

.ballot .top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  gap: 8px;
}

.chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-weight: 600;
  font-size: 0.8rem;
}

.ballot h3 {
  font-size: 1.2rem;
  margin-bottom: 12px;
}

.opt {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  margin-bottom: 10px;
}

.opt .dot {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid #94a3b8;
  display: grid;
  place-items: center;
  flex: none;
  color: #fff;
}

.opt .dot svg {
  width: 16px;
  height: 16px;
  opacity: 0;
}

.opt .ln {
  flex: 1;
  display: grid;
  gap: 7px;
}

.opt .ln span {
  height: 10px;
  border-radius: 6px;
  background: #e3eaf7;
}

.opt .ln span + span {
  width: 55%;
  height: 8px;
}

.opt.on {
  border-color: var(--brand);
  background: var(--soft);
}

.opt.on .dot {
  background: var(--brand);
  border-color: var(--brand);
}

.opt.on .dot svg {
  opacity: 1;
}

.ballot .sub {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
  font-size: 0.85rem;
  color: var(--muted);
}

.cap {
  text-align: center;
  font-size: 0.8rem;
  color: var(--muted);
  margin: 10px 0 0;
}

/* Sections */
section.s {
  padding: 64px 0;
  scroll-margin-top: calc(88px + env(safe-area-inset-top, 0px));
}

.kick {
  color: var(--brand);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-size: 0.8rem;
  margin: 0 0 10px;
}

h2 {
  font-size: clamp(1.75rem, 5vw, 2.5rem);
  font-weight: 700;
  color: #0b2a8a;
  margin-bottom: 12px;
}

.intro {
  color: var(--muted);
  max-width: 38em;
  margin: 0 0 36px;
}

.grid {
  display: grid;
  gap: 16px;
}

.card {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 24px;
}

.ico {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  background: var(--gold);
  color: #1a1300;
  display: grid;
  place-items: center;
  margin-bottom: 16px;
}

.card h3 {
  font-size: 1.25rem;
  margin-bottom: 6px;
}

.card p {
  margin: 0;
  color: var(--muted);
}

.alt {
  background: rgba(238, 244, 255, 0.78);
}

.step {
  position: relative;
  padding-top: 28px;
}

.num {
  position: absolute;
  top: -18px;
  left: 22px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--brand);
  color: #fff;
  font: 700 1.1rem var(--head);
  display: grid;
  place-items: center;
  box-shadow: 0 6px 14px rgba(29, 78, 216, 0.3);
}

.role h3 {
  display: flex;
  align-items: center;
  gap: 10px;
}

.role .ico {
  width: 44px;
  height: 44px;
  margin: 0;
  background: var(--soft);
  color: var(--brand);
}

.role .top {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.role .top h3 {
  margin: 0;
}

/* About Us */
.about-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.about-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.about-head .ico {
  margin: 0;
  flex: none;
}

.ico-blue {
  background: var(--soft);
  color: var(--brand);
}

.about-tag {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--brand);
  margin-bottom: 2px;
}

.about-head h3 {
  margin: 0;
}

.meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;
}

.meta-pills span {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.82rem;
  font-weight: 600;
}

.dev-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.dev-list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--soft);
}

.dev-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--brand);
  color: #fff;
  font: 700 0.85rem var(--head);
  display: grid;
  place-items: center;
  flex: none;
}

.dev-list b {
  display: block;
  font-family: var(--head);
  font-size: 0.98rem;
  line-height: 1.2;
  color: var(--fg);
}

.dev-list li > div span {
  display: block;
  font-size: 0.8rem;
  color: var(--muted);
}

/* CTA Band */
.band {
  background: linear-gradient(135deg, #153fb8, var(--sky));
  color: #fff;
  border-radius: 28px;
  padding: 40px 24px;
  text-align: center;
  margin: 48px 0 64px;
}

.band h2 {
  color: #fff;
}

.band p {
  margin: 0 auto 24px;
  max-width: 32em;
  color: #fff;
}

footer {
  position: relative;
  z-index: 1;
  background: rgba(255, 255, 255, 0.9);
  border-top: 1px solid var(--line);
  padding: 28px 0 36px;
  color: var(--muted);
  font-size: 0.9rem;
}

footer .wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: center;
  justify-content: space-between;
}

footer .brand {
  flex: 0 1 auto;
}

footer .brand b {
  font-size: 1rem;
}

footer .brand span {
  display: block;
}

@media (min-width: 640px) {
  .wrap {
    padding: 0 24px;
  }
  .brand span {
    display: block;
  }
  .grid.g2 {
    grid-template-columns: repeat(2, 1fr);
  }
  .grid.g3 {
    grid-template-columns: repeat(3, 1fr);
  }
  .band {
    padding: 56px 40px;
  }
}

@media (min-width: 900px) {
  nav.links {
    display: flex;
  }
  .wrap {
    padding: 0 36px;
  }
  .hero {
    min-height: calc(100dvh - 75px);
    display: flex;
    align-items: center;
    padding: clamp(24px, 4.5vh, 52px) 0;
  }
  .hero .wrap {
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    gap: clamp(32px, 4vw, 64px);
  }
  .hero .wrap > div:last-child {
    justify-self: end;
    width: 100%;
    max-width: 440px;
  }
}

@media (min-width: 1200px) {
  .wrap {
    padding: 0 48px;
  }
}

@media (max-height: 760px) and (min-width: 900px) {
  .hero {
    padding: 20px 0 28px;
  }
  h1 {
    font-size: clamp(1.95rem, 4.2vw, 3.1rem);
    margin: 12px 0;
  }
  .lead {
    font-size: 1.05rem;
    margin-bottom: 20px;
  }
  .ballot {
    padding: 18px;
  }
}

@media (max-width: 420px) {
  .brand b {
    font-size: 0.96rem;
  }
  .btn.sm {
    padding: 0 14px;
    min-height: 40px;
    font-size: 0.9rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .landing-root *,
  .ind {
    transition-duration: 0.01ms !important;
  }
  .ind {
    transition: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  @keyframes up {
    from {
      opacity: 0;
      transform: translateY(22px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-10px);
    }
  }
  @keyframes drift {
    0%,
    100% {
      transform: translate3d(0, 0, 0) scale(1);
    }
    50% {
      transform: translate3d(-40px, 30px, 0) scale(1.12);
    }
  }
  @keyframes ring {
    0% {
      transform: scale(1);
      opacity: 0.5;
    }
    70%,
    100% {
      transform: scale(1.18, 1.5);
      opacity: 0;
    }
  }
  @keyframes pop {
    0% {
      transform: scale(0.4);
    }
    60% {
      transform: scale(1.25);
    }
    100% {
      transform: scale(1);
    }
  }

  .hero {
    position: relative;
    overflow: hidden;
  }
  .hero::before {
    content: "";
    position: absolute;
    width: 520px;
    height: 520px;
    right: -120px;
    top: -160px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(42, 111, 224, 0.28), transparent 65%);
    animation: drift 14s ease-in-out infinite;
    pointer-events: none;
  }
  .hero .wrap {
    position: relative;
  }
  .hero .wrap > div:first-child > * {
    animation: up 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }
  .hero .wrap > div:first-child > :nth-child(2) {
    animation-delay: 0.08s;
  }
  .hero .wrap > div:first-child > :nth-child(3) {
    animation-delay: 0.16s;
  }
  .hero .wrap > div:first-child > :nth-child(4) {
    animation-delay: 0.24s;
  }
  .hero .wrap > div:first-child > :nth-child(5) {
    animation-delay: 0.32s;
  }
  .hero .wrap > div:last-child {
    animation: up 0.9s 0.25s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }
  .ballot {
    animation: float 6s ease-in-out 1.2s infinite;
  }
  .opt {
    transition: border-color 0.3s, background 0.3s, transform 0.3s;
  }
  .dot {
    transition: background 0.3s, border-color 0.3s;
  }
  .opt.on {
    transform: scale(1.02);
  }
  .opt.on .dot svg {
    animation: pop 0.4s ease;
  }
  .cta .btn:first-child::after {
    content: "";
    position: absolute;
    inset: -2px;
    border-radius: 999px;
    border: 2px solid var(--brand);
    animation: ring 2.8s ease-out 1.5s infinite;
    pointer-events: none;
  }
  .card {
    transition: transform 0.25s, box-shadow 0.25s, border-color 0.25s;
  }
  .card:hover {
    transform: translateY(-6px);
    box-shadow: 0 18px 40px rgba(29, 78, 216, 0.14);
    border-color: #b7c9ee;
  }
  .ico {
    transition: transform 0.25s;
  }
  .card:hover .ico {
    transform: rotate(-6deg) scale(1.08);
  }
  .landing-root.reveal-ready [data-r] {
    opacity: 0;
    transform: translateY(26px);
    transition: opacity 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) var(--d, 0ms),
      transform 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) var(--d, 0ms);
  }
  .landing-root.reveal-ready [data-r].in {
    opacity: 1;
    transform: none;
  }
  .landing-root.reveal-ready .step.in .num {
    animation: pop 0.5s 0.4s both;
  }
}
</style>
