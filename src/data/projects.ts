/**
 * Projects & Open Source Registry (`src/data/projects.ts`)
 *
 * Single source of truth for the `/projects/` hub page and its Schema.org
 * `CollectionPage` / `ItemList` structured data graph.
 */

export type ProjectGroupId = 'platforms' | 'astro' | 'cloud' | 'cli';

export interface ProjectLink {
  label: string;
  href: string;
  kind?: 'primary' | 'npm' | 'terraform' | 'github' | 'gitlab' | 'marketplace' | 'internal';
}

export interface ProjectArticleRef {
  title: string;
  href: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  group: ProjectGroupId;
  /** Whether the title represents a package/CLI/module name rendered in monospace */
  monospaceTitle?: boolean;
  /** Short status or distribution badge displayed alongside the title */
  badge: string;
  /** Primary schema type emitted in JSON-LD */
  schemaType: 'WebSite' | 'SoftwareSourceCode';
  /** Optional code repository URL for SoftwareSourceCode JSON-LD */
  codeRepository?: string;
  /** Optional runtime/language tag for SoftwareSourceCode JSON-LD */
  programmingLanguage?: string;
  description: string;
  tech: string[];
  links: ProjectLink[];
  relatedArticles?: ProjectArticleRef[];
}

export interface ProjectGroup {
  id: ProjectGroupId;
  title: string;
  subtitle: string;
  badge: string;
  items: ProjectItem[];
}

