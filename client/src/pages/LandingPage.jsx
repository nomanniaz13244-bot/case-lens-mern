import React from 'react';
import { Link } from 'react-router-dom';
import LandingNavbar from '../components/LandingNavbar';
import {
  Activity,
  ArrowRight,
  Bot,
  BrainCircuit,
  CheckCircle2,
  ArrowDown,
  FilePenLine,
  GitBranch,
  Mail,
  MapPin,
  Network,
  Phone,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';

const WORKFLOW_STEPS = [
  {
    title: 'Upload / Enter Case',
    description: 'FIR, case file, or legal query',
    icon: Upload,
  },
  {
    title: 'AI Analysis',
    description: 'Extracts key facts, sections under PPC/CrPC, and precedents',
    icon: Search,
  },
  {
    title: 'Neural Mind Map',
    description: 'Visualizes parties, facts, grounds, and opposing view',
    icon: Network,
  },
  {
    title: 'Draft Legal Pleadings / AI Brief',
    description: 'Generated in seconds',
    icon: FilePenLine,
  },
  {
    title: 'Consult AI Lawyer Bot & Export',
    description: 'Grounded in your case files',
    icon: Bot,
  },
];

function GithubIcon({ size = 20 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.111.82-.261.82-.577v-2.234c-3.338.726-4.043-1.416-4.043-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.729.083-.729 1.205.084 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.762-1.605-2.665-.304-5.466-1.333-5.466-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.536-1.524.117-3.176 0 0 1.008-.322 3.301 1.23a11.5 11.5 0 0 1 3.003-.404c1.018.005 2.045.138 3.003.404 2.291-1.552 3.297-1.23 3.297-1.23.655 1.652.243 2.873.12 3.176.77.84 1.235 1.91 1.235 3.221 0 4.61-2.805 5.624-5.475 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.216.694.825.576C20.565 22.092 24 17.597 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function LinkedinIcon({ size = 20 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.35V9h3.414v1.561h.049c.476-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM3.55 9h3.573v11.452H3.55V9zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

const FEATURES = [
  {
    title: 'Neural Case Analysis',
    description:
      'Deconstruct complex judgments into interactive neural mind maps covering facts, legal issues, precedents, and opposing arguments.',
    icon: BrainCircuit,
    tag: '01 // MIND MAP',
    previewLabel: '4 Nodes Linked • Ratio Extracted',
    previewType: 'mindmap',
  },
  {
    title: 'AI Legal Drafting',
    description:
      'Generate structured legal notices, plaints, petitions, and contracts aligned with Pakistani statutory and court conventions.',
    icon: FilePenLine,
    tag: '02 // DRAFTING',
    previewLabel: 'Writ Petition Art. 199 • Ready',
    previewType: 'drafting',
  },
  {
    title: 'Instant Law Search',
    description:
      'Query statutes, citations, and case law repositories in milliseconds with context-aware legal keyword matching.',
    icon: Search,
    tag: '03 // DISCOVERY',
    previewLabel: '2,850+ SC Cases • 0.14s',
    previewType: 'search',
  },
  {
    title: 'AI Lawyer Bot',
    description:
      'Ask case-specific questions and get grounded legal reasoning backed strictly by your uploaded judgments and case files.',
    icon: Bot,
    tag: '04 // ASSISTANT',
    previewLabel: 'Grounded Citations • Active',
    previewType: 'chat',
  },
];

const MOCKUP_NODES = [
  {
    title: 'Key Facts',
    detail: 'FIR #114/22 • Sec. 302 PPC',
    sub: '2 Eye-witnesses • Delay 4h',
    badge: 'FACT_NODE',
    pos: 'top-4 left-4',
    dotColor: 'bg-gray-700',
    borderGlow: 'border-gray-300/35',
  },
  {
    title: 'Bail Grounds',
    detail: 'Sec. 497(2) Cr.P.C.',
    sub: 'Further inquiry warranted',
    badge: 'STATUTE',
    pos: 'top-4 right-4',
    dotColor: 'bg-gray-500',
    borderGlow: 'border-gray-300/35',
  },
  {
    title: 'SC Precedents',
    detail: 'PLD 2021 SC 412',
    sub: 'Benefit of doubt at bail',
    badge: 'AUTHORITY',
    pos: 'bottom-16 left-4',
    dotColor: 'bg-gray-400',
    borderGlow: 'border-gray-300/35',
  },
  {
    title: 'Opposing View',
    detail: 'Medical & Recovery',
    sub: 'Corroboration contested',
    badge: 'COUNTER_ARG',
    pos: 'bottom-16 right-4',
    dotColor: 'bg-gray-300',
    borderGlow: 'border-gray-300/35',
  },
];

export default function LandingPage() {
  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden bg-white text-gray-900 selection:bg-gray-100/30 selection:text-gray-800"
      style={{ fontFamily: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif" }}
    >
      {/* Navbar */}
      <LandingNavbar />

      {/* Hero Section */}
      <section id="home" className="mx-auto w-full max-w-7xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-24 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-14">
          {/* Left Column: Balanced Typography & Trust Pills */}
          <div className="text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-gray-100 px-3.5 py-1 font-mono text-[11px] font-medium tracking-wider text-gray-500 shadow-[0_0_20px_rgba(0,0,0,0.05)]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>NEURAL LEGAL ENGINE // PAKISTAN LAW</span>
            </div>

            <h1 className="mt-6 text-3xl font-bold tracking-[-0.025em] text-gray-900 sm:text-4xl lg:text-[2.75rem] xl:text-[3.15rem] leading-[1.14]">
              Pakistan&apos;s First
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-slate-900 to-slate-500">
                AI-Powered
              </span>
              Legal Assistant
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-gray-400 sm:text-[17px] lg:mx-0">
              Decode complex judgments with interactive neural mind maps, draft legal pleadings in
              seconds, search Pakistani case law, and consult an AI Lawyer Bot grounded in your own
              case files.
            </p>

            {/* CTA Buttons */}
            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row lg:justify-start">
              <Link
                to="/register"
                className="group inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-black px-7 py-3.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(0,0,0,0.4)] transition-all duration-200 hover:scale-[1.04] hover:shadow-[0_0_32px_rgba(0,0,0,0.75)]"
              >
                <span>Start Free Trial</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <Link
                to="/login"
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-gray-300 bg-gray-50 px-7 py-3.5 text-sm font-medium text-gray-700 backdrop-blur-md transition-all duration-200 hover:border-gray-400 hover:bg-gray-100 hover:text-gray-900"
              >
                Login to Workspace
              </Link>
            </div>

            {/* Trust Badges */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-gray-100/80 px-3.5 py-1.5 text-xs font-medium text-gray-600 backdrop-blur-sm">
                <CheckCircle2 className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                2,850+ Cases
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-gray-100/80 px-3.5 py-1.5 text-xs font-medium text-gray-600 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                PPC &amp; CrPC Grounded
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-gray-100/80 px-3.5 py-1.5 text-xs font-medium text-gray-600 backdrop-blur-sm">
                <GitBranch className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                25 Free Credits
              </span>
            </div>
          </div>

          {/* Right Column: Large High-Fidelity Neural Mind Map Mockup */}
          <div className="w-full">
            <div className="relative w-full">
              {/* Layered dark-grey spotlight glow behind mockup */}
              <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-gray-200/15 via-gray-300/10 to-gray-200/15 blur-3xl" />

              <div className="relative w-full overflow-hidden rounded-2xl border border-gray-300 bg-gray-50 shadow-[0_0_70px_rgba(0,0,0,0.1)] backdrop-blur-xl">
                {/* Top SaaS Window Chrome */}
                <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50/95 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-400/60" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-400/60" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-400/60" />
                    <span className="ml-2.5 font-mono text-[11px] tracking-wider text-gray-400">
                      neural-map <span className="text-gray-500">/</span> PAK-0340
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="hidden sm:inline-flex rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-gray-400">
                      Zoom 100%
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-300/30 bg-gray-300/10 px-2.5 py-0.5 font-mono text-[10px] text-gray-400">
                      LIVE SYNC
                    </span>
                  </div>
                </div>

                {/* Mini Workspace Sub-toolbar */}
                <div className="flex items-center justify-between border-b border-gray-200 bg-gray-40/90 px-4 py-2 text-[11px]">
                  <div className="flex items-center gap-2 font-mono">
                    <span className="rounded-md bg-gray-200/15 px-2.5 py-1 text-gray-400 border border-gray-300/30">
                      Mind Map
                    </span>
                    <span className="rounded-md px-2.5 py-1 text-gray-400">
                      Precedents (5)
                    </span>
                    <span className="hidden sm:inline-block rounded-md px-2.5 py-1 text-gray-400">
                      AI Brief
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-gray-400">
                    Supreme Court of Pakistan
                  </span>
                </div>

                {/* Expanded High-Fidelity Neural Mind Map Canvas */}
                <div className="relative h-[410px] sm:h-[440px] w-full overflow-hidden p-4">
                  {/* Subtle dot-matrix background */}
                  <div className="pointer-events-none absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,0.03) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />

                  {/* Animated Connector Lines */}
                  <svg viewBox="0 0 600 400" className="pointer-events-none absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
                    <g stroke="rgba(0,0,0,0.1)" strokeWidth="1.75" strokeDasharray="6 6">
                      <line x1="300" y1="185" x2="130" y2="75" style={{ animation: 'landingDash 12s linear infinite' }} />
                      <line x1="300" y1="185" x2="470" y2="75" style={{ animation: 'landingDash 14s linear infinite' }} />
                      <line x1="300" y1="185" x2="130" y2="290" style={{ animation: 'landingDash 11s linear infinite' }} />
                      <line x1="300" y1="185" x2="470" y2="290" style={{ animation: 'landingDash 13s linear infinite' }} />
                    </g>
                  </svg>

                  {/* 4 Satellite Legal Nodes */}
                  {MOCKUP_NODES.map((node) => (
                    <div
                      key={node.title}
                      className={`absolute ${node.pos} z-10 w-[44%] max-w-[220px] rounded-xl border ${node.borderGlow} bg-gray-30/85 p-3 shadow-[0_8px_30px_rgba(0,0,0,0.3)] backdrop-blur-md transition-transform duration-300 hover:scale-[1.03] hover:border-gray-300/55`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300">
                          <span className={`h-2 w-2 rounded-full ${node.dotColor}`} />
                          {node.title}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-gray-400/70">
                          {node.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 truncate font-mono text-[11px] text-gray-300">
                        {node.detail}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-gray-400">
                        {node.sub}
                      </p>
                    </div>
                  ))}

                  {/* Central Neural Core Node */}
                  <div className="absolute top-[46%] left-1/2 z-20 w-56 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-gray-300/70 bg-gradient-to-b from-gray-200 to-gray-100 p-4 text-center shadow-[0_0_45px_rgba(0,0,0,0.18)]">
                    <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-gray-300/50 bg-gray-200/15 text-gray-500 shadow-[0_0_16px_rgba(0,0,0,0.1)]">
                      <BrainCircuit className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-gray-500">
                      Central Case Core
                    </p>
                    <p className="mt-1 text-sm font-bold text-gray-900">
                      State v. Murder Appeal
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-gray-300/30 bg-gray-200/10 px-2.5 py-0.5 font-mono text-[10px] text-gray-400">
                      Sec. 302 PPC • Mapped
                    </div>
                  </div>

                  {/* Bottom AI Insight & Status Bar */}
                  <div className="absolute right-4 bottom-3 left-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-gray-200 bg-gray-50/95 px-3.5 py-2.5 font-mono text-[10px] text-gray-400">
                    <span className="inline-flex items-center gap-1.5 truncate text-gray-300">
                      <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      AI Ratio: Further inquiry u/s 497(2) Cr.P.C.
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0 text-gray-400">
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                      98.4% Confidence
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" aria-label="Core Features" className="mx-auto w-full max-w-7xl px-4 pt-4 pb-20 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="mb-10 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-gray-400/80">
            Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            Built for Modern Legal Practice
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-gray-400">
            Every module is engineered around Pakistani statutes, Supreme Court citations, and research speed.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-gray-300/55 hover:bg-gray-100 hover:shadow-[0_12px_40px_rgba(0,0,0,0.1)]"
              >
                {/* Top visual dark-theme preview panel */}
                <div className={`mb-5 rounded-xl border border-gray-200 bg-gray-100 p-3.5`}>
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-300 bg-gray-100 text-gray-500 shadow-[0_0_20px_rgba(0,0,0,0.05)] transition-transform duration-300 group-hover:scale-110">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[10px] font-semibold tracking-widest text-gray-500/80">
                      {feature.tag}
                    </span>
                  </div>

                  {/* Mini UI graphic per feature */}
                  <div className="mt-3 rounded-lg border border-gray-200 bg-gray-100 px-2.5 py-2 font-mono text-[10px] text-gray-400">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-gray-400">{feature.previewLabel}</span>
                      <span className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" />
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-300">
                      <div className="h-full w-3/4 rounded-full bg-gray-400 transition-all duration-500 group-hover:w-full" />
                    </div>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-gray-900 group-hover:text-gray-700 transition-colors">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-gray-400">
                  {feature.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* How It Works section with flow diagram */}
      <section id="how-it-works" className="mx-auto w-full max-w-7xl px-4 py-24 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-gray-400/80">Workflow</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">How It Works</h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">Your case, analyzed and processed through our AI-powered pipeline.</p>
        </div>

        <div className="mt-12 flex flex-col items-stretch lg:flex-row">
          {WORKFLOW_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.title}>
                <article className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-sm font-semibold tracking-widest text-slate-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold leading-snug text-slate-900">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                </article>
                {index < WORKFLOW_STEPS.length - 1 && (
                  <div className="flex h-10 shrink-0 items-center justify-center text-slate-400 lg:h-auto lg:w-10">
                    <ArrowDown className="h-5 w-5 lg:hidden" aria-hidden="true" />
                    <ArrowRight className="hidden h-5 w-5 lg:block" aria-hidden="true" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="relative z-10 border-t border-slate-800 bg-slate-950 text-slate-300">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center gap-3 text-white">
              <BrandMark />
              <span>
                <span className="block text-lg font-bold">Case Lens AI</span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">Legal Intelligence</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
              Legal intelligence built to help modernize case analysis, research, and drafting.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Explore</h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li><a href="#home" className="transition-colors hover:text-white">Home</a></li>
              <li><a href="#features" className="transition-colors hover:text-white">Features</a></li>
              <li><a href="#how-it-works" className="transition-colors hover:text-white">How It Works</a></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h3>
            <ul className="mt-4 space-y-4 text-sm">
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <a href="mailto:nomanniaz13244@gmail.com" className="break-all transition-colors hover:text-white">nomanniaz13244@gmail.com</a>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <a href="tel:+923345478375" className="transition-colors hover:text-white">+92 3345478375</a>
              </li>
              <li className="flex items-center gap-3">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>Peshawar, Pakistan</span>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Connect</h3>
            <ul className="mt-4 space-y-4 text-sm">
              <li>
                <a href="https://github.com/nomanniaz13244-bot/case-lens-mern" target="_blank" rel="noreferrer" className="flex items-center gap-3 transition-colors hover:text-white">
                  <GithubIcon size={16} />
                  GitHub
                </a>
              </li>
              <li>
                <a href="https://www.linkedin.com/in/nomanniaz/" target="_blank" rel="noreferrer" className="flex items-center gap-3 transition-colors hover:text-white">
                  <LinkedinIcon size={16} />
                  LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-5 text-center text-xs text-slate-500">
          © 2025 Case Lens AI. All rights reserved.
        </div>
      </footer>
    </div>
  );
}