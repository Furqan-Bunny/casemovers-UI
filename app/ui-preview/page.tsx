'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowUpRight, LayoutDashboard, Stethoscope, Users, Briefcase, Scale, Building2, UserCheck, KeyRound, Palette } from 'lucide-react';
import { siteMap } from './_mock/nav';
import { ROLE_PERSON, type PreviewRole } from './_mock/data';

const ROLE_ICON: Record<string, any> = {
  admin: LayoutDashboard,
  medical: Stethoscope,
  internal: Users,
  provider: UserCheck,
  'non-provider': Briefcase,
  attorney: Scale,
  'company-admin': Building2,
};

export default function PreviewHome() {
  const map = siteMap();
  return (
    <div className="min-h-screen bg-background">
      <div className="bg-ink-900 text-white">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="mb-8 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white">
              <Image src="/brand/mark.png" alt="" width={24} height={30} />
            </span>
            <Image src="/brand/wordmark-on-dark.png" alt="CaseMovers" width={110} height={42} />
          </div>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-[-0.02em]">New portal design, every page</h1>
          <p className="mt-3 max-w-2xl text-ink-100">
            Click through the whole portal as any role. Everything here is sample data: nothing is saved and no real patient
            information is shown. Note what to keep or change on each page and we will adjust it.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {map
              .filter(g => g.role)
              .map(g => {
                const Icon = ROLE_ICON[g.role!];
                return (
                  <Link
                    key={g.role}
                    href={`/ui-preview/${g.role}`}
                    className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-sm font-medium transition-colors hover:bg-white/[0.12]"
                  >
                    <Icon className="h-4 w-4 text-secondary-300" />
                    {g.group}
                  </Link>
                );
              })}
            <Link href="/ui-preview/auth/signin" className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-sm font-medium hover:bg-white/[0.12]">
              <KeyRound className="h-4 w-4 text-secondary-300" /> Sign in
            </Link>
            <Link href="/ui-preview/kit" className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-sm font-medium hover:bg-white/[0.12]">
              <Palette className="h-4 w-4 text-secondary-300" /> Component kit
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-10">
        <h2 className="mb-1 text-lg font-semibold">All pages</h2>
        <p className="mb-6 text-sm text-muted-foreground">Grouped by who sees them. Each role has its own sidebar once you open a page.</p>
        <div className="columns-1 gap-5 md:columns-2 lg:columns-3">
          {map.map((g, gi) => (
            <motion.section
              key={g.group}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: gi * 0.04, duration: 0.25 }}
              className="mb-5 break-inside-avoid rounded-xl border bg-card shadow-surface"
            >
              <div className="border-b px-4 py-3">
                <p className="text-sm font-semibold">{g.group}</p>
                {g.role && <p className="text-xs text-muted-foreground">Signed in as {ROLE_PERSON[g.role as PreviewRole].name}</p>}
              </div>
              <ul className="p-1.5">
                {g.pages.map(p => (
                  <li key={p.href}>
                    <Link href={p.href} className="group flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-slate-700 transition-colors hover:bg-accent hover:text-foreground">
                      <span>{p.name}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.section>
          ))}
        </div>
      </div>
    </div>
  );
}
