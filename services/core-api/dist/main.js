"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const compression_1 = __importDefault(require("compression"));
const express_1 = require("express");
const helmet_1 = __importDefault(require("helmet"));
const app_module_1 = require("./app.module");
const http_exception_filter_1 = require("./common/filters/http-exception.filter");
const request_logger_interceptor_1 = require("./common/logging/request-logger.interceptor");
function assertProductionSecrets() {
    if (process.env.NODE_ENV !== 'production')
        return;
    const required = [
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'AI_INTERNAL_SECRET',
        'PAYMENT_WEBHOOK_SECRET',
        'S3_SECRET_KEY',
    ];
    for (const key of required) {
        const val = process.env[key] || '';
        if (val.length < 16 || val.includes('change_me') || val.startsWith('dev-')) {
            throw new Error(`FATAL: Production ${key} must be configured with a strong non-default secret.`);
        }
    }
    if ((process.env.JWT_ACCESS_SECRET || '').length < 32 || (process.env.JWT_REFRESH_SECRET || '').length < 32) {
        throw new Error('FATAL: Production JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be >= 32 chars.');
    }
}
async function bootstrap() {
    assertProductionSecrets();
    const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:4000')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
    app.enableShutdownHooks();
    app.use((0, compression_1.default)());
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'https:'],
            },
        },
        hsts: { maxAge: 31536000, includeSubDomains: true },
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    app.use((0, express_1.json)({
        limit: '1mb',
        verify: (req, _res, buf) => {
            req.rawBody = buf;
        },
    }));
    app.use((0, express_1.urlencoded)({ extended: true, limit: '1mb' }));
    app.enableCors({
        origin: (origin, callback) => {
            const isLocalDevOrigin = process.env.NODE_ENV !== 'production' &&
                Boolean(origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
            if (!origin || isLocalDevOrigin || allowedOrigins.includes(origin)) {
                callback(null, true);
            }
            else {
                callback(null, false);
            }
        },
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new http_exception_filter_1.GlobalHttpExceptionFilter());
    app.useGlobalInterceptors(new request_logger_interceptor_1.RequestLoggerInterceptor());
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
    }));
    if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
        const swaggerConfig = new swagger_1.DocumentBuilder()
            .setTitle('Enterprise LMS Core API')
            .setDescription('Relational, Event-Driven & AI-Integrated LMS Backend')
            .setVersion('1.0.0')
            .addBearerAuth()
            .build();
        const document = swagger_1.SwaggerModule.createDocument(app, swaggerConfig);
        swagger_1.SwaggerModule.setup('docs', app, document);
    }
    const port = Number(process.env.PORT || 3000);
    await app.listen(port);
}
bootstrap();
//# sourceMappingURL=main.js.map