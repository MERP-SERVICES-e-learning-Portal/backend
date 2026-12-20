import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CommunicationChannelType,
  CourseStatus,
  SkillMasteryLevel,
  SubscriptionStatus,
  TeamInviteStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { AssessmentsService } from '../assessments/assessments.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';

@Injectable()
export class StudentLmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly assessmentsService: AssessmentsService,
  ) {}

  private async hasCourseAccess(organizationId: string, userId: string, courseId: string) {
    const [enrollment, activeSub, activeSeat] = await Promise.all([
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      }),
      this.prisma.userSubscription.findFirst({
        where: {
          organizationId,
          userId,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: { gt: new Date() },
        },
        select: { id: true },
      }),
      this.prisma.teamSeatInvite.findFirst({
        where: {
          acceptedByUserId: userId,
          status: TeamInviteStatus.ACCEPTED,
          license: {
            organizationId,
            status: 'PAID',
            OR: [{ courseId: null }, { courseId }],
          },
        },
        select: { id: true },
      }),
    ]);
    return { enrollment, allowed: Boolean(enrollment || activeSub || activeSeat) };
  }

  async getEnrollments(userId: string) {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId },
      include: {
        course: {
          include: {
            instructor: { select: { fullName: true } },
            modules: { include: { lessons: { select: { id: true } } } },
          },
        },
        lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } },
      },
      orderBy: { lastActivityAt: 'desc' },
    });

    return rows.map((e) => {
      const totalLessons = e.course.modules.reduce((sum, m) => sum + m.lessons.length, 0);
      return {
        id: e.id,
        courseId: e.courseId,
        title: e.course.title,
        slug: e.course.slug,
        subtitle: e.course.description,
        instructorName: e.course.instructor?.fullName,
        progressPercent: e.progressPct,
        completedLessons: e.lessonProgress.length,
        totalLessons,
        lastAccessedAt: e.lastActivityAt.toISOString(),
      };
    });
  }

  async getCourseDetail(organizationId: string, userId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId },
      include: {
        instructor: { select: { fullName: true } },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: {
            lessons: {
              orderBy: { sortOrder: 'asc' },
              include: { mediaAssets: { orderBy: { createdAt: 'desc' }, take: 1 } },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');

    const { enrollment, allowed } = await this.hasCourseAccess(organizationId, userId, courseId);
    const progressRows = enrollment
      ? await this.prisma.lessonProgress.findMany({ where: { enrollmentId: enrollment.id } })
      : [];
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    const modules = await Promise.all(
      course.modules.map(async (m, modIdx) => {
        const lessons = await Promise.all(
          m.lessons.map(async (l) => {
            const p = progressByLesson.get(l.id);
            const canStream = allowed || l.isPreview || modIdx < 2;
            const asset = l.mediaAssets[0];
            let videoUrl: string | undefined;
            if (canStream && asset) {
              const key = asset.hlsManifest || asset.s3RawKey;
              if (key) {
                videoUrl = await this.s3.createPresignedDownload(key, 300).catch(() => undefined);
              }
            }
            return {
              id: l.id,
              title: l.title,
              durationSec: l.durationSeconds,
              type: (asset ? 'video' : 'article') as 'video' | 'article',
              videoUrl,
              completed: Boolean(p?.isCompleted),
              lastTimestampSec: p?.watchedSeconds ?? 0,
            };
          }),
        );
        return { id: m.id, title: m.title, order: m.sortOrder, lessons };
      }),
    );

    return {
      id: course.id,
      title: course.title,
      description: course.description,
      instructorName: course.instructor?.fullName,
      progressPercent: enrollment?.progressPct ?? 0,
      modules,
    };
  }

  async updateLessonProgress(
    userId: string,
    courseId: string,
    lessonId: string,
    payload: { completed?: boolean; lastTimestampSec?: number },
  ) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (!enrollment) throw new ForbiddenException('Enrollment required to record progress');

    const res = await this.enrollmentsService.recordProgress(
      userId,
      enrollment.id,
      lessonId,
      Math.max(0, Math.round(payload.lastTimestampSec ?? 0)),
      payload.completed,
    );
    return { progressPercent: res.progressPct };
  }

  async getLessonNotes(userId: string, lessonId: string) {
    return this.prisma.lessonNote.findMany({
      where: { userId, lessonId },
      orderBy: { timestampSec: 'asc' },
    });
  }

  async createLessonNote(
    userId: string,
    lessonId: string,
    payload: { timestampSec: number; content: string },
  ) {
    if (!payload.content.trim()) {
      throw new BadRequestException('Note content cannot be empty');
    }
    return this.prisma.lessonNote.create({
      data: {
        userId,
        lessonId,
        timestampSec: Math.max(0, Math.round(payload.timestampSec || 0)),
        content: payload.content.trim(),
      },
    });
  }

  async listAssessments(organizationId: string, userId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { userId, course: { organizationId } },
      select: { id: true, courseId: true, course: { select: { title: true } } },
    });
    const courseIds = enrollments.map((e) => e.courseId);
    if (courseIds.length === 0) return [];

    const courseTitleById = new Map(enrollments.map((e) => [e.courseId, e.course.title]));
    const assessments = await this.prisma.assessment.findMany({
      where: { lesson: { module: { courseId: { in: courseIds } } } },
      include: {
        lesson: { select: { module: { select: { courseId: true } } } },
        _count: { select: { questions: true } },
        submissions: {
          where: { enrollment: { userId } },
          include: { grade: true },
          orderBy: { submittedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return assessments.map((a) => {
      const courseId = a.lesson.module.courseId;
      const latestSub = a.submissions[0];
      const grade = latestSub?.grade;
      const scorePercent =
        grade && grade.maxScore > 0 ? Math.round((grade.score / grade.maxScore) * 100) : undefined;
      return {
        id: a.id,
        courseId,
        courseTitle: courseTitleById.get(courseId) ?? 'Course',
        title: a.title,
        durationMinutes: Math.max(10, a._count.questions * 2),
        questionCount: a._count.questions,
        status: latestSub ? 'completed' : 'pending',
        scorePercent,
      };
    });
  }

  async getAssessment(organizationId: string, assessmentId: string) {
    const assessment = await this.assessmentsService.getAssessmentForStudent(
      organizationId,
      assessmentId,
    );
    const parent = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: { lesson: { select: { module: { select: { courseId: true, course: { select: { title: true } } } } } } },
    });
    const questions = assessment.questions.map((q) => {
      const opts = Array.isArray(q.optionsJson)
        ? (q.optionsJson as string[]).map((label, idx) => ({ id: String(idx), label: String(label) }))
        : typeof q.optionsJson === 'object' && q.optionsJson !== null
          ? Object.entries(q.optionsJson as Record<string, unknown>).map(([id, label]) => ({
              id,
              label: String(label),
            }))
          : [];
      return { id: q.id, prompt: q.prompt, options: opts };
    });

    return {
      id: assessment.id,
      courseId: parent?.lesson.module.courseId ?? '',
      courseTitle: parent?.lesson.module.course.title ?? 'Course',
      title: assessment.title,
      durationMinutes: Math.max(10, questions.length * 2),
      questionCount: questions.length,
      status: 'pending' as const,
      questions,
    };
  }

  async submitAssessment(userId: string, assessmentId: string, answers: Record<string, string>) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: { lesson: { select: { module: { select: { courseId: true } } } } },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');

    const enrollment = await this.prisma.enrollment.findUnique({
      where: {
        userId_courseId: { userId, courseId: assessment.lesson.module.courseId },
      },
    });
    if (!enrollment) throw new ForbiddenException('Enrollment required to submit assessment');

    const res = await this.assessmentsService.submitAssessment(
      userId,
      enrollment.id,
      assessmentId,
      answers,
    );
    const grade = 'grade' in res ? res.grade : undefined;
    const scorePercent =
      grade && grade.maxScore > 0 ? Math.round((grade.score / grade.maxScore) * 100) : 0;
    return { scorePercent, passed: Boolean(grade?.passed) };
  }

  async runAssignment(
    assignmentId: string,
    payload: { language: string; files: Record<string, string> },
  ) {
    const runnerUrl = process.env.SANDBOX_RUNNER_URL;
    if (!runnerUrl) {
      throw new ServiceUnavailableException(
        'Isolated sandbox runner is not configured. Set SANDBOX_RUNNER_URL to enable live code execution.',
      );
    }
    const secret = process.env.SANDBOX_INTERNAL_SECRET || process.env.AI_INTERNAL_SECRET || '';
    const res = await fetch(`${runnerUrl}/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': secret,
      },
      body: JSON.stringify({
        assignmentId,
        language: payload.language,
        files: payload.files,
        timeoutMs: 5000,
      }),
    });
    if (!res.ok) {
      throw new ServiceUnavailableException(`Sandbox execution failed (HTTP ${res.status})`);
    }
    return res.json();
  }

  async submitAssignment(
    organizationId: string,
    userId: string,
    assignmentId: string,
    payload: {
      language: string;
      files: Record<string, string>;
      telemetry: {
        pasteEventsCount: number;
        totalPastedChars: number;
        keystrokeCount: number;
        activeSeconds: number;
        snapshotCount: number;
      };
    },
  ) {
    const t = payload.telemetry;
    const flagged =
      (t.totalPastedChars > 500 && t.keystrokeCount < 50) ||
      t.pasteEventsCount >= 10 ||
      (t.activeSeconds < 15 && t.totalPastedChars > 200);

    const log = await this.prisma.assignmentIntegrityLog.create({
      data: {
        organizationId,
        userId,
        assignmentId,
        pasteEventsCount: Math.max(0, t.pasteEventsCount || 0),
        totalPastedChars: Math.max(0, t.totalPastedChars || 0),
        keystrokeCount: Math.max(0, t.keystrokeCount || 0),
        activeSeconds: Math.max(0, t.activeSeconds || 0),
        snapshotCount: Math.max(0, t.snapshotCount || 0),
        flagged,
      },
    });

    return {
      submissionId: log.id,
      status: flagged ? 'QUEUED_FOR_REVIEW' : 'SUBMITTED',
    };
  }

  async askAssignmentHint(
    assignmentId: string,
    payload: { files: Record<string, string>; question: string },
  ) {
    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
    try {
      const res = await fetch(`${aiUrl}/ai/tutor/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Api-Key': aiSecret,
        },
        body: JSON.stringify({
          course_id: assignmentId,
          question: `Provide a concise guiding hint without giving the full solution. Student question: ${payload.question}`,
          top_k: 3,
        }),
      });
      if (!res.ok) {
        return { hint: 'Check edge cases, input validation, and compare your output against the test assertions.' };
      }
      const data = (await res.json()) as { answer?: string };
      return { hint: data.answer || 'Break the problem into smaller helper functions and test each step.' };
    } catch {
      return { hint: 'Break the problem into smaller helper functions and verify each test case.' };
    }
  }

  async listCertificates(userId: string) {
    const certs = await this.prisma.certificate.findMany({
      where: { enrollment: { userId } },
      include: { enrollment: { include: { course: { select: { title: true } } } } },
      orderBy: { issuedAt: 'desc' },
    });

    return certs.map((c) => ({
      id: c.id,
      courseTitle: c.enrollment.course.title,
      issuedAt: c.issuedAt.toISOString(),
      credentialCode: c.verificationHash,
      downloadUrl: `/api/v1/certificates/verify/${encodeURIComponent(c.verificationHash)}`,
    }));
  }

  private parseChannelType(channelType: string): CommunicationChannelType {
    const upper = channelType.toUpperCase();
    if (upper === 'QA') return CommunicationChannelType.QA;
    if (upper === 'COHORT') return CommunicationChannelType.COHORT;
    if (upper === 'DIRECT') return CommunicationChannelType.DIRECT;
    throw new BadRequestException('Invalid channel type');
  }

  async getMessages(organizationId: string, channelType: string, channelId: string) {
    const parsed = this.parseChannelType(channelType);
    const items = await this.prisma.communicationMessage.findMany({
      where: { organizationId, channelType: parsed, channelId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return items.map((m) => ({
      ...m,
      channelType: m.channelType.toLowerCase(),
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async sendMessage(
    organizationId: string,
    userId: string,
    userRole: string,
    channelType: string,
    channelId: string,
    body: string,
  ) {
    if (!body.trim()) throw new BadRequestException('Message cannot be empty');
    const parsed = this.parseChannelType(channelType);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });
    const created = await this.prisma.communicationMessage.create({
      data: {
        organizationId,
        channelType: parsed,
        channelId,
        senderId: userId,
        senderName: user?.fullName || 'Learner',
        senderRole: userRole,
        body: body.trim().slice(0, 4000),
      },
    });
    return {
      ...created,
      channelType: created.channelType.toLowerCase(),
      createdAt: created.createdAt.toISOString(),
    };
  }

  async aiChat(
    organizationId: string,
    userId: string,
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    courseId?: string,
  ) {
    const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.content?.trim();
    if (!lastQuestion) throw new BadRequestException('No user question provided');

    if (courseId) {
      const { allowed } = await this.hasCourseAccess(organizationId, userId, courseId);
      if (!allowed) {
        throw new ForbiddenException('Active enrollment, All-Access Pass, or Team Seat required for course AI chat');
      }
    }

    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
    try {
      const res = await fetch(`${aiUrl}/ai/tutor/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Api-Key': aiSecret,
        },
        body: JSON.stringify({
          course_id: courseId || 'general',
          question: lastQuestion,
          top_k: 5,
        }),
      });
      if (!res.ok) {
        return { reply: `The AI Tutor is temporarily unavailable (HTTP ${res.status}). Please try again shortly.` };
      }
      const data = (await res.json()) as { answer?: string };
      return { reply: data.answer || 'I am here to help—please try rephrasing your question.' };
    } catch {
      return { reply: 'The AI Tutor service is temporarily unreachable. Please try again in a moment.' };
    }
  }

  async getSkillMastery(userId: string) {
    return this.prisma.userSkillMastery.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async saveSkillDiagnostic(
    userId: string,
    results: Array<{ skillSlug: string; skillLabel: string; scorePct: number }>,
  ) {
    return this.prisma.$transaction(
      results.map((r) => {
        const level: SkillMasteryLevel =
          r.scorePct >= 85
            ? SkillMasteryLevel.PROFICIENT
            : r.scorePct >= 60
              ? SkillMasteryLevel.COMPETENT
              : SkillMasteryLevel.NOVICE;
        return this.prisma.userSkillMastery.upsert({
          where: { userId_skillSlug: { userId, skillSlug: r.skillSlug } },
          update: { skillLabel: r.skillLabel, level, evidenceCount: { increment: 1 } },
          create: { userId, skillSlug: r.skillSlug, skillLabel: r.skillLabel, level, evidenceCount: 1 },
        });
      }),
    );
  }

  async getMyPortfolio(userId: string) {
    return this.prisma.portfolioItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPortfolioItem(
    userId: string,
    dto: { title: string; summary: string; courseId?: string; artifactUrl?: string; isPublic?: boolean },
  ) {
    const slug = `${dto.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${randomBytes(3).toString('hex')}`;
    return this.prisma.portfolioItem.create({
      data: {
        userId,
        courseId: dto.courseId ?? null,
        slug,
        title: dto.title.trim(),
        summary: dto.summary.trim(),
        artifactUrl: dto.artifactUrl?.trim() || null,
        isPublic: dto.isPublic ?? true,
      },
    });
  }

  async getPublicPortfolio(userIdOrEmailPrefix: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        isActive: true,
        OR: [{ id: /^[0-9a-f-]{36}$/i.test(userIdOrEmailPrefix) ? userIdOrEmailPrefix : undefined }],
      },
      select: {
        id: true,
        fullName: true,
        skillMasteries: { orderBy: { level: 'desc' } },
        portfolioItems: { where: { isPublic: true }, orderBy: { createdAt: 'desc' } },
        enrollments: {
          where: { status: 'COMPLETED', certificate: { isNot: null } },
          select: {
            course: { select: { title: true, slug: true } },
            certificate: { select: { verificationHash: true, issuedAt: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('Public graduate portfolio not found');
    return user;
  }
}
