export interface NavLink {
  label: string;
  href: string;
}

export const SITE = {
  author: 'Taylor',
  title: 'Taylor — roons.dev',
  shortTitle: 'Taylor',
  description:
    'Interactive science visualisations, small browser games, self-hosting notes, and software projects from Perth, WA.',
  location: 'Perth, WA',
  navLinks: [
    { label: 'Projects', href: '/projects' },
    { label: 'Blog', href: '/blog' },
    { label: 'Off the Clock', href: '/off-the-clock' },
    { label: 'Homelab', href: '/homelab' },
    { label: 'About', href: '/about' },
  ] satisfies NavLink[],
  social: {
    github: 'https://github.com/ScreamxWorks',
    linkedin: 'https://www.linkedin.com/in/taylor-rooney/',
    rss: '/rss.xml',
  },
} as const;
