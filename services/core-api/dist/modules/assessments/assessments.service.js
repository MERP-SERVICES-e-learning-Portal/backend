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
    async submitAssessment(enrollmentId, assessmentId, answers) {
        const assessment = await this.prisma.assessment.findUnique({
            where: { id: assessmentId },
            include: { questions: true },
        });
        if (!assessment)
            throw new common_1.NotFoundException('Assessment not found');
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