import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app_controller';
import { AppService } from './app_service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config_service: ConfigService) => {
        const is_prod = config_service.get<string>('NODE_ENV') === 'production';
        return {
          pinoHttp: {
            genReqId: (req: IncomingMessage) => {
              const header_id = req.headers['x-correlation-id'];
              if (typeof header_id === 'string' && header_id.length > 0) {
                return header_id;
              }
              return randomUUID();
            },
            transport: is_prod
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: {
                    singleLine: true,
                    colorize: true,
                    translateTime: 'SYS:standard',
                  },
                },
            autoLogging: true,
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.body.password',
              'req.body.old_password',
              'req.body.new_password',
            ],
          },
        };
      },
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 120,
      },
    ]),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config_service: ConfigService) => ({
        uri:
          config_service.get<string>('MONGODB_URI') ??
          'mongodb://127.0.0.1:27017/boxphone_db',
      }),
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
