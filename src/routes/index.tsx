import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarCheck,
  Wallet,
  Users,
  ShieldCheck,
  FileSpreadsheet,
  Home,
  Receipt,
  Share2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Smartphone,
  Building2,
  FileText,
  ChevronRight,
  Check,
  X,
  Menu,
  Lock,
  Database,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { LanguageSelect } from "@/components/LanguageSelect";
import { useT } from "@/lib/i18n";
import { SUPPORT_PHONE } from "@/lib/subscription";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BhaiBiz — Labour Contractor Software & Daily Commission Ledger | Kerala" },
      {
        name: "description",
        content:
          "Track daily worker attendance, automate daily commission calculations, safeguard Aadhaar documents in an encrypted vault, manage worker camps, and share instant WhatsApp receipts. Purpose-built for labour contractors in Kerala and India.",
      },
      {
        name: "keywords",
        content:
          "labour contractor software kerala, commission ledger for labour suppliers, migrant worker attendance app, labour supplier accounting, bhai labour contractor app, labour camp management software, labour commission calculator, aadhaar secure worker register, kerala guest worker app",
      },
      { property: "og:title", content: "BhaiBiz — Labour Contractor Software & Daily Commission Ledger" },
      {
        property: "og:description",
        content:
          "Who worked today, what's due, who still owes — tracked in two taps. Daily attendance, automatic commission calculations, encrypted Aadhaar vault, camp tracking, and WhatsApp receipts.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://bhaibiz.com/" },
      { property: "og:site_name", content: "BhaiBiz" },
      { property: "og:image", content: "https://bhaibiz.com/favicon.svg" },
      { property: "og:locale", content: "en_IN" },
      { property: "og:locale:alternate", content: "ml_IN" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "BhaiBiz — Labour Contractor Software & Daily Commission Ledger" },
      {
        name: "twitter:description",
        content:
          "Who worked today, what's due, who still owes — tracked in two taps. Automated commission ledger, WhatsApp receipts, and Aadhaar vault.",
      },
      { name: "twitter:image", content: "https://bhaibiz.com/favicon.svg" },
    ],
    links: [
      { rel: "canonical", href: "https://bhaibiz.com/" },
      { rel: "alternate", type: "text/plain", href: "https://bhaibiz.com/llms.txt", title: "LLMs.txt" },
    ],
  }),
  component: Index,
});

const schemaGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": "https://bhaibiz.com/#webapp",
      name: "BhaiBiz",
      url: "https://bhaibiz.com",
      applicationCategory: "BusinessApplication, FinanceApplication",
      operatingSystem: "All modern web browsers, Android, iOS",
      inLanguage: ["en", "ml"],
      description:
        "Daily attendance register, automated commission ledger, encrypted Aadhaar vault, camp accommodation management, and WhatsApp receipts platform for labour contractors and manpower suppliers in Kerala and India.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
        description: "Free trial available",
      },
      featureList: [
        "2-tap daily and bulk worker attendance marking",
        "Automated daily commission calculations based on effective date agreements",
        "FIFO cash ledger automatically clearing oldest unpaid shifts first",
        "Digital receipt generation formatted for Bluetooth thermal printers and WhatsApp sharing",
        "AES-GCM 256-bit encrypted Aadhaar vault with masked staff view",
        "Labour camp, quarters, and room accommodation management",
        "Zero-friction staff creation with username and password (no email required)",
        "Four-tier role-based access control (Owner, Manager, Operator, Accountant)",
        "Five real-time exportable Excel and PDF financial and attendance reports",
        "Full English and Malayalam (മലയാളം) bilingual interface",
      ],
    },
    {
      "@type": "Organization",
      "@id": "https://bhaibiz.com/#organization",
      name: "BhaiBiz",
      url: "https://bhaibiz.com",
      logo: "https://bhaibiz.com/favicon.svg",
    },
    {
      "@type": "FAQPage",
      "@id": "https://bhaibiz.com/#faq",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is BhaiBiz?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "BhaiBiz is an all-in-one software platform purpose-built for labour contractors, manpower agencies, and camp managers in Kerala and India. It automates daily worker attendance, daily commission calculation, cash and UPI collections with instant WhatsApp receipts, bank-grade encrypted Aadhaar storage, camp accommodation tracking, and audit-ready Excel reports.",
          },
        },
        {
          "@type": "Question",
          name: "How does BhaiBiz calculate worker commission?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "When a worker is marked as 'Worked' for a given day, BhaiBiz automatically looks up the active commission agreement for that date and credits the commission ledger. If commission rates change, agreements are stored with effective dates so historical records are never retroactively altered.",
          },
        },
        {
          "@type": "Question",
          name: "Can field supervisors see workers' full 12-digit Aadhaar numbers?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. To protect worker privacy and meet Indian identity data compliance, Aadhaar numbers are encrypted using AES-GCM 256-bit encryption. Staff supervisors only see the masked last 4 digits (e.g., •••• •••• 1234). Only the verified company owner can reveal the full 12 digits.",
          },
        },
        {
          "@type": "Question",
          name: "Can I print receipts or share them on WhatsApp?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Every recorded payment (Cash, UPI, or Bank) generates an instant, uniquely numbered digital receipt that can be shared to workers or clients via WhatsApp in one tap, or printed via Bluetooth thermal printers or standard paper printers.",
          },
        },
        {
          "@type": "Question",
          name: "How does BhaiBiz manage labour camps and accommodations?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "BhaiBiz includes dedicated accommodations management. Contractors can track multiple camps, rented buildings, and rooms, monitor bed capacities, assign workers to specific rooms, and assign site operators to oversee each accommodation.",
          },
        },
        {
          "@type": "Question",
          name: "Do field supervisors need an email address to log in?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. BhaiBiz provides zero-friction staff provisioning. Company owners can create operator accounts with a direct username and password on the spot, eliminating email verification barriers for non-tech-savvy site supervisors.",
          },
        },
        {
          "@type": "Question",
          name: "Can I export attendance and commission reports to Excel?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. BhaiBiz includes 5 comprehensive real-time reports (Net Outstanding Due, Daily Attendance Log, Work Commission Earned, Payment Receipts Register, and Advance Loans & Repayments), all of which can be exported directly to formatted Excel (.xlsx) files or printed as PDF.",
          },
        },
        {
          "@type": "Question",
          name: "Does BhaiBiz support Malayalam (മലയാളം)?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. BhaiBiz has full native support for Malayalam (മലയാളം) as well as English. The entire app interface, labels, buttons, and navigation can be switched with one tap.",
          },
        },
      ],
    },
  ],
};

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-1.984 1.422-.516.078-1.156.109-1.875-.125-.438-.141-.984-.328-1.688-.641-2.953-1.266-4.875-4.266-5.016-4.453-.141-.203-1.203-1.609-1.203-3.063 0-1.453.766-2.172 1.031-2.469.266-.297.578-.375.766-.375.188 0 .391 0 .563.016.172.016.406-.063.641.484.25.594.844 2.063.922 2.219.078.156.125.344.031.547-.094.203-.141.328-.281.5-.141.172-.297.391-.422.516-.141.141-.297.297-.125.594.172.297.766 1.266 1.641 2.047 1.125 1 2.078 1.313 2.375 1.453.297.141.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.141.266.109 1.719.813 2.016.953.297.141.484.219.563.344.078.125.078.734-.172 1.438z" />
    </svg>
  );
}