export const PROJECT_GROUPS: ProjectGroup[] = [
  {
    id: 'platforms',
    title: 'Featured Platforms & Sites',
    subtitle:
      'Production-ready static web platforms, documentation portals, and zero-SSR edge architectures.',
    badge: 'Live Platforms',
    items: [
      {
        id: 'the-navigator',
        name: 'The Navigator',
        group: 'platforms',
        monospaceTitle: false,
        badge: 'Open-Source Theme',
        schemaType: 'SoftwareSourceCode',
        codeRepository: 'https://github.com/example/the-navigator',
        programmingLanguage: 'TypeScript',
        description:
          'Modular Astro 7 + Tailwind CSS v4 static publishing theme featuring dynamic Satori OG cards, build-time technical acronym tooltips, a searchable glossary, living CV tag taxonomy, and justified WebP photography galleries.',
        tech: ['Astro 7', 'Tailwind CSS v4', 'TypeScript', 'Satori', 'Terraform'],
        links: [
          { label: 'Live Demo', href: 'https://example.com/', kind: 'primary' },
          { label: 'GitHub', href: 'https://github.com/example/the-navigator', kind: 'github' },
          { label: 'GitLab', href: 'https://gitlab.com/example/the-navigator', kind: 'gitlab' },
        ],
        relatedArticles: [
          {
            title: 'Part 1 — Customizing This Astro Theme: Identity, Feature Toggles, and Content',
            href: '/blog/2026-11-03-part-1-customizing-this-astro-theme/',
          },
          {
            title: 'Part 3 — Automated CI/CD Pipelines, Starter Dry-Run Mode & Deploying to Any Static Host',
            href: '/blog/2026-11-03-part-3-ci-cd-pipelines-dry-run-mode-and-static-hosting/',
          },
        ],
      },
      {
        id: 'edge-media-atlas',
        name: 'Edge Media Atlas',
        group: 'platforms',
        monospaceTitle: false,
        badge: 'Showcase',
        schemaType: 'WebSite',
        description:
          'Static photography and field-note publishing showcase built around build-time WebP optimization, justified gallery layouts, and zero-backend CDN caching.',
        tech: ['Astro', 'Sharp', 'WebP', 'CloudFront', 'Static CDN'],
        links: [
          { label: 'Photography Gallery', href: '/photography/', kind: 'primary' },
          { label: 'Technical Glossary', href: '/glossary/', kind: 'internal' },
        ],
        relatedArticles: [
          {
            title: 'Why Zero-SSR Static Architecture Still Wins at the Global Edge',
            href: '/blog/2026-10-28-designing-zero-ssr-edge-architectures/',
          },
        ],
      },
    ],
  },
  {
    id: 'cloud',
    title: 'Cloud Infrastructure & CI/CD',
    subtitle:
      'Reusable Terraform stacks and edge deployment scripts for multi-region static hosting.',
    badge: 'Infrastructure',
    items: [
      {
        id: 'terraform-aws-mrap-cdn',
        name: 'terraform-aws-mrap-cdn',
        group: 'cloud',
        monospaceTitle: true,
        badge: 'Terraform Module',
        schemaType: 'SoftwareSourceCode',
        codeRepository: 'https://github.com/example/terraform-aws-mrap-cdn',
        programmingLanguage: 'HCL',
        description:
          'Terraform 1.10+ infrastructure blueprint provisioning replicated S3 origin buckets, an AWS S3 Multi-Region Access Point (MRAP), CloudFront SigV4a Origin Access Control (OAC), ACM certificates, and Route 53 records.',
        tech: ['Terraform', 'AWS S3', 'MRAP', 'CloudFront', 'SigV4a OAC'],
        links: [
          {
            label: 'Terraform Registry',
            href: 'https://registry.terraform.io/modules/example/mrap-cdn/aws',
            kind: 'terraform',
          },
          {
            label: 'GitHub',
            href: 'https://github.com/example/terraform-aws-mrap-cdn',
            kind: 'github',
          },
        ],
        relatedArticles: [
          {
            title: 'Part 2 (Optional) — Provisioning the Multi-Region AWS Stack with Terraform (GitLab CI, GitHub Actions & Local CLI)',
            href: '/blog/2026-11-03-part-2-provisioning-aws-mrap-cloudfront-terraform-gitlab-ci/',
          },
        ],
      },
      {
        id: 's3-delta-edge-sync',
        name: 's3-delta-edge-sync',
        group: 'cloud',
        monospaceTitle: true,
        badge: 'CI/CD Pipeline',
        schemaType: 'SoftwareSourceCode',
        codeRepository: 'https://github.com/example/s3-delta-edge-sync',
        programmingLanguage: 'Shell',
        description:
          'Deterministic static site deployment pipeline with dry-run starter mode, ETag delta synchronization, tiered immutable/HTML Cache-Control headers, and targeted CloudFront invalidations.',
        tech: ['Bash', 'AWS CLI', 'GitLab CI', 'GitHub Actions', 'Cache-Control'],
        links: [
          {
            label: 'GitHub',
            href: 'https://github.com/example/s3-delta-edge-sync',
            kind: 'github',
          },
          {
            label: 'GitLab',
            href: 'https://gitlab.com/example/s3-delta-edge-sync',
            kind: 'gitlab',
          },
        ],
        relatedArticles: [
          {
            title: 'Part 3 — Automated CI/CD Pipelines, Starter Dry-Run Mode & Deploying to Any Static Host',
            href: '/blog/2026-11-03-part-3-ci-cd-pipelines-dry-run-mode-and-static-hosting/',
          },
        ],
      },
    ],
  },
  {
    id: 'astro',
    title: 'Static Web & Publishing Tooling',
    subtitle:
      'Build-time Markdown plugins, semantic glossary indexers, and automated Open Graph card generators.',
    badge: 'Open-Source Packages',
    items: [
      {
        id: 'rehype-tech-tooltips',
        name: 'rehype-tech-tooltips',
        group: 'astro',
        monospaceTitle: true,
        badge: 'npm Package',
        schemaType: 'SoftwareSourceCode',
        codeRepository: 'https://github.com/example/rehype-tech-tooltips',
        programmingLanguage: 'TypeScript',
        description:
          'Rehype AST plugin that automatically enriches technical acronyms and `<abbr>` elements in Markdown prose with accessible hover/focus definitions and cross-links to the site glossary.',
        tech: ['TypeScript', 'Rehype', 'Unified', 'HTML AST', 'A11y'],
        links: [
          {
            label: 'npm',
            href: 'https://www.npmjs.com/package/rehype-tech-tooltips',
            kind: 'npm',
          },
          {
            label: 'Live Glossary',
            href: '/glossary/',
            kind: 'internal',
          },
          {
            label: 'GitHub',
            href: 'https://github.com/example/rehype-tech-tooltips',
            kind: 'github',
          },
        ],
        relatedArticles: [
          {
            title: 'Part 1 — Customizing This Astro Theme: Identity, Feature Toggles, and Content',
            href: '/blog/2026-11-03-part-1-customizing-this-astro-theme/',
          },
        ],
      },
      {
        id: 'satori-og-kit',
        name: 'satori-og-kit',
        group: 'astro',
        monospaceTitle: true,
        badge: 'Build Utility',
        schemaType: 'SoftwareSourceCode',
        codeRepository: 'https://github.com/example/satori-og-kit',
        programmingLanguage: 'TypeScript',
        description:
          'Zero-browser 1200x630 Open Graph social card generator combining Satori, Resvg, and Sharp with cached WOFF font buffers to emit crisp JPEG previews at static build time.',
        tech: ['TypeScript', 'Satori', 'Resvg', 'Sharp', 'Open Graph'],
        links: [
          {
            label: 'GitHub',
            href: 'https://github.com/example/satori-og-kit',
            kind: 'github',
          },
          {
            label: 'Example Output',
            href: 'https://example.com/og/projects.jpg',
            kind: 'primary',
          },
        ],
        relatedArticles: [
          {
            title: 'Why Zero-SSR Static Architecture Still Wins at the Global Edge',
            href: '/blog/2026-10-28-designing-zero-ssr-edge-architectures/',
          },
        ],
      },
    ],
  },
];

export const ALL_PROJECTS: ProjectItem[] = PROJECT_GROUPS.flatMap((group) => group.items);
