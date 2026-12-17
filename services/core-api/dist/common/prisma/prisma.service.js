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
var PrismaService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
let PrismaService = PrismaService_1 = class PrismaService extends client_1.PrismaClient {
    logger = new common_1.Logger(PrismaService_1.name);
    constructor() {
        super({
            log: [{ emit: 'event', level: 'query' }],
        });
        this.$on('query', (ev) => {
            if (ev.duration >= 250) {
                this.logger.warn(`Slow query (${ev.duration}ms): ${ev.query.slice(0, 180)}`);
            }
        });
    }
    async onModuleInit() {
        await this.$connect();
        await this.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS idx_transcript_embedding ON "TranscriptChunk" USING hnsw (embedding vector_cosine_ops)').catch(() => undefined);
    }
    async onModuleDestroy() {
        await this.$disconnect();
    }
    async withTenant(organizationId, fn) {
        return this.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT set_config('app.current_org_id', ${organizationId}, true)`;
            return fn(tx);
        });
    }
    async isHealthy() {
        try {
            await this.$queryRaw `SELECT 1`;
            return true;
        }
        catch {
            return false;
        }
    }
};
exports.PrismaService = PrismaService;
exports.PrismaService = PrismaService = PrismaService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], PrismaService);
//# sourceMappingURL=prisma.service.js.map