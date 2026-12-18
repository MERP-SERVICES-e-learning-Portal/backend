import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface SiteConfigPayload {
  promo: {
    enabled: boolean;
    badge: string;
    message: string;
    ctaLabel: string;
    ctaHref: string;
  };
  hero: {
    eyebrow: string;
    quickSearchTopics: string[];
    disciplines: Array<{
      label: string;
      badge: string;
      outcome: string;
      description: string;
      courseId?: string;
    }>;
  };
  merp500: {
    eyebrow: string;
    headlinePrefix: string;
    headlineAccent: string;
    headlineSuffix: string;
    description: string;
    ctaLabel: string;
    sprintWeeks: Array<{
      id: string;
      label: string;
      title: string;
      detail: string;
      deliverable: string;
    }>;
  };
  testimonials: Array<{
    name: string;
    role: string;
    track: string;
    quote: string;
  }>;
  faqs: Array<{
    question: string;
    answer: string;
  }>;
  sections: {
    showPromoBanner: boolean;
    showToolsStrip: boolean;
    showMerp500Band: boolean;
    showTeamsSection: boolean;
    showAlumniSection: boolean;
    showFaqSection: boolean;
  };
}

export const DEFAULT_SITE_CONFIG: SiteConfigPayload = {
  promo: {
    enabled: true,
    badge: 'MERP 500',
    message: 'Early cohort applications are open—lock in 20% tuition scholarship on design & engineering tracks.',
    ctaLabel: 'Claim Offer',
    ctaHref: '/merp500',
  },
  hero: {
    eyebrow: 'MERP Design & Engineering Academy',
    quickSearchTopics: ['UI/UX Design', 'React', 'Brand Design', 'Backend'],
    disciplines: [
      {
        label: 'Product Design',
        badge: '6 Modules · Figma Systems',
        outcome: 'Ship 3 end-to-end product case studies',
        description:
          'Go from user research and scalable Figma design systems to interactive prototypes—reviewed weekly by senior product designers.',
      },
      {
        label: 'Software Engineering',
        badge: '8 Modules · React & TypeScript',
        outcome: 'Deploy production full-stack web apps',
        description:
          'Architect type-safe React, TypeScript, and Node.js applications from first principles to production—backed by weekly code reviews.',
      },
      {
        label: 'Brand Systems',
        badge: '6 Modules · Visual Identity',
        outcome: 'Deliver commercial brand guidelines',
        description:
          'Craft memorable visual identities, editorial typography, and commercial campaign systems that help modern brands stand out.',
      },
    ],
  },
  merp500: {
    eyebrow: 'MERP 500 Initiative',
    headlinePrefix: 'Training 500 builders through',
    headlineAccent: '4-week',
    headlineSuffix: 'intensive sprints.',
    description:
      'An accelerated cohort built to take committed learners from fundamentals to portfolio-ready execution alongside practicing mentors.',
    ctaLabel: 'Apply for MERP 500',
    sprintWeeks: [
      {
        id: 'week-1',
        label: 'Week 01',
        title: 'Foundations & Architecture',
        detail: 'Core mental models, studio tooling setup, and your first scoped project brief.',
        deliverable: 'Project brief & initial system architecture',
      },
      {
        id: 'week-2',
        label: 'Week 02',
        title: 'Deep Studio Execution',
        detail: 'Hands-on sprints building real interfaces, backend APIs, or brand systems.',
        deliverable: 'Working prototype or live feature branch',
      },
      {
        id: 'week-3',
        label: 'Week 03',
        title: 'Mentor Critique & Polish',
        detail: 'Direct feedback from senior practitioners—refining UX, code quality, and edge cases.',
        deliverable: 'Reviewed & production-hardened build',
      },
      {
        id: 'week-4',
        label: 'Week 04',
        title: 'Capstone & Credential',
        detail: 'Final studio demo day and an employer-verifiable completion certificate.',
        deliverable: 'Published case study & verified credential',
      },
    ],
  },
  testimonials: [
    {
      name: 'Collins Nweke',
      role: 'Product Designer',
      track: 'UI/UX Product Design',
      quote:
        'Every unit ended with a real design critique from senior practitioners. I walked out with three polished product case studies that got me hired.',
    },
    {
      name: 'Emmanuella Adeyemi',
      role: 'Brand & Visual Designer',
      track: 'Brand & Graphics Design',
      quote:
        'Before MERP Academy my workflow was scattered. Weekly mentor feedback gave me the structure and confidence to take on commercial brand retainers.',
    },
    {
      name: 'Oreoluwa Balogun',
      role: 'Frontend Engineer',
      track: 'Frontend Web Engineering',
      quote:
        'Code reviews on real pull requests changed how I think about TypeScript, accessibility, and clean component architecture.',
    },
  ],
  faqs: [
    {
      question: 'What makes MERP Academy different from self-paced video platforms?',
      answer:
        'Every track pairs structured weekly studio briefs with live mentor critiques and rubric-graded deliverables—so you graduate with verified work rather than passive watch hours.',
    },
    {
      question: 'Can I preview a course before paying full tuition?',
      answer:
        'Yes. Selected career tracks unlock the first two foundational modules free of charge so you can experience our curriculum and studio workflow before committing.',
    },
    {
      question: 'How do employers verify MERP Academy certificates?',
      answer:
        'Every graduate receives a unique cryptographic verification hash that employers and clients can validate instantly on our public Verification Portal.',
    },
    {
      question: 'What payment methods are supported?',
      answer:
        'Our Payment Portal supports cards, instant bank transfers, and authorized payment gateways such as Paystack, as well as corporate invoicing for team training.',
    },
  ],
  sections: {
    showPromoBanner: true,
    showToolsStrip: true,
    showMerp500Band: true,
    showTeamsSection: true,
    showAlumniSection: true,
    showFaqSection: true,
  },
};

