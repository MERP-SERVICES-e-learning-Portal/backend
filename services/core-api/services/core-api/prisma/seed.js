"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const bcrypt = require("bcryptjs");
const prisma = new client_1.PrismaClient();
async function main() {
    const org = await prisma.organization.upsert({
        where: { slug: 'merp-services' },
        update: {},
        create: {
            name: 'MERP Services E-Learning',
            slug: 'merp-services',
        },
    });
    const passwordHash = await bcrypt.hash('Admin123!@#', 12);
    const instructor = await prisma.user.upsert({
        where: { organizationId_email: { organizationId: org.id, email: 'instructor@merp.io' } },
        update: {},
        create: {
            organizationId: org.id,
            email: 'instructor@merp.io',
            fullName: 'Lead Systems Architect',
            passwordHash,
            role: client_1.Role.INSTRUCTOR,
        },
    });
    await prisma.user.upsert({
        where: { organizationId_email: { organizationId: org.id, email: 'student@merp.io' } },
        update: {},
        create: {
            organizationId: org.id,
            email: 'student@merp.io',
            fullName: 'Demo Learner',
            passwordHash,
            role: client_1.Role.STUDENT,
        },
    });
    const course = await prisma.course.upsert({
        where: { organizationId_slug: { organizationId: org.id, slug: 'distributed-systems-k8s' } },
        update: {},
        create: {
            organizationId: org.id,
            instructorId: instructor.id,
            title: 'Distributed Systems & Kubernetes Architecture',
            slug: 'distributed-systems-k8s',
            description: 'Enterprise-grade backend engineering with Docker, Kubernetes, Redis, and PostgreSQL.',
            status: client_1.CourseStatus.PUBLISHED,
            passingScore: 70,
        },
    });
    const module1 = await prisma.module.upsert({
        where: { courseId_sortOrder: { courseId: course.id, sortOrder: 1 } },
        update: {},
        create: {
            courseId: course.id,
            title: 'Module 1: Transactional Outbox & Event-Driven Design',
            sortOrder: 1,
            unlockAfter: 0,
        },
    });
    const lesson1 = await prisma.lesson.upsert({
        where: { moduleId_sortOrder: { moduleId: module1.id, sortOrder: 1 } },
        update: {},
        create: {
            moduleId: module1.id,
            title: 'Lesson 1: Why the Transactional Outbox Pattern Matters',
            sortOrder: 1,
            durationSeconds: 600,
            isPreview: true,
        },
    });
    const existingAssessment = await prisma.assessment.findFirst({
        where: { lessonId: lesson1.id },
    });
    if (!existingAssessment) {
        await prisma.assessment.create({
            data: {
                lessonId: lesson1.id,
                title: 'Outbox Pattern Mastery Check',
                type: client_1.AssessmentType.QUIZ,
                passingScore: 70,
                questions: {
                    create: [
                        {
                            prompt: 'What problem does the Transactional Outbox pattern solve?',
                            optionsJson: [
                                'Dual-write inconsistency between DB and message broker',
                                'CSS layout shifts',
                                'DNS resolution',
                            ],
                            correctAnswer: 'Dual-write inconsistency between DB and message broker',
                            points: 10,
                            sortOrder: 1,
                        },
                    ],
                },
            },
        });
    }
    const existingRule = await prisma.automationRule.findFirst({
        where: { courseId: course.id, trigger: 'course.completed' },
    });
    if (!existingRule) {
        await prisma.automationRule.create({
            data: {
                courseId: course.id,
                trigger: 'course.completed',
                actionType: 'SEND_AI_NUDGE',
                configJson: { message: 'Congratulations! Recommended next course unlocked.' },
            },
        });
    }
    console.log('Seeded MERP LMS database successfully.');
}
main()
    .catch((err) => {
    console.error(err);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map