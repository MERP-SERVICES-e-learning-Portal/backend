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
exports.EnrollmentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let EnrollmentsService = class EnrollmentsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async enroll(organizationId, userId, courseId) {
        const course = await this.prisma.course.findFirst({
            where: { id: courseId, organizationId, status: client_1.CourseStatus.PUBLISHED },
        });
        if (!course) {
            throw new common_1.NotFoundException('Published course not found in this organization');
        }
        if (course.priceCents > 0) {
            const paidOrder = await this.prisma.order.findFirst({
                where: { organizationId, userId, courseId, status: client_1.OrderStatus.PAID },
            });
            if (!paidOrder) {
                throw new common_1.ForbiddenException('Payment required before enrolling in this paid course');
            }
        }
        return this.prisma.enrollment.upsert({
            where: { userId_courseId: { userId, courseId } },
            update: {},
            create: { userId, courseId, status: client_1.EnrollmentStatus.ENROLLED },
        });
    }
    async listMyEnrollments(userId) {
        return this.prisma.enrollment.findMany({
            where: { userId },
            include: {
                course: { select: { id: true, title: true, slug: true, description: true } },
                certificate: { select: { verificationHash: true, issuedAt: true } },
            },
            orderBy: { lastActivityAt: 'desc' },
        });
    }
    async getEnrollmentDetail(userId, enrollmentId) {
        const enrollment = await this.prisma.enrollment.findFirst({
            where: { id: enrollmentId, userId },
            include: {
                course: {
                    include: {
                        modules: {
                            orderBy: { sortOrder: 'asc' },
                            include: { lessons: { orderBy: { sortOrder: 'asc' } } },
                        },
                    },
                },
                lessonProgress: true,
                certificate: true,
            },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        const daysSinceEnroll = Math.floor((Date.now() - enrollment.enrolledAt.getTime()) / (1000 * 60 * 60 * 24));
        const modulesWithDrip = enrollment.course.modules.map((mod) => ({
            ...mod,
            isUnlocked: daysSinceEnroll >= mod.unlockAfter,
            unlocksInDays: Math.max(0, mod.unlockAfter - daysSinceEnroll),
        }));
        return {
            ...enrollment,
            course: { ...enrollment.course, modules: modulesWithDrip },
        };
    }
    async recordProgress(userId, enrollmentId, lessonId, watchedSeconds, completed) {
        const enrollment = await this.prisma.enrollment.findFirst({
            where: { id: enrollmentId, userId },
            include: {
                course: {
                    include: {
                        modules: {
                            include: {
                                lessons: {
                                    include: {
                                        assessments: { select: { id: true } },
                                        mediaAssets: { select: { id: true }, take: 1 },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        let targetModule;
        let targetLesson;
        for (const mod of enrollment.course.modules) {
            const found = mod.lessons.find((l) => l.id === lessonId);
            if (found) {
                targetModule = mod;
                targetLesson = found;
                break;
            }
        }
        if (!targetLesson || !targetModule) {
            throw new common_1.NotFoundException('Lesson does not belong to enrolled course');
        }
        const daysSinceEnroll = Math.floor((Date.now() - enrollment.enrolledAt.getTime()) / (1000 * 60 * 60 * 24));
        if (daysSinceEnroll < targetModule.unlockAfter) {
            throw new common_1.ForbiddenException(`Module is locked. Unlocks in ${targetModule.unlockAfter - daysSinceEnroll} day(s).`);
        }
        return this.prisma.$transaction(async (tx) => {
            const existing = await tx.lessonProgress.findUnique({
                where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
            });
            const prevWatched = existing?.watchedSeconds ?? 0;
            const clampedWatched = Math.max(prevWatched, Math.min(watchedSeconds, prevWatched + 120));
            const hasVideoAsset = targetLesson.mediaAssets.length > 0;
            const isLessonDone = Boolean(existing?.isCompleted) ||
                targetLesson.durationSeconds === 0 ||
                (Boolean(completed) && !hasVideoAsset) ||
                clampedWatched >= Math.floor(targetLesson.durationSeconds * 0.9);
            const progress = await tx.lessonProgress.upsert({
                where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
                update: {
                    watchedSeconds: clampedWatched,
                    isCompleted: isLessonDone,
                    completedAt: isLessonDone ? existing?.completedAt ?? new Date() : null,
                },
                create: {
                    enrollmentId,
                    lessonId,
                    watchedSeconds: clampedWatched,
                    isCompleted: isLessonDone,
                    completedAt: isLessonDone ? new Date() : null,
                },
            });
            const allLessons = enrollment.course.modules.flatMap((m) => m.lessons);
            const totalLessons = allLessons.length;
            const completedCount = await tx.lessonProgress.count({
                where: { enrollmentId, isCompleted: true },
            });
            const requiredAssessmentIds = allLessons.flatMap((l) => l.assessments.map((a) => a.id));
            let allAssessmentsPassed = true;
            if (requiredAssessmentIds.length > 0) {
                const passedSubmissions = await tx.submission.findMany({
                    where: {
                        enrollmentId,
                        assessmentId: { in: requiredAssessmentIds },
                        grade: { is: { passed: true } },
                    },
                    select: { assessmentId: true },
                    distinct: ['assessmentId'],
                });
                allAssessmentsPassed = passedSubmissions.length >= requiredAssessmentIds.length;
            }
            const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
            const isCourseCompleted = totalLessons > 0 && completedCount >= totalLessons && allAssessmentsPassed;
            await tx.enrollment.update({
                where: { id: enrollmentId },
                data: {
                    progressPct,
                    lastActivityAt: new Date(),
                    engagementTier: 0,
                    engagementRisk: client_1.EngagementRisk.HEALTHY,
                    status: isCourseCompleted ? client_1.EnrollmentStatus.COMPLETED : client_1.EnrollmentStatus.IN_PROGRESS,
                    completedAt: isCourseCompleted && !enrollment.completedAt ? new Date() : enrollment.completedAt,
                },
            });
            if (isCourseCompleted && enrollment.status !== client_1.EnrollmentStatus.COMPLETED) {
                await tx.outboxEvent.create({
                    data: {
                        aggregateType: 'Enrollment',
                        aggregateId: enrollmentId,
                        eventType: 'course.completed',
                        payload: {
                            enrollmentId,
                            organizationId: enrollment.course.organizationId,
                            userId: enrollment.userId,
                            courseId: enrollment.courseId,
                        },
                        status: client_1.OutboxStatus.PENDING,
                    },
                });
            }
            else {
                for (const milestone of [50, 75]) {
                    if (enrollment.progressPct < milestone && progressPct >= milestone) {
                        await tx.outboxEvent.create({
                            data: {
                                aggregateType: 'Enrollment',
                                aggregateId: enrollmentId,
                                eventType: 'enrollment.milestone_reached',
                                payload: {
                                    enrollmentId,
                                    organizationId: enrollment.course.organizationId,
                                    milestonePct: milestone,
                                },
                                status: client_1.OutboxStatus.PENDING,
                            },
                        });
                    }
                }
            }
            return { progress, progressPct, isCourseCompleted };
        });
    }
};
exports.EnrollmentsService = EnrollmentsService;
exports.EnrollmentsService = EnrollmentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], EnrollmentsService);
//# sourceMappingURL=enrollments.service.js.map