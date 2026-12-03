import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditService } from './common/audit/audit.service';
import { RolesGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { PrismaService } from './common/prisma/prisma.service';
import { RedisService } from './common/redis/redis.service';
import { S3StorageService } from './common/storage/s3-storage.service';
import { AnalyticsController } from './modules/analytics/analytics.controller';
import { AssessmentsController } from './modules/assessments/assessments.controller';
import { AssessmentsService } from './modules/assessments/assessments.service';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { AutomationController } from './modules/automation/automation.controller';
import { AutomationService } from './modules/automation/automation.service';
import { OutboxService } from './modules/automation/outbox.service';
import { CertificatesController } from './modules/certificates/certificates.controller';
import { CertificatesService } from './modules/certificates/certificates.service';
import { CoursesController } from './modules/courses/courses.controller';
import { CoursesService } from './modules/courses/courses.service';
import { EnrollmentsController } from './modules/enrollments/enrollments.controller';
import { EnrollmentsService } from './modules/enrollments/enrollments.service';
import { EventsController } from './modules/events/events.controller';
import { AdminController } from './modules/governance/admin.controller';
import { GovernanceService } from './modules/governance/governance.service';
import { SuperAdminController } from './modules/governance/super-admin.controller';
import { HealthController } from './modules/health/health.controller';
import { StudentController } from './modules/student/student.controller';
import { VerificationController } from './modules/verification/verification.controller';
import { VerificationService } from './modules/verification/verification.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [
    HealthController,
    AuthController,
    CoursesController,
    EnrollmentsController,
    AssessmentsController,
    CertificatesController,
    AutomationController,
    AnalyticsController,
    EventsController,
    VerificationController,
    AdminController,
    SuperAdminController,
    StudentController,
  ],
  providers: [
    PrismaService,
    RedisService,
    S3StorageService,
    AuditService,
    RolesGuard,
    RateLimitGuard,
    AuthService,
    CoursesService,
    EnrollmentsService,
    AssessmentsService,
    CertificatesService,
    AutomationService,
    OutboxService,
    VerificationService,
    GovernanceService,
  ],
})
export class AppModule {}
