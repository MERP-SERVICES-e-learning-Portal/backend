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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicCoursesController = exports.CoursesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const pagination_dto_1 = require("../../common/dto/pagination.dto");
const auth_guard_1 = require("../../common/guards/auth.guard");
const identity_provisioning_service_1 = require("../auth/identity-provisioning.service");
const courses_service_1 = require("./courses.service");
class CreateCourseDto {
    title;
    slug;
    description;
    passingScore;
    priceCents;
    currency;
    category;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCourseDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCourseDto.prototype, "slug", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCourseDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateCourseDto.prototype, "passingScore", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateCourseDto.prototype, "priceCents", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCourseDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCourseDto.prototype, "category", void 0);
class UpdateCourseDto {
    title;
    description;
    passingScore;
    priceCents;
    currency;
    category;
    version;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateCourseDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateCourseDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateCourseDto.prototype, "passingScore", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateCourseDto.prototype, "priceCents", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateCourseDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateCourseDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateCourseDto.prototype, "version", void 0);
class CreateModuleDto {
    title;
    sortOrder;
    unlockAfter;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateModuleDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateModuleDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateModuleDto.prototype, "unlockAfter", void 0);
class CreateLessonDto {
    title;
    sortOrder;
    durationSeconds;
    isPreview;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateLessonDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateLessonDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateLessonDto.prototype, "durationSeconds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateLessonDto.prototype, "isPreview", void 0);
class AskTutorDto {
    question;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AskTutorDto.prototype, "question", void 0);
class RegisterMediaDto {
    s3RawKey;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RegisterMediaDto.prototype, "s3RawKey", void 0);
class UpdateCourseStatusDto {
    status;
}
__decorate([
    (0, class_validator_1.IsEnum)(client_1.CourseStatus),
    __metadata("design:type", String)
], UpdateCourseStatusDto.prototype, "status", void 0);
class PresignUploadDto {
    filename;
    contentType;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PresignUploadDto.prototype, "filename", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PresignUploadDto.prototype, "contentType", void 0);
class ReorderModulesDto {
    moduleIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], ReorderModulesDto.prototype, "moduleIds", void 0);
class ReorderLessonsDto {
    lessonIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], ReorderLessonsDto.prototype, "lessonIds", void 0);
class UpdateModuleDto {
    title;
    sortOrder;
    unlockAfter;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateModuleDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateModuleDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateModuleDto.prototype, "unlockAfter", void 0);
