export interface NavLink {
  label: string;
  href: string;
}

export const SITE = {
  author: 'Taylor',
  title: 'Taylor — Digital Workshop',
  shortTitle: 'Taylor',
  description:
    'Local-first software, deterministic AI workflows, Proxmox homelab notes, and life off the clock in Western Australia and New Zealand.',
  location: 'Perth, WA',
  heroEyebrow: 'Digital workshop · Perth, WA',
  statusLine: 'Self-hosted on Proxmox · Static Astro + Caddy · Perth, WA',
  navLinks: [
    { label: 'Projects', href: '/projects' },
    { label: 'Blog', href: '/blog' },
    { label: 'Off the Clock', href: '/off-the-clock' },
    { label: 'Homelab', href: '/homelab' },
    { label: 'About', href: '/about' },
  ] satisfies NavLink[],
  social: {
    // Update with your real profile URLs before pushing live
    github: 'https://github.com/ScreamxWorks',
    linkedin: 'https://www.linkedin.com/in/taylor-rooney/',
    rss: '/rss.xml',
  },
} as const;
