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
    async enroll(userId, courseId) {
        return this.prisma.enrollment.upsert({
            where: { userId_courseId: { userId, courseId } },
            update: {},
            create: { userId, courseId, status: client_1.EnrollmentStatus.ENROLLED },
        });
    }
    async recordProgress(enrollmentId, lessonId, watchedSeconds) {
        const enrollment = await this.prisma.enrollment.findUnique({
            where: { id: enrollmentId },
            include: { course: { include: { modules: { include: { lessons: true } } } } },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        const lesson = enrollment.course.modules
            .flatMap((m) => m.lessons)
            .find((l) => l.id === lessonId);
        if (!lesson)
            throw new common_1.NotFoundException('Lesson does not belong to enrolled course');
        const isLessonDone = lesson.durationSeconds === 0 || watchedSeconds >= Math.floor(lesson.durationSeconds * 0.9);
        return this.prisma.$transaction(async (tx) => {
            const progress = await tx.lessonProgress.upsert({
                where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
                update: {
                    watchedSeconds: { set: watchedSeconds },
                    isCompleted: isLessonDone ? true : undefined,
                    completedAt: isLessonDone ? new Date() : undefined,
                },
                create: {
                    enrollmentId,
                    lessonId,
                    watchedSeconds,
                    isCompleted: isLessonDone,
                    completedAt: isLessonDone ? new Date() : null,
                },
            });
            const totalLessons = enrollment.course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
            const completedCount = await tx.lessonProgress.count({
                where: { enrollmentId, isCompleted: true },
            });
            const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
            const isCourseCompleted = totalLessons > 0 && completedCount >= totalLessons;
            await tx.enrollment.update({
                where: { id: enrollmentId },
                data: {
                    progressPct,
                    lastActivityAt: new Date(),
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
                        payload: { enrollmentId, userId: enrollment.userId, courseId: enrollment.courseId },
                        status: client_1.OutboxStatus.PENDING,
                    },
                });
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