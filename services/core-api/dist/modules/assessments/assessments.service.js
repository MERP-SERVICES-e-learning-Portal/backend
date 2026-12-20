"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AssessmentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let AssessmentsService = class AssessmentsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createAssessment(organizationId, lessonId, dto) {
        const lesson = await this.prisma.lesson.findFirst({
            where: { id: lessonId, module: { course: { organizationId } } },
        });
        if (!lesson)
            throw new common_1.NotFoundException('Lesson not found');
        return this.prisma.assessment.create({
            data: {
                lessonId,
                title: dto.title,
                type: dto.type,
                passingScore: dto.passingScore ?? 70,
                rubricJson: dto.rubricJson,
                questions: {
                    create: dto.questions.map((q, idx) => ({
                        prompt: q.prompt,
                        optionsJson: q.optionsJson,
                        correctAnswer: q.correctAnswer,
                        points: q.points ?? 1,
                        sortOrder: idx + 1,
                    })),
                },
            },
            include: { questions: { orderBy: { sortOrder: 'asc' } } },
        });
    }
    async getAssessmentForStudent(organizationId, assessmentId) {
        const assessment = await this.prisma.assessment.findFirst({
            where: {
                id: assessmentId,
                lesson: { module: { course: { organizationId } } },
            },
            include: {
                questions: {
                    orderBy: { sortOrder: 'asc' },
                    select: { id: true, prompt: true, optionsJson: true, points: true, sortOrder: true },
                },
            },
        });
        if (!assessment)
            throw new common_1.NotFoundException('Assessment not found');
        return assessment;
    }
    async listCourseAssessmentsForStudent(organizationId, courseId) {
        return this.prisma.assessment.findMany({
            where: {
                lesson: {
                    module: {
                        course: { id: courseId, organizationId, status: 'PUBLISHED' },
                    },
                },
            },
            select: {
                id: true,
                lessonId: true,
                title: true,
                type: true,
                passingScore: true,
                createdAt: true,
                lesson: { select: { id: true, title: true } },
                questions: {
                    orderBy: { sortOrder: 'asc' },
                    select: { id: true, prompt: true, optionsJson: true, points: true, sortOrder: true },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async listSubmissions(organizationId, assessmentId) {
        return this.prisma.submission.findMany({
            where: {
                assessmentId,
                assessment: { lesson: { module: { course: { organizationId } } } },
            },
            include: {
                grade: true,
                enrollment: { include: { user: { select: { id: true, fullName: true, email: true } } } },
            },
            orderBy: { submittedAt: 'desc' },
            take: 100,
        });
    }
    async listCourseAssessments(organizationId, courseId) {
        return this.prisma.assessment.findMany({
            where: { lesson: { module: { course: { id: courseId, organizationId } } } },
            include: {
                lesson: { select: { id: true, title: true } },
                _count: { select: { submissions: true, questions: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async aiGenerateQuizForLesson(organizationId, lessonId, numQuestions = 5) {
        const lesson = await this.prisma.lesson.findFirst({
            where: { id: lessonId, module: { course: { organizationId } } },
            include: {
                mediaAssets: {
                    include: { chunks: { take: 10, orderBy: { startSeconds: 'asc' } } },
                },
            },
        });
        if (!lesson)
            throw new common_1.NotFoundException('Lesson not found');
        const transcriptText = lesson.mediaAssets
            .flatMap((m) => m.chunks)
            .map((c) => c.content)
            .join(' ') || `Lesson: ${lesson.title}. Generate comprehensive mastery questions.`;
        const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
        const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
        const res = await fetch(`${aiUrl}/ai/generate/assessment`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Internal-Api-Key': aiSecret,
            },
            body: JSON.stringify({
                lesson_title: lesson.title,
                transcript_text: transcriptText.length >= 20 ? transcriptText : `${transcriptText} Mastery assessment.`,
                num_questions: numQuestions,
            }),
        });
        if (!res.ok) {
            throw new Error(`AI quiz generation failed with HTTP ${res.status}`);
        }
        const generated = (await res.json());
        return this.createAssessment(organizationId, lessonId, {
            title: `${lesson.title} — AI Mastery Quiz`,
            type: client_1.AssessmentType.QUIZ,
            passingScore: 70,
            questions: generated.map((q) => ({
                prompt: q.prompt,
                optionsJson: q.options,
                correctAnswer: q.correct_answer,
                points: 10,
            })),
        });
    }
    async submitAssessment(userId, enrollmentId, assessmentId, answers) {
        const enrollment = await this.prisma.enrollment.findFirst({
            where: { id: enrollmentId, userId },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        const alreadyPassed = await this.prisma.submission.findFirst({
            where: { enrollmentId, assessmentId, grade: { is: { passed: true } } },
        });
        if (alreadyPassed) {
            throw new common_1.ConflictException('Assessment already passed for this enrollment');
        }
        const assessment = await this.prisma.assessment.findUnique({
            where: { id: assessmentId },
            include: {
                questions: true,
                lesson: { select: { module: { select: { courseId: true } } } },
            },
        });
        if (!assessment || assessment.lesson.module.courseId !== enrollment.courseId) {
            throw new common_1.NotFoundException('Assessment not found for this enrollment');
        }
        if (assessment.type === client_1.AssessmentType.QUIZ) {
            let score = 0;
            let maxScore = 0;
            for (const q of assessment.questions) {
                maxScore += q.points;
                if (q.correctAnswer && answers[q.id]?.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()) {
                    score += q.points;
                }
            }
            const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
            const passed = pct >= assessment.passingScore;
            return this.prisma.$transaction(async (tx) => {
                const submission = await tx.submission.create({
                    data: {
                        enrollmentId,
                        assessmentId,
                        answersJson: answers,
                        status: client_1.SubmissionStatus.GRADED,
                    },
                });
                await tx.enrollment.update({
                    where: { id: enrollmentId },
                    data: {
                        lastActivityAt: new Date(),
                        engagementTier: 0,
                        engagementRisk: client_1.EngagementRisk.HEALTHY,
                    },
                });
                const grade = await tx.grade.create({
                    data: {
                        submissionId: submission.id,
                        score,
                        maxScore,
                        passed,
                        gradedByAi: false,
                        feedback: passed ? 'Passed automatically.' : 'Score below passing threshold.',
                    },
                });
                if (!passed) {
                    await tx.outboxEvent.create({
                        data: {
                            aggregateType: 'Submission',
                            aggregateId: submission.id,
                            eventType: 'assessment.failed',
                            payload: { enrollmentId, assessmentId, submissionId: submission.id, pct },
                            status: client_1.OutboxStatus.PENDING,
                        },
                    });
                }
                return { submission, grade };
            });
        }
        return this.prisma.$transaction(async (tx) => {
            const submission = await tx.submission.create({
                data: {
                    enrollmentId,
                    assessmentId,
                    answersJson: answers,
                    status: client_1.SubmissionStatus.GRADING,
                },
            });
            await tx.outboxEvent.create({
                data: {
                    aggregateType: 'Submission',
                    aggregateId: submission.id,
                    eventType: 'submission.ai_grade_requested',
                    payload: { submissionId: submission.id, assessmentId, enrollmentId },
                    status: client_1.OutboxStatus.PENDING,
                },
            });
            return { submission, status: 'QUEUED_FOR_AI_GRADING' };
        });
    }
};
exports.AssessmentsService = AssessmentsService;
exports.AssessmentsService = AssessmentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AssessmentsService);
//# sourceMappingURL=assessments.service.js.map