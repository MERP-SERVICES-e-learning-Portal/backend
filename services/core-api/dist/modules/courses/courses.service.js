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
exports.CoursesService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let CoursesService = class CoursesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createCourse(organizationId, instructorId, dto) {
        return this.prisma.course.create({
            data: {
                organizationId,
                instructorId,
                title: dto.title,
                slug: dto.slug,
                description: dto.description,
                passingScore: dto.passingScore ?? 70,
                status: client_1.CourseStatus.DRAFT,
            },
        });
    }
    async addModule(courseId, dto) {
        return this.prisma.module.create({
            data: {
                courseId,
                title: dto.title,
                sortOrder: dto.sortOrder,
                unlockAfter: dto.unlockAfter ?? 0,
            },
        });
    }
    async addLesson(moduleId, dto) {
        return this.prisma.lesson.create({
            data: {
                moduleId,
                title: dto.title,
                sortOrder: dto.sortOrder,
                durationSeconds: dto.durationSeconds ?? 0,
                isPreview: dto.isPreview ?? false,
            },
        });
    }
    async registerMediaAsset(lessonId, s3RawKey) {
        const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
        if (!lesson)
            throw new common_1.NotFoundException('Lesson not found');
        return this.prisma.$transaction(async (tx) => {
            const asset = await tx.mediaAsset.create({
                data: { lessonId, s3RawKey },
            });
            await tx.outboxEvent.create({
                data: {
                    aggregateType: 'MediaAsset',
                    aggregateId: asset.id,
                    eventType: 'media.uploaded',
                    payload: { mediaAssetId: asset.id, lessonId, s3RawKey },
                    status: client_1.OutboxStatus.PENDING,
                },
            });
            return asset;
        });
    }
    async listPublishedCourses(organizationId) {
        return this.prisma.course.findMany({
            where: { organizationId, status: client_1.CourseStatus.PUBLISHED },
            include: {
                modules: {
                    orderBy: { sortOrder: 'asc' },
                    include: { lessons: { orderBy: { sortOrder: 'asc' } } },
                },
            },
        });
    }
};
exports.CoursesService = CoursesService;
exports.CoursesService = CoursesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CoursesService);
//# sourceMappingURL=courses.service.js.map