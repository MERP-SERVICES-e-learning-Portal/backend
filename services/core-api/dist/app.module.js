"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const auth_guard_1 = require("./common/guards/auth.guard");
const prisma_service_1 = require("./common/prisma/prisma.service");
const redis_service_1 = require("./common/redis/redis.service");
const assessments_controller_1 = require("./modules/assessments/assessments.controller");
const assessments_service_1 = require("./modules/assessments/assessments.service");
const auth_controller_1 = require("./modules/auth/auth.controller");
const auth_service_1 = require("./modules/auth/auth.service");
const outbox_service_1 = require("./modules/automation/outbox.service");
const certificates_controller_1 = require("./modules/certificates/certificates.controller");
const certificates_service_1 = require("./modules/certificates/certificates.service");
const courses_controller_1 = require("./modules/courses/courses.controller");
const courses_service_1 = require("./modules/courses/courses.service");
const enrollments_controller_1 = require("./modules/enrollments/enrollments.controller");
const enrollments_service_1 = require("./modules/enrollments/enrollments.service");
const health_controller_1 = require("./modules/health/health.controller");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [jwt_1.JwtModule.register({})],
        controllers: [
            health_controller_1.HealthController,
            auth_controller_1.AuthController,
            courses_controller_1.CoursesController,
            enrollments_controller_1.EnrollmentsController,
            assessments_controller_1.AssessmentsController,
            certificates_controller_1.CertificatesController,
        ],
        providers: [
            prisma_service_1.PrismaService,
            redis_service_1.RedisService,
            auth_guard_1.RolesGuard,
            auth_service_1.AuthService,
            courses_service_1.CoursesService,
            enrollments_service_1.EnrollmentsService,
            assessments_service_1.AssessmentsService,
            certificates_service_1.CertificatesService,
            outbox_service_1.OutboxService,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map