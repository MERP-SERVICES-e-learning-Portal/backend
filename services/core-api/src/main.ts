import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  if (process.env.NODE_ENV === 'production') {
    const access = process.env.JWT_ACCESS_SECRET || '';
    const refresh = process.env.JWT_REFRESH_SECRET || '';
    if (access.length < 32 || refresh.length < 32 || access.includes('change_me')) {
      throw new Error('FATAL: Production JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be >= 32 chars.');
    }
  }

  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use(compression());
  app.use(helmet());
  app.enableCors({ origin: true, credentials: true });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Enterprise LMS Core API')
    .setDescription('Relational, Event-Driven & AI-Integrated LMS Backend')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
}

bootstrap();