function Index() {
  const t = useT();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const whatsappUrl = `https://wa.me/91${SUPPORT_PHONE}?text=${encodeURIComponent(
    "Hi BhaiBiz, I want to know more about BhaiBiz for my labour business."
  )}`;

  const comparisonRows = [
    {
      feature: t("Marking Attendance"),
      paper: t("Takes time, hard to read, books tear or get lost"),
      excel: t("Need a laptop, awkward to use at work sites"),
      bhaibiz: t("2 taps per worker or mark a whole group on your phone"),
    },
    {
      feature: t("Commission Math"),
      paper: t("Easy to make mistakes, causes arguments"),
      excel: t("Formulas break whenever rates change"),
      bhaibiz: t("Adds up automatically using each worker's active rate"),
    },
    {
      feature: t("Payment Receipts"),
      paper: t("Handwritten slips get lost easily"),
      excel: t("Cannot make or send receipts"),
      bhaibiz: t("Send on WhatsApp or print on a pocket printer"),
    },
    {
      feature: t("Aadhaar Safety"),
      paper: t("Paper copies can be lost or stolen"),
      excel: t("Plain files can be copied or leaked"),
      bhaibiz: t("Locked safely; staff only see the last 4 digits"),
    },
    {
      feature: t("Camp & Rooms"),
      paper: t("Messy lists written on scrap paper"),
      excel: t("Separate sheets cause mix-ups and double booking"),
      bhaibiz: t("See every camp, room, bed count, and supervisor in one place"),
    },
    {
      feature: t("Staff Access"),
      paper: t("Anyone can erase or change pages"),
      excel: t("Hard to limit what staff can see or edit on mobile"),
      bhaibiz: t("Separate roles for Owner, Manager, Operator & Accountant"),
    },
    {
      feature: t("Monthly Accounts"),
      paper: t("Hours of adding numbers at month end"),
      excel: t("Takes time to build sheets and fix formulas"),
      bhaibiz: t("5 ready-made Excel and print reports in one tap"),
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground selection:bg-primary/15 selection:text-primary">
      {/* Schema.org Structured Data for Search Engines & AI Crawlers */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaGraph) }}
      />

      {/* Navigation Header */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex items-center gap-2 transition-opacity hover:opacity-90">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 64 64"
                  className="h-6 w-6"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M19 14 H35 C42 14 47 18 47 24 C47 28.5 43.5 32 38.5 33 C44.5 34.5 48 39 48 44.5 C48 51 42 55 35 55 H19 Z" fill="#ffffff" />
                  <path d="M27 21 H34 C37.5 21 40 22.8 40 25.5 C40 28.2 37.5 30 34 30 H27 Z" fill="#0d5f47" />
                  <path d="M27 38 H35 C38.5 38 41 40 41 43 C41 46 38.5 48 35 48 H27 Z" fill="#0d5f47" />
                  <circle cx="48" cy="48" r="9" fill="#f59e0b" />
                  <path d="M45 48 L47.5 50.5 L51.5 45.5" stroke="#043828" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </span>
              <div className="flex flex-col">
                <span className="font-[family-name:var(--font-display)] text-xl font-bold leading-none tracking-tight text-foreground">
                  BhaiBiz
                </span>
                <span className="hidden sm:block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Kerala & India
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground lg:flex">
            <a href="#features" className="transition-colors hover:text-foreground">
              {t("Features")}
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-foreground">
              {t("How it works")}
            </a>
            <a href="#accommodations" className="transition-colors hover:text-foreground">
              {t("Camp management")}
            </a>
            <a href="#security" className="transition-colors hover:text-foreground">
              {t("Security & Aadhaar")}
            </a>
            <a href="#comparison" className="transition-colors hover:text-foreground">
              {t("Comparison")}
            </a>
            <a href="#faq" className="transition-colors hover:text-foreground">
              {t("FAQ")}
            </a>
          </nav>

          {/* Header Action Controls */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageSelect className="h-9 w-28 sm:w-36 text-xs" />
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/auth">{t("Sign in")}</Link>
            </Button>
            <Button asChild size="sm" className="hidden sm:inline-flex shadow-sm">
              <Link to="/auth">{t("Start free")}</Link>
            </Button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground lg:hidden"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Collapse */}
        {mobileMenuOpen && (
          <div className="border-b border-border bg-card px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("Features")}
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("How it works")}
              </a>
              <a
                href="#accommodations"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("Camp management")}
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("Security & Aadhaar")}
              </a>
              <a
                href="#comparison"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("Comparison")}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                {t("FAQ")}
              </a>
              <div className="mt-2 pt-2 border-t border-border flex flex-wrap justify-between items-center gap-2">
                <Link to="/auth" className="text-sm font-semibold text-primary">
                  {t("Sign in to your account")} →
                </Link>
                <Button asChild size="sm" className="shadow-sm">
                  <Link to="/auth">{t("Start free")}</Link>
                </Button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-16 md:pt-20 md:pb-24">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(13,95,71,0.12),transparent)]" />
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-secondary/80 px-3.5 py-1 text-xs font-semibold text-secondary-foreground shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-accent-foreground" />
              <span>{t("Made for Labour Contractors in Kerala & India")}</span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              {t("Who worked today, what's due, who still owes.")}{" "}
              <span className="block text-primary">
                {t("Tracked in two taps.")}
              </span>
            </h1>

            <p className="mt-6 max-w-2xl mx-auto text-lg leading-relaxed text-muted-foreground sm:text-xl">
              {t(
                "A simple app to run your labour supply work from your phone. Mark daily attendance in two taps, let the app add up daily commissions, send WhatsApp receipts when you collect cash, keep Aadhaar cards locked safely, and track worker rooms — without losing a single rupee."
              )}
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-col sm:flex-row flex-wrap justify-center items-center gap-3 sm:gap-4">
              <Button
                asChild
                size="lg"
                className="h-auto min-h-12 w-full sm:w-auto whitespace-normal py-3 px-6 text-center text-base font-semibold shadow-md"
              >
                <Link to="/auth">
                  {t("Start free in 60 seconds")}
                  <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-auto min-h-12 w-full sm:w-auto whitespace-normal py-3 px-6 text-center text-base font-semibold bg-[#25D366] text-white hover:bg-[#1ebe5d] shadow-md"
              >
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon className="mr-2 h-4 w-4 shrink-0" />
                  {t("Chat on WhatsApp")}
                </a>
              </Button>
            </div>

            {/* Trust Badges */}
            <div className="mt-8 flex flex-wrap justify-center items-center gap-y-2.5 gap-x-6 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>{t("Safe & Locked Aadhaar Storage")}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>{t("Calendar Attendance View")}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>{t("Customized Reports")}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Stats & Trust Bar */}
        <section className="border-y border-border bg-card/60 py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:gap-8 text-center">
              <div>
                <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-primary sm:text-4xl">
                  ₹0
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Zero Lost Commission")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground/80 hidden sm:block">
                  {t("Every rupee counted automatically")}
                </p>
              </div>
              <div>
                <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-foreground sm:text-4xl">
                  2 Taps
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Two-Tap Attendance")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground/80 hidden sm:block">
                  {t("Mark one worker or a full group")}
                </p>
              </div>
              <div>
                <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-primary sm:text-4xl">
                  100%
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Private & Safe")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground/80 hidden sm:block">
                  {t("Aadhaar numbers stay locked")}
                </p>
              </div>
              <div>
                <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-foreground sm:text-4xl">
                  5
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("5 Ready Reports")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground/80 hidden sm:block">
                  {t("Download to Excel or print anytime")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Features Deep Dive */}
        <section id="features" className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <Badge variant="outline" className="text-primary border-primary/30">
                {t("Features")}
              </Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {t("Everything you need to manage your workers")}
              </h2>
              <p className="mt-4 text-base text-muted-foreground sm:text-lg">
                {t(
                  "From daily attendance and room tracking to safe Aadhaar storage and WhatsApp receipts, BhaiBiz replaces messy notebooks with simple tools."
                )}
              </p>
            </div>

            <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {/* Feature 1: Attendance */}
              <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CalendarCheck className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("Daily Attendance, Single or Full Group")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Mark each worker in two taps — Worked, Didn't work, or Pending. Mark a whole site or group together in seconds, and daily commission updates right away."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Rate changes apply from today — old days stay untouched")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Every change is saved with a note so nothing goes missing")}</span>
                  </li>
                </ul>
              </div>

              {/* Feature 2: Ledger & Dues */}
              <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Wallet className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("Automatic Commission & Balance Tracking")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Oldest unpaid days are cleared first when money comes in. Changing a worker's rate never messes up past calculations."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Earned − Paid ± Changes = Balance Due")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Keeps advance loans separate from daily commission")}</span>
                  </li>
                </ul>
              </div>

              {/* Feature 3: Receipts */}
              <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Receipt className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("Instant WhatsApp & Printed Receipts")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Note down Cash, UPI, or Bank payments. Send a clean numbered receipt on WhatsApp in one tap or print it on a small pocket printer."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Proper receipt numbers in order (BB-2026-0001)")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Works on WhatsApp and 58mm/80mm pocket printers")}</span>
                  </li>
                </ul>
              </div>

              {/* Feature 4: Aadhaar Vault */}
              <div id="security" className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("Safe & Locked Aadhaar Storage")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Aadhaar numbers are locked safely. Staff only see the last 4 digits (•••• •••• 1234) — only you, the owner, can view the full number."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Stops the same worker from being added twice")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Photos and ID cards stored safely inside the app")}</span>
                  </li>
                </ul>
              </div>

              {/* Feature 5: Camp Management */}
              <div id="accommodations" className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Home className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("Worker Camps & Room Tracking")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Keep track of camps, rented houses, and rooms across sites. See which beds are free, put workers in rooms, and assign a supervisor."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("See empty beds and full rooms at a glance")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Put a trusted supervisor in charge of each camp")}</span>
                  </li>
                </ul>
              </div>

              {/* Feature 6: Staff Accounts & Reports */}
              <div id="reports" className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <FileSpreadsheet className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-foreground">
                    {t("5 Ready-to-Download Excel Reports")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(
                      "Check who owes money, daily attendance, total commission, receipts, and advances — and download them to Excel in one tap."
                    )}
                  </p>
                </div>
                <ul className="mt-6 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("One-tap Excel (.xlsx) download or print")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{t("Add staff with just a username & password — no email needed")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="border-t border-border bg-muted/30 py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <Badge variant="outline" className="text-primary border-primary/30">
                {t("How it works")}
              </Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {t("Start using BhaiBiz in 3 easy steps")}
              </h2>
            </div>

            <div className="mt-16 grid gap-8 md:grid-cols-3">
              <div className="relative rounded-2xl border border-border bg-card p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg">
                  1
                </span>
                <h3 className="mt-4 text-lg font-bold text-foreground">
                  {t("1. Add Your Workers & Daily Rates")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(
                    "Add each worker, set their daily commission rate, and save their photo and Aadhaar card safely."
                  )}
                </p>
              </div>

              <div className="relative rounded-2xl border border-border bg-card p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg">
                  2
                </span>
                <h3 className="mt-4 text-lg font-bold text-foreground">
                  {t("2. Mark Attendance Daily in 2 Taps")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(
                    "You or your site supervisor can mark attendance on a phone in seconds. BhaiBiz adds up the commission right away."
                  )}
                </p>
              </div>

              <div className="relative rounded-2xl border border-border bg-card p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg">
                  3
                </span>
                <h3 className="mt-4 text-lg font-bold text-foreground">
                  {t("3. Collect Money, Send Receipts & Download")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(
                    "Note down payments, send WhatsApp receipts to workers, and download clean Excel sheets whenever you need."
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Comparison Matrix Table */}
        <section id="comparison" className="py-20 lg:py-28 border-t border-border">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <Badge variant="outline" className="text-primary border-primary/30">
                {t("Comparison")}
              </Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {t("Why labour contractors choose BhaiBiz")}
              </h2>
              <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                {t("See how BhaiBiz compares to paper notebooks and Excel")}
              </p>
            </div>

            {/* Mobile Comparison Cards */}
            <div className="mt-10 space-y-4 md:hidden">
              {comparisonRows.map((row) => (
                <div
                  key={row.feature}
                  className="rounded-2xl border border-border bg-card p-4 shadow-xs"
                >
                  <h3 className="text-base font-bold text-foreground">
                    {row.feature}
                  </h3>
                  <div className="mt-3 space-y-2.5 text-sm">
                    <div className="rounded-xl bg-primary/10 p-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-primary">
                        BhaiBiz
                      </p>
                      <p className="mt-1 flex items-start gap-2 font-semibold text-primary">
                        <Check className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{row.bhaibiz}</span>
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted/40 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {t("Paper Notebooks")}
                      </p>
                      <p className="mt-1 flex items-start gap-2 text-muted-foreground">
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                        <span>{row.paper}</span>
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted/40 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {t("Excel Spreadsheets")}
                      </p>
                      <p className="mt-1 text-muted-foreground">{row.excel}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Comparison Table */}
            <div className="mt-12 hidden overflow-x-auto rounded-2xl border border-border bg-card shadow-xs md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                    <th className="p-4 sm:p-5">{t("Features")}</th>
                    <th className="p-4 sm:p-5 text-muted-foreground/80">{t("Paper Notebooks")}</th>
                    <th className="p-4 sm:p-5 text-muted-foreground/80">{t("Excel Spreadsheets")}</th>
                    <th className="p-4 sm:p-5 bg-primary/10 text-primary font-bold">BhaiBiz</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {comparisonRows.map((row) => (
                    <tr key={row.feature}>
                      <td className="p-4 sm:p-5 font-medium text-foreground">{row.feature}</td>
                      <td className="p-4 sm:p-5 text-muted-foreground">
                        <div className="flex items-start gap-1.5">
                          <X className="mt-0.5 h-4 w-4 text-destructive shrink-0" />
                          <span>{row.paper}</span>
                        </div>
                      </td>
                      <td className="p-4 sm:p-5 text-muted-foreground">
                        {row.excel}
                      </td>
                      <td className="p-4 sm:p-5 bg-primary/5 font-semibold text-primary">
                        {row.bhaibiz}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ Accordion Section */}
        <section id="faq" className="border-t border-border py-20 lg:py-28">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <Badge variant="outline" className="text-primary border-primary/30">
                {t("FAQ")}
              </Badge>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {t("Frequently Asked Questions")}
              </h2>
            </div>

            <div className="mt-12">
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("What is BhaiBiz and who is it for?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "BhaiBiz is a simple phone and computer app made for labour contractors, manpower suppliers, and camp managers in Kerala and across India. It helps you mark daily attendance, calculate commissions, track cash and UPI payments, manage worker rooms, and keep Aadhaar details safe."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-2">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("How does BhaiBiz calculate worker commission?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "Whenever you or your supervisor mark a worker as 'Worked' for a day, BhaiBiz checks their rate for that day and adds it to their account automatically. If you change a worker's rate later, older days stay exactly as they were."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-3">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("Can site supervisors see full 12-digit Aadhaar numbers?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "No. Aadhaar numbers are locked and hidden for privacy. Site staff only see the last 4 digits (like •••• •••• 1234). Only the company owner can view the full 12 digits."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-4">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("Can I print receipts or send them on WhatsApp?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "Yes. Every time you record a Cash, UPI, or Bank payment, BhaiBiz creates a numbered receipt (like BB-2026-0001). You can send it on WhatsApp in one tap or print it using a Bluetooth pocket printer or normal printer."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-5">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("How does BhaiBiz handle worker camps and rooms?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "You can add your camps, rented houses, and rooms in the app, see how many beds are free, assign workers to their rooms, and put a supervisor in charge of each place."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-6">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("Do my site supervisors need an email ID to log in?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "No. You can create a login for your staff right away using just a simple username and password. They don't need an email address or any verification link to start marking attendance."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-7">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("Can I download my attendance and money records to Excel?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "Yes. BhaiBiz gives you 5 ready-to-use reports: Balance Due, Daily Attendance, Commission Earned, Payment Receipts, and Advance Loans. You can download any of them as an Excel (.xlsx) file or print them as a PDF anytime."
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-8">
                  <AccordionTrigger className="text-left font-semibold text-foreground">
                    {t("Does BhaiBiz work in Malayalam (മലയാളം)?")}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                    {t(
                      "Yes! BhaiBiz works in both Malayalam (മലയാളം) and English. You can switch languages anytime with one tap at the top of the screen."
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        </section>

        {/* High-Conversion Final CTA */}
        <section className="relative overflow-hidden bg-primary py-16 sm:py-24 text-primary-foreground">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_120%,rgba(255,255,255,0.15),transparent)]" />
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              {t("Ready to run your labour supply business with confidence?")}
            </h2>
            <p className="mt-4 text-base sm:text-lg text-primary-foreground/90 max-w-2xl mx-auto">
              {t("Join labour contractors across Kerala and India who use BhaiBiz every day.")}
            </p>
            <div className="mt-8 flex flex-col sm:flex-row flex-wrap justify-center gap-3 sm:gap-4">
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="h-auto min-h-12 w-full sm:w-auto whitespace-normal py-3 px-6 sm:px-8 text-center text-base font-bold shadow-lg"
              >
                <Link to="/auth">
                  {t("Start free in 60 seconds")}
                  <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-auto min-h-12 w-full sm:w-auto whitespace-normal py-3 px-6 sm:px-8 text-center text-base font-bold bg-[#25D366] text-white hover:bg-[#1ebe5d] shadow-lg"
              >
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon className="mr-2 h-4 w-4 shrink-0" />
                  {t("Chat on WhatsApp")}
                </a>
              </Button>
            </div>
            <p className="mt-4 text-xs text-primary-foreground/75">
              {t("Free Trial • No Card Needed • Ready in 1 Minute")}
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-12 text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-xs">
                  B
                </span>
                <span className="font-[family-name:var(--font-display)] text-lg font-bold text-foreground">
                  BhaiBiz
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed">
                {t("A simple daily attendance and commission book for labour contractors and camp managers.")}
              </p>
              <div className="mt-4 flex items-center gap-2">
                <LanguageSelect className="h-8 text-xs w-28" />
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {t("Features")}
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li><a href="#features" className="hover:text-foreground">{t("Daily attendance")}</a></li>
                <li><a href="#features" className="hover:text-foreground">{t("Automatic Commission")}</a></li>
                <li><a href="#features" className="hover:text-foreground">{t("WhatsApp Receipts")}</a></li>
                <li><a href="#security" className="hover:text-foreground">{t("Safe Aadhaar")}</a></li>
                <li><a href="#accommodations" className="hover:text-foreground">{t("Camp Rooms")}</a></li>
                <li><a href="#reports" className="hover:text-foreground">{t("Excel Reports")}</a></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {t("Safety & Help")}
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li><a href="#security" className="hover:text-foreground">{t("Safe Aadhaar")}</a></li>
                <li><a href="#security" className="hover:text-foreground">{t("Private Data")}</a></li>
                <li><a href="#comparison" className="hover:text-foreground">{t("Why BhaiBiz")}</a></li>
                <li><a href="#faq" className="hover:text-foreground">{t("Common Questions")}</a></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {t("Get Started")}
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li><Link to="/auth" className="hover:text-foreground">{t("Sign in")}</Link></li>
                <li><Link to="/auth" className="hover:text-foreground">{t("Create account")}</Link></li>
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#15803d] dark:text-[#4ade80] font-medium hover:underline"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                    {t("WhatsApp Support")} (+91 {SUPPORT_PHONE})
                  </a>
                </li>
                <li><a href="mailto:support@bhaibiz.com" className="hover:text-foreground">support@bhaibiz.com</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
            <p>© {new Date().getFullYear()} BhaiBiz. All rights reserved.</p>
            <p className="text-muted-foreground/80">
              {t("Made for labour contractors in Kerala & across India.")}
            </p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Action Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("Chat on WhatsApp")}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-105 hover:bg-[#1ebe5d] focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2"
      >
        <WhatsAppIcon className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline">{t("Chat on WhatsApp")}</span>
      </a>
    </div>
  );
}
