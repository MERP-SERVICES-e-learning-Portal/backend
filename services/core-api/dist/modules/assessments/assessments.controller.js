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
exports.AssessmentsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_guard_1 = require("../../common/guards/auth.guard");
const rate_limit_guard_1 = require("../../common/guards/rate-limit.guard");
const assessments_service_1 = require("./assessments.service");
class QuestionDto {
    prompt;
    optionsJson;
    correctAnswer;
    points;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QuestionDto.prototype, "prompt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Object)
], QuestionDto.prototype, "optionsJson", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QuestionDto.prototype, "correctAnswer", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], QuestionDto.prototype, "points", void 0);
class CreateAssessmentDto {
    title;
    type;
    passingScore;
    rubricJson;
    questions;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateAssessmentDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(client_1.AssessmentType),
    __metadata("design:type", String)
], CreateAssessmentDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateAssessmentDto.prototype, "passingScore", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], CreateAssessmentDto.prototype, "rubricJson", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => QuestionDto),
    __metadata("design:type", Array)
], CreateAssessmentDto.prototype, "questions", void 0);
class SubmitAssessmentDto {
    answers;
}
__decorate([
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], SubmitAssessmentDto.prototype, "answers", void 0);
let AssessmentsController = class AssessmentsController {
    assessmentsService;
    constructor(assessmentsService) {
        this.assessmentsService = assessmentsService;
    }
    create(req, lessonId, dto) {
        return this.assessmentsService.createAssessment(req.user.organizationId, lessonId, {
            ...dto,
            rubricJson: dto.rubricJson,
            questions: dto.questions.map((q) => ({ ...q, optionsJson: q.optionsJson })),
        });
    }
    aiGenerate(req, lessonId) {
        return this.assessmentsService.aiGenerateQuizForLesson(req.user.organizationId, lessonId, 5);
    }
    listForCourse(req, courseId) {
        return this.assessmentsService.listCourseAssessments(req.user.organizationId, courseId);
    }
    listForStudentCourse(req, courseId) {
        return this.assessmentsService.listCourseAssessmentsForStudent(req.user.organizationId, courseId);
    }
    getForStudent(req, assessmentId) {
        return this.assessmentsService.getAssessmentForStudent(req.user.organizationId, assessmentId);
    }
    listSubmissions(req, assessmentId) {
        return this.assessmentsService.listSubmissions(req.user.organizationId, assessmentId);
    }
    submit(req, assessmentId, enrollmentId, dto) {
        return this.assessmentsService.submitAssessment(req.user.sub, enrollmentId, assessmentId, dto.answers);
    }
};
exports.AssessmentsController = AssessmentsController;
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)('lessons/:lessonId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateAssessmentDto]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "create", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Post)('lessons/:lessonId/ai-generate'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('lessonId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "aiGenerate", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Get)('courses/:courseId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "listForCourse", null);
__decorate([
    (0, common_1.Get)('courses/:courseId/student'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('courseId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "listForStudentCourse", null);
__decorate([
    (0, common_1.Get)(':assessmentId'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('assessmentId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "getForStudent", null);
__decorate([
    (0, auth_guard_1.Roles)(client_1.Role.INSTRUCTOR, client_1.Role.ORG_ADMIN, client_1.Role.SUPER_ADMIN),
    (0, common_1.Get)(':assessmentId/submissions'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('assessmentId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "listSubmissions", null);
__decorate([
    (0, rate_limit_guard_1.RateLimit)(10, 60),
    (0, common_1.Post)(':assessmentId/enrollments/:enrollmentId/submit'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('assessmentId')),
    __param(2, (0, common_1.Param)('enrollmentId')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, SubmitAssessmentDto]),
    __metadata("design:returntype", void 0)
], AssessmentsController.prototype, "submit", null);
exports.AssessmentsController = AssessmentsController = __decorate([
    (0, swagger_1.ApiTags)('Assessments'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(auth_guard_1.JwtAuthGuard, auth_guard_1.RolesGuard),
    (0, common_1.Controller)('assessments'),
    __metadata("design:paramtypes", [assessments_service_1.AssessmentsService])
], AssessmentsController);
//# sourceMappingURL=assessments.controller.js.map