class UpdateLessonDto {
    title;
    sortOrder;
    durationSeconds;
    isPreview;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateLessonDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateLessonDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateLessonDto.prototype, "durationSeconds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateLessonDto.prototype, "isPreview", void 0);
let CoursesController = class CoursesController {
    coursesService;
    constructor(coursesService) {
        this.coursesService = coursesService;
    }
    listPublished(req, query) {
        return this.coursesService.listPublishedCourses(req.user.organizationId, query.page, query.limit);
    }
    search(req, q = '') {
        return this.coursesService.searchCourses(req.user.organizationId, q);
    }
    getById(req, courseId) {
        return this.coursesService.getCourseById(req.user.organizationId, courseId);
    }
    createCourse(req, dto) {
        return this.coursesService.createCourse(req.user.organizationId, req.user.sub, dto);
    }
    updateCourse(req, courseId, dto) {
        return this.coursesService.updateCourse(req.user.organizationId, courseId, dto);
    }
    updateStatus(req, courseId, dto) {
        return this.coursesService.updateCourseStatus(req.user.organizationId, courseId, dto.status, req.user.role);
    }
    addModule(req, courseId, dto) {
        return this.coursesService.addModule(req.user.organizationId, courseId, dto);
    }
    reorderModules(req, courseId, dto) {
        return this.coursesService.reorderModules(req.user.organizationId, courseId, dto.moduleIds);
    }
    updateModule(req, moduleId, dto) {
        return this.coursesService.updateModule(req.user.organizationId, moduleId, dto);
    }
    deleteModule(req, moduleId) {
        return this.coursesService.deleteModule(req.user.organizationId, moduleId);
    }
    reorderLessons(req, moduleId, dto) {
        return this.coursesService.reorderLessons(req.user.organizationId, moduleId, dto.lessonIds);
    }
    addLesson(req, moduleId, dto) {
        return this.coursesService.addLesson(req.user.organizationId, moduleId, dto);
    }
    updateLesson(req, lessonId, dto) {
        return this.coursesService.updateLesson(req.user.organizationId, lessonId, dto);
    }
    deleteLesson(req, lessonId) {
        return this.coursesService.deleteLesson(req.user.organizationId, lessonId);
    }
    presignUpload(req, lessonId, dto) {
        return this.coursesService.createPresignedUpload(req.user.organizationId, req.user.sub, lessonId, dto.filename, dto.contentType);
    }
    registerMedia(req, lessonId, dto) {
        return this.coursesService.registerMediaAsset(req.user.organizationId, lessonId, dto.s3RawKey);
    }
    playback(req, lessonId) {
        return this.coursesService.getLessonPlayback(req.user.organizationId, req.user.sub, req.user.role, lessonId);
    }
    askTutor(req, courseId, dto) {
        return this.coursesService.askLessonTutor(req.user.organizationId, req.user.sub, courseId, dto.question);
    }
};
exports.CoursesController = CoursesController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "listPublished", null);
__decorate([
    (0, common_1.Get)('search'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "search", null);
__decorate([
    (0, common_1.Get)(':courseId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "getById", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateCourseDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "createCourse", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)(':courseId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateCourseDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "updateCourse", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)(':courseId/status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateCourseStatusDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "updateStatus", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)(':courseId/modules'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateModuleDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "addModule", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)(':courseId/modules/reorder'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReorderModulesDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "reorderModules", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)('modules/:moduleId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('moduleId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateModuleDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "updateModule", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Delete)('modules/:moduleId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('moduleId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "deleteModule", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)('modules/:moduleId/lessons/reorder'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('moduleId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReorderLessonsDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "reorderLessons", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)('modules/:moduleId/lessons'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('moduleId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateLessonDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "addLesson", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Patch)('lessons/:lessonId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateLessonDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "updateLesson", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Delete)('lessons/:lessonId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "deleteLesson", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)('lessons/:lessonId/media/presign'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, PresignUploadDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "presignUpload", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)('lessons/:lessonId/media'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, RegisterMediaDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "registerMedia", null);
__decorate([
    (0, common_1.Get)('lessons/:lessonId/playback'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "playback", null);
__decorate([
    (0, common_1.Post)(':courseId/tutor/ask'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, AskTutorDto]),
    __metadata("design:returntype", void 0)
], CoursesController.prototype, "askTutor", null);
exports.CoursesController = CoursesController = __decorate([
    (0, swagger_1.ApiTags)('Courses'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(auth_guard_1.JwtAuthGuard, auth_guard_1.RolesGuard),
    (0, common_1.Controller)('courses'),
    __metadata("design:paramtypes", [courses_service_1.CoursesService])
], CoursesController);
class OnboardStudentDto {
    firstName;
    lastName;
    email;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], OnboardStudentDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], OnboardStudentDto.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], OnboardStudentDto.prototype, "email", void 0);
let PublicCoursesController = class PublicCoursesController {
    coursesService;
    identityProvisioning;
    constructor(coursesService, identityProvisioning) {
        this.coursesService = coursesService;
        this.identityProvisioning = identityProvisioning;
    }
    async onboardStudent(courseId, dto, org) {
        const orgId = await this.coursesService.resolvePublicOrganizationId(org);
        return this.identityProvisioning.provisionStudentForCourse({
            organizationId: orgId,
            firstName: dto.firstName,
            lastName: dto.lastName,
            personalEmail: dto.email,
            courseId,
        });
    }
    async listPublic(query, org) {
        const orgId = await this.coursesService.resolvePublicOrganizationId(org);
        return this.coursesService.listPublicCatalog(orgId, query.page, query.limit);
    }
    async searchPublic(q = '', org) {
        const orgId = await this.coursesService.resolvePublicOrganizationId(org);
        return this.coursesService.searchCourses(orgId, q);
    }
    async getPublic(idOrSlug, org) {
        const orgId = await this.coursesService.resolvePublicOrganizationId(org);
        return this.coursesService.getPublicCourseByIdOrSlug(orgId, idOrSlug);
    }
};
exports.PublicCoursesController = PublicCoursesController;
__decorate([
    (0, common_1.Post)(':courseId/onboard'),
    __param(0, (0, common_1.Param)('courseId')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Query)('org')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, OnboardStudentDto, String]),
    __metadata("design:returntype", Promise)
], PublicCoursesController.prototype, "onboardStudent", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Query)('org')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto, String]),
    __metadata("design:returntype", Promise)
], PublicCoursesController.prototype, "listPublic", null);
__decorate([
    (0, common_1.Get)('search'),
    __param(0, (0, common_1.Query)('q')),
    __param(1, (0, common_1.Query)('org')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PublicCoursesController.prototype, "searchPublic", null);
__decorate([
    (0, common_1.Get)(':idOrSlug'),
    __param(0, (0, common_1.Param)('idOrSlug')),
    __param(1, (0, common_1.Query)('org')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], PublicCoursesController.prototype, "getPublic", null);
exports.PublicCoursesController = PublicCoursesController = __decorate([
    (0, swagger_1.ApiTags)('Public Course Catalog'),
    (0, common_1.Controller)('public/courses'),
    __metadata("design:paramtypes", [courses_service_1.CoursesService,
        identity_provisioning_service_1.IdentityProvisioningService])
], PublicCoursesController);
//# sourceMappingURL=courses.controller.js.map