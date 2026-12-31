import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

/** Shared by main.ts and the e2e tests, so tests run against the same configuration. */
export function configureApp(app: INestApplication) {
  app.use(helmet());
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(','), exposedHeaders: ['Content-Disposition'] });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const docs = new DocumentBuilder()
    .setTitle('Sawline API')
    .setDescription('Cutting plans, offcut stock and shop-floor tracking for woodworking shops.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, docs));
  await app.listen(Number(process.env.PORT ?? 3000));
}

if (require.main === module) bootstrap();