@Injectable()
export class SiteCmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async resolveOrganizationId(orgSlug = 'merp-academy'): Promise<string> {
    const org = await this.prisma.organization.findFirst({
      where: { slug: orgSlug, isActive: true },
      select: { id: true },
    });
    if (org) return org.id;

    const fallback = await this.prisma.organization.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!fallback) throw new NotFoundException('Active organization not found');
    return fallback.id;
  }

  private mapConfigRow(row: {
    promoJson: Prisma.JsonValue;
    heroJson: Prisma.JsonValue;
    merp500Json: Prisma.JsonValue;
    testimonialsJson: Prisma.JsonValue;
    faqsJson: Prisma.JsonValue;
    sectionsJson: Prisma.JsonValue;
    version: number;
    updatedAt: Date;
  }) {
    return {
      promo: (row.promoJson as SiteConfigPayload['promo']) ?? DEFAULT_SITE_CONFIG.promo,
      hero: (row.heroJson as SiteConfigPayload['hero']) ?? DEFAULT_SITE_CONFIG.hero,
      merp500: (row.merp500Json as SiteConfigPayload['merp500']) ?? DEFAULT_SITE_CONFIG.merp500,
      testimonials:
        (row.testimonialsJson as SiteConfigPayload['testimonials']) ?? DEFAULT_SITE_CONFIG.testimonials,
      faqs: (row.faqsJson as SiteConfigPayload['faqs']) ?? DEFAULT_SITE_CONFIG.faqs,
      sections: (row.sectionsJson as SiteConfigPayload['sections']) ?? DEFAULT_SITE_CONFIG.sections,
      version: row.version,
      updatedAt: row.updatedAt,
    };
  }

  async getOrCreateSiteConfig(organizationId: string) {
    const existing = await this.prisma.siteConfiguration.findUnique({
      where: { organizationId },
    });
    if (existing) return this.mapConfigRow(existing);

    const created = await this.prisma.siteConfiguration.create({
      data: {
        organizationId,
        promoJson: DEFAULT_SITE_CONFIG.promo as unknown as Prisma.InputJsonValue,
        heroJson: DEFAULT_SITE_CONFIG.hero as unknown as Prisma.InputJsonValue,
        merp500Json: DEFAULT_SITE_CONFIG.merp500 as unknown as Prisma.InputJsonValue,
        testimonialsJson: DEFAULT_SITE_CONFIG.testimonials as unknown as Prisma.InputJsonValue,
        faqsJson: DEFAULT_SITE_CONFIG.faqs as unknown as Prisma.InputJsonValue,
        sectionsJson: DEFAULT_SITE_CONFIG.sections as unknown as Prisma.InputJsonValue,
      },
    });
    return this.mapConfigRow(created);
  }

  async updateSiteConfig(
    organizationId: string,
    actorId: string,
    patch: Partial<SiteConfigPayload>,
  ) {
    const current = await this.getOrCreateSiteConfig(organizationId);
    const updated = await this.prisma.siteConfiguration.update({
      where: { organizationId },
      data: {
        promoJson: (patch.promo ?? current.promo) as unknown as Prisma.InputJsonValue,
        heroJson: (patch.hero ?? current.hero) as unknown as Prisma.InputJsonValue,
        merp500Json: (patch.merp500 ?? current.merp500) as unknown as Prisma.InputJsonValue,
        testimonialsJson: (patch.testimonials ?? current.testimonials) as unknown as Prisma.InputJsonValue,
        faqsJson: (patch.faqs ?? current.faqs) as unknown as Prisma.InputJsonValue,
        sectionsJson: (patch.sections ?? current.sections) as unknown as Prisma.InputJsonValue,
        version: { increment: 1 },
        updatedById: actorId,
      },
    });

    await this.audit.log({
      organizationId,
      actorUserId: actorId,
      action: 'web_studio.config_updated',
      resourceType: 'SiteConfiguration',
      resourceId: updated.id,
      metadata: {
        version: updated.version,
        updatedSections: Object.keys(patch),
      },
    });

    return this.mapConfigRow(updated);
  }

  async subscribeNewsletter(
    organizationId: string,
    email: string,
    interest = 'General',
    source = 'FOOTER',
  ) {
    const normalized = email.trim().toLowerCase();
    const subscriber = await this.prisma.newsletterSubscriber.upsert({
      where: { organizationId_email: { organizationId, email: normalized } },
      update: { interest, source, status: 'ACTIVE' },
      create: { organizationId, email: normalized, interest, source, status: 'ACTIVE' },
    });
    return {
      id: subscriber.id,
      email: subscriber.email,
      interest: subscriber.interest,
      status: subscriber.status,
    };
  }

  async listSubscribers(organizationId: string, page = 1, limit = 25, q?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.NewsletterSubscriberWhereInput = {
      organizationId,
      ...(q?.trim()
        ? {
            OR: [
              { email: { contains: q.trim(), mode: 'insensitive' } },
              { interest: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.newsletterSubscriber.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.newsletterSubscriber.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async createSupportSession(
    organizationId: string,
    dto: { name: string; email: string; topic: string; message: string; source?: string },
  ) {
    const ticketNumber = `MERP-${Math.floor(100000 + Math.random() * 900000)}`;
    const session = await this.prisma.supportSession.create({
      data: {
        organizationId,
        ticketNumber,
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        topic: dto.topic.trim(),
        source: dto.source ?? 'CHAT_WIDGET',
        status: 'QUEUED',
        messages: {
          create: {
            sender: 'USER',
            senderName: dto.name.trim(),
            text: dto.message.trim(),
          },
        },
      },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    return {
      id: session.id,
      ticketNumber: session.ticketNumber,
      status: session.status,
      messages: session.messages,
    };
  }

  async listSessionMessages(sessionId: string) {
    const session = await this.prisma.supportSession.findUnique({
      where: { id: sessionId },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Support session not found');

    return this.prisma.supportMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addUserMessage(sessionId: string, text: string) {
    const session = await this.prisma.supportSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('Support session not found');

    const [msg] = await this.prisma.$transaction([
      this.prisma.supportMessage.create({
        data: {
          sessionId,
          sender: 'USER',
          senderName: session.name,
          text: text.trim(),
        },
      }),
      this.prisma.supportSession.update({
        where: { id: sessionId },
        data: { updatedAt: new Date(), status: session.status === 'RESOLVED' ? 'QUEUED' : session.status },
      }),
    ]);
    return msg;
  }

  async listAdminSupportSessions(organizationId: string, status?: string, page = 1, limit = 25) {
    const skip = (page - 1) * limit;
    const where: Prisma.SupportSessionWhereInput = {
      organizationId,
      ...(status ? { status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.supportSession.findMany({
        where,
        include: {
          messages: { orderBy: { createdAt: 'desc' }, take: 1 },
          _count: { select: { messages: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.supportSession.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async replyToSupportSession(
    organizationId: string,
    sessionId: string,
    actorId: string,
    actorName: string,
    text: string,
  ) {
    const session = await this.prisma.supportSession.findFirst({
      where: { id: sessionId, organizationId },
    });
    if (!session) throw new NotFoundException('Support session not found');

    const [msg] = await this.prisma.$transaction([
      this.prisma.supportMessage.create({
        data: {
          sessionId,
          sender: 'AGENT',
          senderName: actorName,
          text: text.trim(),
        },
      }),
      this.prisma.supportSession.update({
        where: { id: sessionId },
        data: { status: 'ACTIVE', assignedToId: actorId, updatedAt: new Date() },
      }),
    ]);
    return msg;
  }

  async updateSupportSessionStatus(
    organizationId: string,
    sessionId: string,
    actorId: string,
    status: 'QUEUED' | 'ACTIVE' | 'RESOLVED',
  ) {
    const session = await this.prisma.supportSession.findFirst({
      where: { id: sessionId, organizationId },
    });
    if (!session) throw new NotFoundException('Support session not found');

    const updated = await this.prisma.supportSession.update({
      where: { id: sessionId },
      data: { status, assignedToId: actorId },
    });

    await this.audit.log({
      organizationId,
      actorUserId: actorId,
      action: 'support.status_updated',
      resourceType: 'SupportSession',
      resourceId: sessionId,
      metadata: { status },
    });

    return updated;
  }
}
