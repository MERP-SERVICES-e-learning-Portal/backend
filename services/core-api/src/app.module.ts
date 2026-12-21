import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuditService } from './common/audit/audit.service';
import { RolesGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { MailService } from './common/mail/mail.service';
import { PrismaService } from './common/prisma/prisma.service';
import { RedisService } from './common/redis/redis.service';
import { S3StorageService } from './common/storage/s3-storage.service';
import { AnalyticsController } from './modules/analytics/analytics.controller';
import { AssessmentsController } from './modules/assessments/assessments.controller';
import { AssessmentsService } from './modules/assessments/assessments.service';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { IdentityProvisioningService } from './modules/auth/identity-provisioning.service';
import { AutomationController } from './modules/automation/automation.controller';
import { AutomationService } from './modules/automation/automation.service';
import { OutboxService } from './modules/automation/outbox.service';
import { CertificatePdfService } from './modules/certificates/certificate-pdf.service';
import { CertificatesController } from './modules/certificates/certificates.controller';
import { CertificatesService } from './modules/certificates/certificates.service';
import { CommerceController } from './modules/commerce/commerce.controller';
import { CommerceService } from './modules/commerce/commerce.service';
import { CommercialPlansService } from './modules/commerce/commercial-plans.service';
import { PersonalizedOffersService } from './modules/commerce/personalized-offers.service';
import { PaystackProvider } from './modules/commerce/providers/paystack.provider';
import { StripeProvider } from './modules/commerce/providers/stripe.provider';
import { CoursesController, PublicCoursesController } from './modules/courses/courses.controller';
import { AdminWebStudioController } from './modules/site-cms/admin-web-studio.controller';
import { PublicSiteController } from './modules/site-cms/public-site.controller';
import { SiteCmsService } from './modules/site-cms/site-cms.service';
import { CoursesService } from './modules/courses/courses.service';
import { EnrollmentsController } from './modules/enrollments/enrollments.controller';
import { EnrollmentsService } from './modules/enrollments/enrollments.service';
import { EventsController } from './modules/events/events.controller';
import { FormsController } from './modules/forms/forms.controller';
import { FormsService } from './modules/forms/forms.service';
import { PublicFormsController } from './modules/forms/public-forms.controller';
import { AdminController } from './modules/governance/admin.controller';
import { GovernanceService } from './modules/governance/governance.service';
import { SuperAdminController } from './modules/governance/super-admin.controller';
import { HealthController } from './modules/health/health.controller';
import { DocumentParserService } from './modules/marketing/document-parser.service';
import { MarketingController } from './modules/marketing/marketing.controller';
import { MarketingService } from './modules/marketing/marketing.service';
import { ApiKeysService } from './modules/platform-ops/api-keys.service';
import { PlatformOpsController } from './modules/platform-ops/platform-ops.controller';
import { PlatformOpsService } from './modules/platform-ops/platform-ops.service';
import { PresenceService } from './modules/platform-ops/presence.service';
import { WebhooksService } from './modules/platform-ops/webhooks.service';
import { StorageVaultController } from './modules/storage-vault/storage-vault.controller';
import { StorageVaultService } from './modules/storage-vault/storage-vault.service';
import { PublicPortfolioController, StudentController } from './modules/student/student.controller';
import { StudentLmsService } from './modules/student/student-lms.service';
import { VerificationController } from './modules/verification/verification.controller';
import { VerificationService } from './modules/verification/verification.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [
    HealthController,
    AuthController,
    CoursesController,
    PublicCoursesController,
    PublicSiteController,
    AdminWebStudioController,
    EnrollmentsController,
    AssessmentsController,
    CertificatesController,
    CommerceController,
    AutomationController,
    AnalyticsController,
    EventsController,
    VerificationController,
    AdminController,
    SuperAdminController,
    StudentController,
    PublicPortfolioController,
    PlatformOpsController,
    StorageVaultController,
    MarketingController,
    FormsController,
    PublicFormsController,
  ],
  providers: [
    PrismaService,
    RedisService,
    MailService,
    S3StorageService,
    AuditService,
    RolesGuard,
    RateLimitGuard,
    AuthService,
    CoursesService,
    EnrollmentsService,
    AssessmentsService,
    CertificatePdfService,
    CertificatesService,
    CommerceService,
    CommercialPlansService,
    PersonalizedOffersService,
    IdentityProvisioningService,
    PaystackProvider,
    StripeProvider,
    AutomationService,
    OutboxService,
    VerificationService,
    GovernanceService,
    PlatformOpsService,
    WebhooksService,
    ApiKeysService,
    PresenceService,
    StorageVaultService,
    DocumentParserService,
    MarketingService,
    FormsService,
    SiteCmsService,
    StudentLmsService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule {}
