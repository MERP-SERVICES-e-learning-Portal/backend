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
const core_1 = require("@nestjs/core");
const jwt_1 = require("@nestjs/jwt");
const audit_service_1 = require("./common/audit/audit.service");
const auth_guard_1 = require("./common/guards/auth.guard");
const rate_limit_guard_1 = require("./common/guards/rate-limit.guard");
const idempotency_interceptor_1 = require("./common/interceptors/idempotency.interceptor");
const mail_service_1 = require("./common/mail/mail.service");
const prisma_service_1 = require("./common/prisma/prisma.service");
const redis_service_1 = require("./common/redis/redis.service");
const s3_storage_service_1 = require("./common/storage/s3-storage.service");
const analytics_controller_1 = require("./modules/analytics/analytics.controller");
const assessments_controller_1 = require("./modules/assessments/assessments.controller");
const assessments_service_1 = require("./modules/assessments/assessments.service");
const auth_controller_1 = require("./modules/auth/auth.controller");
const auth_service_1 = require("./modules/auth/auth.service");
const identity_provisioning_service_1 = require("./modules/auth/identity-provisioning.service");
const automation_controller_1 = require("./modules/automation/automation.controller");
const automation_service_1 = require("./modules/automation/automation.service");
const outbox_service_1 = require("./modules/automation/outbox.service");
const certificate_pdf_service_1 = require("./modules/certificates/certificate-pdf.service");
const certificates_controller_1 = require("./modules/certificates/certificates.controller");
const certificates_service_1 = require("./modules/certificates/certificates.service");
const commerce_controller_1 = require("./modules/commerce/commerce.controller");
const commerce_service_1 = require("./modules/commerce/commerce.service");
const commercial_plans_service_1 = require("./modules/commerce/commercial-plans.service");
const personalized_offers_service_1 = require("./modules/commerce/personalized-offers.service");
const paystack_provider_1 = require("./modules/commerce/providers/paystack.provider");
const stripe_provider_1 = require("./modules/commerce/providers/stripe.provider");
const courses_controller_1 = require("./modules/courses/courses.controller");
const admin_web_studio_controller_1 = require("./modules/site-cms/admin-web-studio.controller");
const public_site_controller_1 = require("./modules/site-cms/public-site.controller");
const site_cms_service_1 = require("./modules/site-cms/site-cms.service");
const courses_service_1 = require("./modules/courses/courses.service");
const enrollments_controller_1 = require("./modules/enrollments/enrollments.controller");
const enrollments_service_1 = require("./modules/enrollments/enrollments.service");
const events_controller_1 = require("./modules/events/events.controller");
const forms_controller_1 = require("./modules/forms/forms.controller");
const forms_service_1 = require("./modules/forms/forms.service");
const public_forms_controller_1 = require("./modules/forms/public-forms.controller");
const admin_controller_1 = require("./modules/governance/admin.controller");
const governance_service_1 = require("./modules/governance/governance.service");
const super_admin_controller_1 = require("./modules/governance/super-admin.controller");
const health_controller_1 = require("./modules/health/health.controller");
const document_parser_service_1 = require("./modules/marketing/document-parser.service");
const marketing_controller_1 = require("./modules/marketing/marketing.controller");
const marketing_service_1 = require("./modules/marketing/marketing.service");
const api_keys_service_1 = require("./modules/platform-ops/api-keys.service");
const platform_ops_controller_1 = require("./modules/platform-ops/platform-ops.controller");
const platform_ops_service_1 = require("./modules/platform-ops/platform-ops.service");
const presence_service_1 = require("./modules/platform-ops/presence.service");
const webhooks_service_1 = require("./modules/platform-ops/webhooks.service");
const storage_vault_controller_1 = require("./modules/storage-vault/storage-vault.controller");
const storage_vault_service_1 = require("./modules/storage-vault/storage-vault.service");
const student_controller_1 = require("./modules/student/student.controller");
const student_lms_service_1 = require("./modules/student/student-lms.service");
const verification_controller_1 = require("./modules/verification/verification.controller");
const verification_service_1 = require("./modules/verification/verification.service");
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
            courses_controller_1.PublicCoursesController,
            public_site_controller_1.PublicSiteController,
            admin_web_studio_controller_1.AdminWebStudioController,
            enrollments_controller_1.EnrollmentsController,
            assessments_controller_1.AssessmentsController,
            certificates_controller_1.CertificatesController,
            commerce_controller_1.CommerceController,
            automation_controller_1.AutomationController,
            analytics_controller_1.AnalyticsController,
            events_controller_1.EventsController,
            verification_controller_1.VerificationController,
            admin_controller_1.AdminController,
            super_admin_controller_1.SuperAdminController,
            student_controller_1.StudentController,
            student_controller_1.PublicPortfolioController,
            platform_ops_controller_1.PlatformOpsController,
            storage_vault_controller_1.StorageVaultController,
            marketing_controller_1.MarketingController,
            forms_controller_1.FormsController,
            public_forms_controller_1.PublicFormsController,
        ],
        providers: [
            prisma_service_1.PrismaService,
            redis_service_1.RedisService,
            mail_service_1.MailService,
            s3_storage_service_1.S3StorageService,
            audit_service_1.AuditService,
            auth_guard_1.RolesGuard,
            rate_limit_guard_1.RateLimitGuard,
            auth_service_1.AuthService,
            courses_service_1.CoursesService,
            enrollments_service_1.EnrollmentsService,
            assessments_service_1.AssessmentsService,
            certificate_pdf_service_1.CertificatePdfService,
            certificates_service_1.CertificatesService,
            commerce_service_1.CommerceService,
            commercial_plans_service_1.CommercialPlansService,
            personalized_offers_service_1.PersonalizedOffersService,
            identity_provisioning_service_1.IdentityProvisioningService,
            paystack_provider_1.PaystackProvider,
            stripe_provider_1.StripeProvider,
            automation_service_1.AutomationService,
            outbox_service_1.OutboxService,
            verification_service_1.VerificationService,
            governance_service_1.GovernanceService,
            platform_ops_service_1.PlatformOpsService,
            webhooks_service_1.WebhooksService,
            api_keys_service_1.ApiKeysService,
            presence_service_1.PresenceService,
            storage_vault_service_1.StorageVaultService,
            document_parser_service_1.DocumentParserService,
            marketing_service_1.MarketingService,
            forms_service_1.FormsService,
            site_cms_service_1.SiteCmsService,
            student_lms_service_1.StudentLmsService,
            { provide: core_1.APP_GUARD, useClass: rate_limit_guard_1.RateLimitGuard },
            { provide: core_1.APP_INTERCEPTOR, useClass: idempotency_interceptor_1.IdempotencyInterceptor },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map